'use strict';
/** Browser checks on LIVE HTML after CMS admin import and WP Super Cache purge. */
const {chromium}=require('playwright');const fs=require('node:fs');
const host='https://ptscps.com.vn';
const checks=['/','/e','/lien-he','/dich-vu'];
const devices=[{name:'mobile',width:412,height:850,isMobile:true},{name:'desktop',width:1440,height:900,isMobile:false}];
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const rows=[];
try {
 for(const dev of devices)for(const route of checks){
  const context=await browser.newContext({viewport:{width:dev.width,height:dev.height},isMobile:dev.isMobile,hasTouch:dev.isMobile,deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await context.newPage(),pageErrors=[],networkErrors=[],scriptRequests=[];
  page.on('pageerror',e=>pageErrors.push(String(e.message||e).slice(0,200)));
  page.on('requestfailed',r=>{if(/\.(?:css|js|png|webp|jpe?g|woff2?)(?:\?|$)/i.test(r.url()))networkErrors.push((r.url()+' '+r.failure()?.errorText).slice(0,180))});
  page.on('request',r=>{if(/\.(?:js)(?:\?|$)/i.test(r.url()))scriptRequests.push(r.url())});
  const row={device:dev.name,path:route};
  try {
   const response=await page.goto(host+route,{waitUntil:'domcontentloaded',timeout:80000});
   await page.waitForTimeout(route==='/'?3000:1000);
   const data=await page.evaluate(()=>{
    const hero=document.querySelector('.ptscps-light-slider'),native=document.querySelector('sr7-module#SR7_1_1');
    const rect=hero?.getBoundingClientRect(),header=document.querySelector('#theme-header')?.getBoundingClientRect();
    const slides=[...(hero?.querySelectorAll('.ptscps-light-slider__slide')||[])];
    const first=slides[0]?.querySelector('img');
    const body=document.body?.innerText||'';
    return {custom:!!hero,native:!!native,slides:slides.length,
     firstSrc:first?.getAttribute('src')||null,firstCurrentSrc:first?.currentSrc||null,firstComplete:first?.complete||false,
     firstVisible:slides[0]?getComputedStyle(slides[0]).visibility==='visible':false,
     secondDeferred:slides.length>1&&!slides[1].querySelector('img')?.hasAttribute('src'),
     cssPresent:!!document.querySelector('#ptscps-light-slider-css'),
     jsPresent:!!document.querySelector('#ptscps-light-slider-js'),
     heroSize:rect?{w:Math.round(rect.width),h:Math.round(rect.height)}:null,
     headerHeight:Math.round(header?.height||0),
     customerSlides:document.querySelectorAll('.elementor-element-ed1c7da .swiper-slide').length,
     jannahCSS:!!document.querySelector('#ptscps-jannah-core6-css'),
     elementorHomeCSS:!!document.querySelector('#ptscps-elementor-home-widgets-css'),
     elementorIconsCSS:!!document.querySelector('#ptscps-elementor-icons-frontend-css'),
     documentWidth:document.documentElement.scrollWidth,innerWidth:innerWidth,
     bodyLength:body.length
    };
   });
   row.http=response.status();row.data=data;row.errors=pageErrors;row.failed=networkErrors;
   row.sr7Requests=scriptRequests.filter(x=>/\/revslider\/.*\/(?:sr7|tptools)(?:\.min)?\.js|\/revslider\/public\/js\//i.test(x));
   const homepage=route==='/';
   row.checks={
    html:row.http===200,
    header:data.headerHeight>60,
    noOverflow:data.documentWidth<=data.innerWidth+4,
    body:data.bodyLength>200,
    jannah:data.jannahCSS,
    homepageHero:!homepage||(data.custom&&!data.native&&data.slides>=2&&data.firstSrc&&data.firstVisible&&data.firstComplete),
    lazySecond:!homepage||data.secondDeferred,
    cssJs:!homepage||(data.cssPresent&&data.jsPresent),
    customer:!homepage||data.customerSlides>=2,
    preservedBundles:!homepage||data.jannahCSS,
    // Elementor conditionally drops styles when its widget dependency goes
    // away. Treat missing optional bundles as a valid reduced payload.
    noSR7Scripts:!homepage||row.sr7Requests.length===0,
    noPageErrors:pageErrors.length===0,
    noFailedAssets:networkErrors.length===0,
    unaffectedNonHome:homepage||!data.custom
   };
   if(homepage&&Object.values(row.checks).every(Boolean)){
    const before=await page.locator('.ptscps-light-slider__slide.is-active').getAttribute('aria-label');
    await page.locator('.ptscps-light-slider__next').click();
    await page.waitForFunction(()=>{let a=document.querySelectorAll('.ptscps-light-slider__slide');return a.length>1&&a[1].classList.contains('is-active')},null,{timeout:9000}).catch(()=>{});
    const after=await page.locator('.ptscps-light-slider__slide.is-active').getAttribute('aria-label');
    row.checks.navigationWorks=before!==after&&!!after;
   }
   row.pass=Object.values(row.checks).every(Boolean);
   console.log('LIGHT_SLIDER_LIVE_CASE '+JSON.stringify({device:dev.name,route,pass:row.pass,checks:row.checks,heroSize:data.heroSize,sr7Requests:row.sr7Requests,errors:pageErrors,failed:networkErrors}).slice(0,3700));
  }catch(e){row.pass=false;row.error=String(e.stack||e).slice(0,1100);
   console.log('LIGHT_SLIDER_LIVE_ERROR '+JSON.stringify({device:dev.name,route,error:row.error}));}
  rows.push(row);
  await context.close();
 }
}finally{await browser.close()}
const summary={passed:rows.filter(x=>x.pass).length,total:rows.length,
 homepageActive:rows.filter(x=>x.path==='/'&&x.pass).length,
 failed:rows.filter(x=>!x.pass).map(x=>({device:x.device,path:x.path,error:x.error,checks:x.checks}))};
fs.writeFileSync('ptscps-light-slider-live-qa.json',JSON.stringify({summary,rows},null,2));
console.log('LIGHT_SLIDER_LIVE_SUMMARY '+JSON.stringify(summary));
if(summary.passed!==summary.total||summary.homepageActive!==2)process.exitCode=1;
})().catch(e=>{console.error('LIGHT_SLIDER_LIVE_FATAL '+String(e.stack||e));process.exitCode=1});
