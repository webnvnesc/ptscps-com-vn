'use strict';
const {chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const failures=[];
try{
 for(const device of [{name:'mobile',width:412},{name:'desktop',width:1440}]){
  const context=await browser.newContext({viewport:{width:device.width,height:900},isMobile:device.width<768,hasTouch:device.width<768,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/\/2024\/12\/banner(?:-|\.)(?:[a-z0-9-]*\.)?png/i.test(new URL(r.url()).pathname))requests.push(r.url())});
  const resp=await page.goto('https://ptscps.com.vn/',{waitUntil:'domcontentloaded',timeout:85000});
  await page.waitForTimeout(2200);
  const info=await page.evaluate(()=>{
   const html=document.documentElement.outerHTML;
   const b=[...document.images].filter(i=>i.src.includes('/2024/12/banner'));
   return {hasWidget:!!document.querySelector('.elementor-element-f8cc42a'),hasImg:!!document.querySelector('.wp-image-5039'),
     htmlReferences:html.includes('/2024/12/banner'),bannerImages:b.map(i=>i.currentSrc),
     hero:!!document.querySelector('.ptscps-light-slider'),
     logos:document.querySelectorAll('.ptscps-customer-native__item').length,
     scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};
  });
  const passed=resp.status()===200&&!info.hasImg&&!info.htmlReferences&&requests.length===0
   &&info.hero&&info.logos===19&&info.scrollWidth<=info.viewport+4&&errors.length===0;
  console.log('SEASONAL_BANNER_QA '+JSON.stringify({device:device.name,passed,status:resp.status(),info,requests,errors}));
  if(!passed)failures.push(device.name);
  await context.close();
 }
 const page=await browser.newPage();
 const res=await page.goto('https://ptscps.com.vn/lien-he',{waitUntil:'domcontentloaded',timeout:85000});
 if(res.status()!==200)failures.push('nonhome');
 await page.close();
}finally{await browser.close()}
console.log('SEASONAL_BANNER_SUMMARY '+JSON.stringify({success:failures.length===0,failures}));
if(failures.length)process.exitCode=1;
})().catch(e=>{console.error('SEASONAL_BANNER_FATAL '+String(e.stack||e));process.exitCode=1});
