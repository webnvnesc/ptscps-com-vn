'use strict';
/**
 * Read-only, paired 3-cycle Lighthouse test of native SR7 hero vs the exact
 * lightweight prototype frontend assets and the same current SR7 image URLs.
 * Chrome-only HTML response substitution. No production code/data changes.
 *
 * This is a frontend renderer A/B, NOT a test of the new CMS admin code.
 */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {load}=require('cheerio');
const lighthouse=require.resolve('lighthouse/cli/index.js');
const BASE='https://ptscps.com.vn/';
const device=process.env.PTSCPS_PROBE_DEVICE==='desktop'?'desktop':'mobile';
const cycles=Number(process.env.PTSCPS_PROBE_CYCLES||3);
const assets=path.join(__dirname,'assets');
const css=fs.readFileSync(path.join(assets,'slider.css'),'utf8');
const js=fs.readFileSync(path.join(assets,'slider.js'),'utf8');
const OUT='ptscps-light-slider-benchmark-'+device;
fs.mkdirSync(OUT,{recursive:true});
const round=x=>Math.round(x);
const median=arr=>{const a=arr.filter(Number.isFinite).sort((a,b)=>a-b);return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null};
const cleanSrc=url=>{
 try{const u=new URL(url,BASE);return u.origin===new URL(BASE).origin&&
   u.pathname.startsWith('/wp-content/uploads/')&&/\.(?:png|jpe?g|webp|avif)$/i.test(u.pathname)?u.href:null
 }catch{return null}
};
function transform(html,mode,height,extraImages=[]){
 const $=load(html);
 $('head').prepend('<meta name="ptscps-slider-lab" content="'+mode+'">');
 const module=$('sr7-module#SR7_1_1').first();
 if(!module.length)throw Error('Missing actual homepage SR7 hero');
 const first=cleanSrc(module.attr('data-ptscps-poster')||
   $('link[data-ptscps-sr7-first-preload]').attr('href')||
   module.find('sr7-slide').first().find('noscript img').attr('src'));
 if(!first)throw Error('Native first image not discovered safely');
 const natives=module.find('sr7-slide').toArray().map(x=>{
   return cleanSrc($(x).find('sr7-bg noscript img').first().attr('src'))
 }).filter(Boolean);
 for(const u of extraImages){
  if(!natives.includes(u))natives.push(u);
 }
 if(natives.length<2)throw Error('Missing later slide images even after read-only SR7 REST API: '+JSON.stringify({native:natives,extras:extraImages}));
 const audit={mode,images:natives.slice(0,4),scripts:[],css:[],inline:[],height};
 if(mode==='light'){
  // Keep native surrounding Elementor geometry and source image order.
  const slides=natives.slice(0,4).map((url,i)=>
    '<div class="ptscps-light-slider__slide'+(i===0?' is-active':'')+'" role="group"'+
    ' aria-roledescription="slide" aria-label="'+(i+1)+' / '+Math.min(4,natives.length)+'"'+
    (i?' aria-hidden="true" inert':'')+'><picture><img alt="" width="1920" height="600"'+
    (i?' data-src="'+url+'" loading="lazy"':' src="'+url+'" loading="eager" fetchpriority="high"')+
    ' decoding="async"></picture></div>').join('');
  const slider='<section id="ptscps-light-ab" aria-label="Banner" class="ptscps-light-slider"'+
    ' data-interval="5500" style="--ptscps-slide-ratio:16/5;height:'+height+'px">'+
    '<div class="ptscps-light-slider__track">'+slides+'</div>'+
    '<div class="ptscps-light-slider__controls">'+
    '<button class="ptscps-light-slider__prev" type="button" aria-label="Previous">‹</button>'+
    '<button class="ptscps-light-slider__next" type="button" aria-label="Next">›</button>'+
    '<button class="ptscps-light-slider__toggle" type="button" aria-label="Pause" aria-pressed="false">Ⅱ</button>'+
    '</div></section>';
  module.replaceWith(slider);
  $('script[src]').each((i,el)=>{
   const u=$(el).attr('src')||'';
   if(/\/revslider\/|\/sr7(?:\.|\/)|\/(?:rbtools|tptools)(?:\.min)?\.js/i.test(u)){
    audit.scripts.push(u.split('?')[0]);$(el).remove();
   }
  });
  $('script:not([src])').each((i,el)=>{
   const v=$(el).html()||'';
   if(/\bRS_MODULES\b|\bSR7_1_1\b|\brevslider\b|\bsr7\.(?:js|init)|\btp\.jQuery\b/i.test(v)){
    audit.inline.push(v.slice(0,90));$(el).remove();
   }
  });
  $('link[rel~="stylesheet"]').each((i,el)=>{
   const u=$(el).attr('href')||'';
   if(/\/revslider\/|\/sr7(?:\.|\/)|\/revicons(?:\.|\/)/i.test(u)){
    audit.css.push(u.split('?')[0]);$(el).remove();
   }
  });
  $('style[id]').each((i,el)=>{
   if(/^sr7-|^revslider-|^rs-plugin-/i.test($(el).attr('id')||''))$(el).remove();
  });
  // These two URLs are fulfilled only in the Chrome lab, never production.
  $('head').append('<link rel="stylesheet" href="'+BASE+'ptscps-lab-light-slider.css">');
  $('body').append('<script defer src="'+BASE+'ptscps-lab-light-slider.js"></script>');
  if(!audit.scripts.length||!audit.css.length||!audit.inline.length)
   throw Error('SR7 assets or init not identified: '+JSON.stringify(audit));
 }
 return {html:$.html(),first,audit};
}
async function measure(mode,cycle,html,geometry,extraImages) {
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'ptscps-sr7-light-ab-'));
 const port=11000+((process.pid+cycle*43+(mode==='light'?71:0))%30000);
 let child=null,browser=null,ctx=null;
 const report={device,cycle,mode,ok:false,htmlFulfilled:0};
 try{
  child=spawn(chromium.executablePath(),[
   '--headless=new','--no-sandbox','--disable-dev-shm-usage',
   '--no-first-run','--no-default-browser-check','--user-data-dir='+profile,
   '--remote-debugging-port='+port,'about:blank'
  ],{stdio:'ignore'});
  let ready=false;
  for(let n=0;n<42;n++){
   if(child.exitCode!==null)throw Error('Chromium died');
   try{
    const response=await fetch('http://127.0.0.1:'+port+'/json/version',{signal:AbortSignal.timeout(900)});
    if(response.ok){ready=true;break}
   }catch{}
   await new Promise(r=>setTimeout(r,320));
  }
  if(!ready)throw Error('No CDP');
  browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);
  ctx=browser.contexts()[0];
  const patched=transform(html,mode,geometry.height,extraImages);
  report.patch=patched.audit;
  await ctx.route('https://ptscps.com.vn/**',async route=>{
   const req=route.request();
   const url=new URL(req.url());
   if(req.isNavigationRequest()&&req.resourceType()==='document'&&url.pathname==='/'){
    report.htmlFulfilled++;
    return route.fulfill({status:200,
     headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'},
     body:patched.html});
   }
   if(mode==='light'&&url.pathname==='/ptscps-lab-light-slider.css')
    return route.fulfill({status:200,contentType:'text/css',body:css});
   if(mode==='light'&&url.pathname==='/ptscps-lab-light-slider.js')
    return route.fulfill({status:200,contentType:'application/javascript',body:js});
   return route.continue();
  });
  const smoke=await ctx.newPage();
  const response=await smoke.goto(BASE,{waitUntil:'domcontentloaded',timeout:85000});
  await smoke.waitForTimeout(950);
  report.smoke=await smoke.evaluate(()=>{
   const light=document.querySelector('#ptscps-light-ab');
   const native=document.querySelector('sr7-module#SR7_1_1');
   const target=light||native,rect=target?.getBoundingClientRect();
   return {mode:document.querySelector('meta[name="ptscps-slider-lab"]')?.content,
    light:!!light,native:!!native,loaded:light?.querySelector('img')?.complete??null,
    w:Math.round(rect?.width||0),h:Math.round(rect?.height||0),
    firstImg:light?.querySelector('img')?.currentSrc||null,
    othersHaveSrc:[...(light?.querySelectorAll('img')||[])].slice(1).some(x=>x.hasAttribute('src')),
    horizontalOverflow:document.documentElement.scrollWidth>innerWidth+3};
  });
  await smoke.close();
  if(response.status()!==200||report.smoke.mode!==mode||
    report.smoke.light!==(mode==='light')||report.smoke.native!==(mode==='native')||
    report.smoke.w<350||report.smoke.h<140||report.smoke.horizontalOverflow||
    mode==='light'&&report.smoke.othersHaveSrc)
     throw Error('DOM/geometry/first frame gate '+JSON.stringify(report.smoke));
  const outfile=path.join(OUT,'lighthouse-'+cycle+'-'+mode+'.json');
  const args=[lighthouse,BASE,'--port='+port,'--only-categories=performance',
   '--output=json','--output-path='+outfile,'--quiet',
   '--max-wait-for-load=60000','--disable-storage-reset'];
  if(device==='desktop')args.push('--preset=desktop');
  const proc=spawn(process.execPath,args,{env:{...process.env,CHROME_PATH:chromium.executablePath()},
    stdio:['ignore','pipe','pipe']});
  let stderr='',timedOut=false;
  const state=await new Promise(resolve=>{
   const timeout=setTimeout(()=>{timedOut=true;proc.kill('SIGKILL')},150000);
   proc.stderr.on('data',d=>{stderr=(stderr+String(d)).slice(-2200)});
   proc.on('error',e=>{stderr+=String(e)});
   proc.on('close',(code,signal)=>{clearTimeout(timeout);resolve({code,signal})});
  });
  if(timedOut||state.code!==0)throw Error('Lighthouse failed '+JSON.stringify(state)+' '+stderr);
  const result=JSON.parse(fs.readFileSync(outfile,'utf8'));
  const get=id=>result.audits?.[id]?.numericValue??null;
  const network=result.audits?.['network-requests']?.details?.items||[];
  Object.assign(report,{
   si:round(get('speed-index')||0),fcp:round(get('first-contentful-paint')||0),
   lcp:round(get('largest-contentful-paint')||0),
   tbt:round(get('total-blocking-time')||0),
   cls:get('cumulative-layout-shift'),score:round((result.categories?.performance?.score||0)*100),
   networkRequests:network.length,networkTransfer:round(network.reduce((n,x)=>n+(x.transferSize||0),0)),
   sr7Scripts:network.filter(x=>/\/revslider\/.*\.js/.test(x.url||'')).length,
   newScript:network.filter(x=>/ptscps-lab-light-slider\.js/.test(x.url||'')).length,
   newCss:network.filter(x=>/ptscps-lab-light-slider\.css/.test(x.url||'')).length
  });
  if(report.htmlFulfilled<2||!report.si||!report.fcp||!report.lcp||
    (mode==='light'&&(report.sr7Scripts!==0||report.newCss<1||report.newScript<1))||
    result.finalUrl?.replace(/\/$/,'')!==BASE.replace(/\/$/,''))throw Error('Instrumented LH invalid '+JSON.stringify(report));
  report.ok=true;
  console.log('PTSCPS_LIGHT_AB_CASE '+JSON.stringify(report).slice(0,3800));
 }catch(e){
  report.error=String(e.stack||e).slice(-2200);
  console.log('PTSCPS_LIGHT_AB_ERROR '+JSON.stringify(report).slice(0,3800));
 }finally{
  try{await browser?.close()}catch{}
  if(child&&!child.killed)child.kill('SIGTERM');
  await new Promise(r=>setTimeout(r,180));
  fs.rmSync(profile,{recursive:true,force:true});
 }
 return report;
}
async function main(){
 const prep=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 let html,geometry,extraImages=[];
 try{
  const ctx=await prep.newContext({viewport:{width:device==='mobile'?412:1440,
   height:device==='mobile'?850:900},isMobile:device==='mobile',deviceScaleFactor:1});
  const request=await ctx.request.get(BASE,{timeout:55000});
  if(request.status()!==200)throw Error('Origin HTML not available');
  html=await request.text();
  // SR7 initially includes only slide one in markup, then hydrates 2/3 using
  // its existing public, read-only REST endpoints. Fetch the same CMS data.
  const first=(()=>{const $=load(html);const el=$('sr7-module#SR7_1_1').first();return cleanSrc(el.attr('data-ptscps-poster')||
    $('link[data-ptscps-sr7-first-preload]').attr('href')||
    el.find('sr7-slide').first().find('noscript img').attr('src'));})();
  if(!first)throw Error('Could not discover first CMS banner');
  for(const id of [2,3]){
   const u=BASE+'wp-json/sliderrevolution/sliders/1?srengine=7&slideid='+id;
   try {
    const response=await ctx.request.get(u,{timeout:25000});
    const data=await response.text();
    const normalized=data.replaceAll('\\\\/','/').replaceAll('\\/','/');
    const matches=normalized.match(/https?:\\/\\/ptscps\\.com\\.vn\\/wp-content\\/uploads\\/[^"'\\s<>,}]+?\\.(?:png|jpe?g|webp|avif)/gi)||[];
    const candidates=matches.map(cleanSrc).filter(Boolean).filter(x=>x!==first);
    if(response.status()===200&&candidates.length){
      const picked=candidates[0];
      if(!extraImages.includes(picked))extraImages.push(picked);
    }
    console.log('PTSCPS_LIGHT_AB_SLIDE_API '+JSON.stringify({id,http:response.status(),bytes:data.length,images:candidates.slice(0,5),selected:extraImages.at(-1)||null}));
   } catch(e) {
    console.log('PTSCPS_LIGHT_AB_SLIDE_API_ERROR '+JSON.stringify({id,error:String(e).slice(0,200)}));
   }
  }
  console.log('PTSCPS_LIGHT_AB_IMAGES '+JSON.stringify({first,additional:extraImages}));
  const page=await ctx.newPage();
  await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:75000});
  geometry=await page.evaluate(()=>{
   const r=document.querySelector('sr7-module#SR7_1_1')?.getBoundingClientRect();
   return {height:Math.round(r?.height||0),width:Math.round(r?.width||0)};
  });
  await ctx.close();
 }finally{await prep.close()}
 if(geometry.height<140)throw Error('Native slider has no measurable geometry');
 if(!extraImages.length)throw Error('Cannot benchmark multi-slide slider without live second slide CMS image');
 const order=cycle=>cycle%2?['light','native']:['native','light'];
 const rows=[];
 for(let cycle=0;cycle<cycles;cycle++){
  for(const mode of order(cycle)){
   let row;
   for(let attempt=0;attempt<2;attempt++){
    row=await measure(mode,cycle+1,html,geometry,extraImages);
    if(row.ok)break;
   }
   rows.push(row);
   fs.writeFileSync(path.join(OUT,'samples.json'),JSON.stringify(rows,null,2));
  }
 }
 const pairs=[];
 for(let cycle=1;cycle<=cycles;cycle++){
  const base=rows.find(x=>x.cycle===cycle&&x.mode==='native');
  const light=rows.find(x=>x.cycle===cycle&&x.mode==='light');
  if(base?.ok&&light?.ok)pairs.push({cycle,siDelta:light.si-base.si,
   fcpDelta:light.fcp-base.fcp,lcpDelta:light.lcp-base.lcp,
   tbtDelta:light.tbt-base.tbt,clsDelta:light.cls-base.cls,
   transferDelta:light.networkTransfer-base.networkTransfer,
   requestsDelta:light.networkRequests-base.networkRequests});
 }
 const summary={device,cycles,validPairs:pairs.length,geometry,
  medianSIDelta:median(pairs.map(x=>x.siDelta)),
  medianFCPDelta:median(pairs.map(x=>x.fcpDelta)),
  medianLCPDelta:median(pairs.map(x=>x.lcpDelta)),
  medianTBTDelta:median(pairs.map(x=>x.tbtDelta)),
  medianCLSDelta:median(pairs.map(x=>x.clsDelta)),
  medianTransferDelta:median(pairs.map(x=>x.transferDelta)),
  medianRequestsDelta:median(pairs.map(x=>x.requestsDelta)),
  pairs,
  caveat:'Chrome-only renderer substitution based on SAME real current SR7 images and CSS/JS of new prototype; JS/CSS served via browser route. Native slider data remains in WP, custom CMS editor not tested. Same layout height, different native layers/overlay. HTML TTFB equalized; measures actual standardized Lighthouse SI but not production PHP integration or user-side PSI.'};
 fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(summary,null,2));
 console.log('PTSCPS_LIGHT_AB_SUMMARY '+JSON.stringify(summary));
 if(pairs.length!==cycles)process.exitCode=1;
}
main().catch(e=>{console.error('PTSCPS_LIGHT_AB_FATAL '+String(e.stack||e));process.exitCode=1});
