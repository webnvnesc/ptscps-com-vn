'use strict';
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
let failures=[];
try {
for(const cfg of [{name:'mobile',width:412,height:850,mobile:true},{name:'desktop',width:1440,height:900,mobile:false}]){
 const ctx=await b.newContext({viewport:{width:cfg.width,height:cfg.height},isMobile:cfg.mobile,hasTouch:cfg.mobile,serviceWorkers:'block'});
 const p=await ctx.newPage(), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const res=await p.goto('https://ptscps.com.vn/',{waitUntil:'domcontentloaded',timeout:80000});
 const container=p.locator('.elementor-element-ed1c7da');
 const result=await container.evaluate(el=>{
   const native=el.querySelector('.ptscps-customer-native'),track=el.querySelector('.ptscps-customer-native__track');
   return {native:!!native,images:el.querySelectorAll('.ptscps-customer-native__item img').length,
     swiper:el.querySelectorAll('.swiper,.swiper-slide').length,arrowCount:el.querySelectorAll('.ptscps-customer-native__arrow').length,
     allDimensions:[...el.querySelectorAll('.ptscps-customer-native__item img')].every(i=>Number(i.getAttribute('width'))>0&&Number(i.getAttribute('height'))>0),
     total:track?.scrollWidth,viewport:track?.clientWidth,
     docWidth:document.documentElement.scrollWidth,screen:innerWidth,rect:el.getBoundingClientRect().height};
 });
 await container.scrollIntoViewIfNeeded();
 await p.waitForTimeout(650);
 const track=p.locator('.ptscps-customer-native__track');
 const before=await track.evaluate(e=>e.scrollLeft);
 await p.locator('.ptscps-customer-native__next').click();
 await p.waitForTimeout(900);
 const after=await track.evaluate(e=>e.scrollLeft);
 // Test swipe via natural scroll gesture equivalent on the native scrollable.
 await track.evaluate(e=>e.scrollBy({left:150,behavior:'instant'}));
 await p.waitForTimeout(80);
 const afterSwipe=await track.evaluate(e=>e.scrollLeft);
 const ok=res.status()===200&&result.native&&result.images===19&&result.swiper===0&&result.arrowCount===2
  &&result.allDimensions&&result.total>result.viewport*1.5&&result.rect>80&&result.rect<420
  &&result.docWidth<=result.screen+4&&after>before+1&&afterSwipe>after+1&&errors.length===0;
 console.log('CUSTOMER_NATIVE_QA '+JSON.stringify({device:cfg.name,ok,http:res.status(),...result,before,after,afterSwipe,errors}));
 if(!ok)failures.push(cfg.name);
 await ctx.close();
}
const p=await b.newPage();const res=await p.goto('https://ptscps.com.vn/lien-he',{waitUntil:'domcontentloaded',timeout:75000});
const nativeCount=await p.locator('.ptscps-customer-native').count();
if(res.status()!==200||nativeCount!==0)failures.push('nonhome');
await p.close();
}finally{await b.close()}
console.log('CUSTOMER_NATIVE_SUMMARY '+JSON.stringify({passed:failures.length===0,failed:failures}));
if(failures.length)process.exitCode=1;
})().catch(e=>{console.error('CUSTOMER_NATIVE_FATAL '+e.stack);process.exitCode=1});
