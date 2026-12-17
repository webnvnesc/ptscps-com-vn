'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=__dirname;
const pix=color=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="400"><rect width="100%" height="100%" fill="'+color+'"/></svg>');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-extensions']});
 const cases=[];
 try {
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?840:900},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const html='<!doctype html><html><head><meta charset="utf-8"><style>'+
    fs.readFileSync(path.join(root,'assets/slider.css'),'utf8')+
    '</style></head><body style="margin:0"><section id="slider" class="ptscps-light-slider" data-interval="5500" style="--ptscps-slide-ratio:16/5"><div class="ptscps-light-slider__track">'+
    ['#135da2','#a33827','#2a843c'].map((color,i)=>
      '<div class="ptscps-light-slider__slide'+(i===0?' is-active':'')+'" role="group" aria-label="'+(i+1)+' / 3"'+(i>0?' aria-hidden="true" inert':'')+'><picture><img '+
      (i===0?'src="':'data-src="')+pix(color)+'" alt="Slide '+(i+1)+'" width="1280" height="400"></picture></div>'
    ).join('')+'</div><div class="ptscps-light-slider__controls"><button class="ptscps-light-slider__prev" type="button" aria-label="Previous">‹</button><button class="ptscps-light-slider__next" type="button" aria-label="Next">›</button><button class="ptscps-light-slider__toggle" type="button" aria-label="Pause" aria-pressed="false">Ⅱ</button></div></section></body></html>';
  await page.setContent(html,{waitUntil:'domcontentloaded'});
  await page.locator('.ptscps-light-slider__slide.is-active img').waitFor({state:'visible'});
  const before=await page.evaluate(()=>{
   const box=document.querySelector('#slider').getBoundingClientRect();
   const slides=[...document.querySelectorAll('.ptscps-light-slider__slide')];
   return {firstSrc:slides[0].querySelector('img').hasAttribute('src'),
    nextNotLoaded:!slides[1].querySelector('img').hasAttribute('src'),
    thirdNotLoaded:!slides[2].querySelector('img').hasAttribute('src'),
    visibleFirst:getComputedStyle(slides[0]).visibility==='visible',
    w:Math.round(box.width),h:Math.round(box.height),
    overflow:document.documentElement.scrollWidth>innerWidth+2};
  });
  assert.ok(before.firstSrc&&before.visibleFirst&&before.nextNotLoaded&&before.thirdNotLoaded);
  assert.equal(before.overflow,false);
  assert.ok(before.h>100);
  await page.addScriptTag({path:path.join(root,'assets/slider.js')});
  await page.locator('.ptscps-light-slider__next').click();
  await page.waitForFunction(()=>document.querySelectorAll('.ptscps-light-slider__slide')[1].classList.contains('is-active'));
  const after=await page.evaluate(()=>{
   const s=[...document.querySelectorAll('.ptscps-light-slider__slide')];
   return {secondSrc:s[1].querySelector('img').hasAttribute('src'),
    firstHidden:s[0].getAttribute('aria-hidden')==='true',
    secondFocus:!s[1].hasAttribute('inert'),
    thirdNotLoaded:!s[2].querySelector('img').hasAttribute('src')};
  });
  assert.ok(after.secondSrc&&after.firstHidden&&after.secondFocus&&after.thirdNotLoaded);
  await page.locator('.ptscps-light-slider__prev').click();
  await page.waitForFunction(()=>document.querySelector('.ptscps-light-slider__slide').classList.contains('is-active'));
  await page.locator('.ptscps-light-slider__toggle').click();
  assert.equal(await page.locator('.ptscps-light-slider__toggle').getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  cases.push({width,before,after,noBrowserErrors:true});
  console.log('LIGHT_SLIDER_BROWSER_PASS '+JSON.stringify(cases[cases.length-1]));
  await ctx.close();
 }
 }finally{await browser.close()}
 console.log('LIGHT_SLIDER_QA_SUMMARY '+JSON.stringify({passed:cases.length,total:2,
  scriptBytes:fs.statSync(path.join(root,'assets/slider.js')).size,
  cssBytes:fs.statSync(path.join(root,'assets/slider.css')).size}));
})().catch(e=>{console.error('LIGHT_SLIDER_QA_FAIL '+String(e.stack||e));process.exitCode=1});
