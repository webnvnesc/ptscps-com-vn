'use strict';
/* Authenticated WordPress UI migration only. Never hardcode usernames/passwords. */
const {chromium}=require('playwright');
const fs=require('node:fs');
const host='https://ptscps.com.vn';
const mode=process.argv[2]||'enable';
if(!['enable','disable'].includes(mode))throw Error('Usage: enable | disable');
(async()=>{
 if(!process.env.WP_ADMIN_USERNAME||!process.env.WP_ADMIN_PASSWORD)throw Error('Missing WP admin secrets');
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const state={mode,authenticated:false,source:null,imported:null,active:null};
 try{
  const page=await browser.newPage();
  const response=await page.goto(host+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:80000});
  if(response.status()>=400)throw Error('Login page failed');
  if(await page.locator('#user_login').count()){
   await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
   await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
   await Promise.allSettled([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.locator('#wp-submit').click()]);
  }
  const url=host+'/wp-admin/edit.php?post_type=ptscps_slide&page=ptscps-ls-migration';
  let admin=await page.goto(url,{waitUntil:'domcontentloaded',timeout:85000});
  if(admin.status()!==200||!await page.locator('#ptscps-import-status').count())throw Error('Migration admin screen unavailable or access denied');
  state.authenticated=true;
  state.source=(await page.locator('#ptscps-import-status').innerText()).trim();
  state.imported=(await page.locator('#ptscps-cms-count').innerText()).trim();
  state.active=(await page.locator('#ptscps-frontend-state').innerText()).trim();
  console.log('LIGHT_SLIDER_ADMIN_BEFORE '+JSON.stringify(state));
  if(mode==='enable'){
   if(!/^\s*SR7:\s*[2-9]\d*\s+ảnh hợp lệ/.test(state.source))
    throw Error('SR7 model did not validate 2+ slide images: '+state.source);
   if(Number(state.imported)===0){
    await Promise.allSettled([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:80000}),page.locator('#ptscps-import-action').click()]);
    admin=await page.goto(url,{waitUntil:'domcontentloaded',timeout:85000});
   }
   const count=Number((await page.locator('#ptscps-cms-count').innerText()).trim());
   if(count<2)throw Error('CMS import invalid count '+count+' notice '+(await page.locator('body').innerText()).slice(-450));
   if(!(await page.locator('#ptscps-frontend-state').innerText()).includes('Đang bật')){
    await Promise.allSettled([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:80000}),page.locator('#ptscps-enable-action').click()]);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:85000});
   }
   const active=(await page.locator('#ptscps-frontend-state').innerText()).trim();
   if(!active.includes('Đang bật slider mới'))throw Error('CMS did not enable new frontend: '+active);
   state.active=active;state.imported=String(count);
  } else {
   if((await page.locator('#ptscps-frontend-state').innerText()).includes('Đang bật')){
    await Promise.allSettled([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:80000}),page.locator('#ptscps-disable-action').click()]);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:85000});
   }
   const active=(await page.locator('#ptscps-frontend-state').innerText()).trim();
   if(!active.includes('Đang dùng SR7'))throw Error('CMS did not disable: '+active);
   state.active=active;
  }
  state.success=true;
  fs.writeFileSync('ptscps-light-slider-admin-cutover.json',JSON.stringify(state,null,2));
  console.log('LIGHT_SLIDER_ADMIN_SUCCESS '+JSON.stringify(state));
 }finally{await browser.close()}
})().catch(e=>{console.error('LIGHT_SLIDER_ADMIN_ERROR '+String(e.stack||e).slice(0,1700));process.exitCode=1});
