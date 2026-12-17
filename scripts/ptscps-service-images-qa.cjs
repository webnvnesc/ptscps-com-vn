'use strict';
const {chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const paths=['pps1-1','pps5-1','pps-giacong','ckbd-2'];
const failures=[];
try {
 for(const d of [{name:'mobile',width:412,isMobile:true},{name:'desktop',width:1440,isMobile:false}]){
  const context=await browser.newContext({viewport:{width:d.width,height:900},deviceScaleFactor:1,isMobile:d.isMobile,hasTouch:d.isMobile,serviceWorkers:'block'});
  const page=await context.newPage();let requests=[],errors=[];
  page.on('request',r=>{if(paths.some(p=>r.url().includes('/2019/10/'+p)))requests.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  const response=await page.goto('https://ptscps.com.vn/',{waitUntil:'domcontentloaded',timeout:80000});
  await page.waitForTimeout(2200);
  const data=await page.evaluate(()=>{
    const col=document.querySelector('.elementor-element-e00d7ec');
    const ids=['a9bfb0d','6814a64','caa4541','f91c48b'];
    const arr=ids.map(id=>{
      const widget=document.querySelector('.elementor-element-'+id);
      const img=widget?.querySelector('img');
      return {id,hasImage:!!img,loading:img?.getAttribute('loading'),
        sizes:img?.getAttribute('sizes'),src:img?.getAttribute('src'),
        srcset:img?.getAttribute('srcset'),actual:img?.currentSrc,
        renderedWidth:img?.getBoundingClientRect().width,
        hasLink:!!img?.closest('a[href]'),
        declaredWidth:img?.getAttribute('width'),declaredHeight:img?.getAttribute('height')};
    });
    return {colHidden:col?getComputedStyle(col).display==='none':null,arr,
      documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,
      hero:!!document.querySelector('.ptscps-light-slider'),
      customers:document.querySelectorAll('.ptscps-customer-native__item').length};
  });
  const imageCorrect=data.arr.every(x=>x.hasImage&&x.loading==='lazy'&&x.sizes?.includes('120px')
   &&x.src?.includes('/wp-content/uploads/')&&x.srcset?.includes('300w')&&x.hasLink&&Number(x.declaredWidth)>0&&Number(x.declaredHeight)>0);
  if(!d.isMobile) {
   await page.locator('.elementor-element-e00d7ec').scrollIntoViewIfNeeded();
   await page.waitForTimeout(1200);
  }
  const result={device:d.name,http:response.status(),imageCorrect,hidden:data.colHidden,
   imageRequests:requests.map(u=>u.split('/').at(-1)),actualImages:data.arr.map(x=>({id:x.id,current:x.actual?.split('/').at(-1),w:x.renderedWidth})),
   hero:data.hero,customers:data.customers,overflow:data.documentWidth>data.viewport+4,errors};
  result.pass=response.status()===200&&imageCorrect&&data.hero&&data.customers===19
   &&!result.overflow&&errors.length===0
   &&(d.isMobile?(data.colHidden&&requests.length===0):(!data.colHidden&&requests.length>0));
  console.log('SERVICE_IMAGES_QA '+JSON.stringify(result));
  if(!result.pass)failures.push(d.name);
  await context.close();
 }
 const p=await browser.newPage();
 const res=await p.goto('https://ptscps.com.vn/lien-he',{waitUntil:'domcontentloaded',timeout:80000});
 if(res.status()!==200)failures.push('nonhome');
 await p.close();
}finally{await browser.close();}
console.log('SERVICE_IMAGES_QA_SUMMARY '+JSON.stringify({pass:failures.length===0,failures}));
if(failures.length)process.exitCode=1;
})().catch(e=>{console.error('SERVICE_IMAGES_QA_FATAL '+String(e.stack||e));process.exitCode=1;});
