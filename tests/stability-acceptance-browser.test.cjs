const assert=require('node:assert/strict');
const test=require('node:test');
const {chromium,devices}=require('playwright');
const {enterSimulator}=require('./helpers/launcher.cjs');
const url=process.env.MCDU_TEST_URL||'http://localhost:3000/';
async function session(t,serviceWorkers='block'){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const {defaultBrowserType,...device}=devices['iPad Mini'];
  const context=await browser.newContext({...device,serviceWorkers});
  return {context,page:await context.newPage()};
}
test('5.1.1 print-media visibility, CUT and history use the same permission and report', {timeout:50000},async t=>{
  const {page}=await session(t);
  const now=Date.now();
  const job=(id,metadata=null)=>({id,title:id,source:'ACARS',lines:['AUTHORED TRAINING FIXTURE'],content:'AUTHORED TRAINING FIXTURE',status:'COMPLETED',createdAtUtc:now-60000,completedAt:now-50000,metadata});
  const jobs=[job('ALLOWED'),job('NO EXPORT',{dataType:'RECORDED_FACTUAL_SUMMARY',trainingOnly:true,publicReleaseEligible:false,printExportAllowed:false,licenseExpiresAtUtc:new Date(now+3600000).toISOString()})];
  await page.addInitScript(jobs=>{if(!localStorage.getItem('mcdu-v3'))localStorage.setItem('mcdu-v3',JSON.stringify({perfAcars:{link:{printer:jobs}}}));},jobs);
  await page.goto(url);await enterSimulator(page);await page.waitForFunction(()=>document.querySelector('#display').textContent.includes('MENU'));
  await page.locator('#show-printer').click();
  await page.waitForFunction(()=>document.querySelector('#printer-paper').textContent.includes('NO EXPORT'));
  assert.equal(await page.locator('#printer-paper').count(),1);
  for(const id of ['printer-download','printer-pdf','printer-reprint'])assert.equal(await page.locator('#'+id).isDisabled(),true);
  await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('#printer-paper').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  assert.equal(await page.locator('#printer-paper-installed').evaluate(el=>getComputedStyle(el).visibility),'hidden');
  await page.emulateMedia({media:'screen'});
  await page.locator('#printer-history').selectOption('ALLOWED');
  assert.match(await page.locator('#printer-paper').textContent(),/^ALLOWED/);
  for(const id of ['printer-download','printer-pdf','printer-reprint'])assert.equal(await page.locator('#'+id).isEnabled(),true);
  await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('#printer-paper').evaluate(el=>getComputedStyle(el).visibility),'visible');
  await page.emulateMedia({media:'screen'});
  await page.locator('#printer-cut').click();
  assert.equal(await page.locator('#printer-paper').evaluate(el=>el.dataset.exportAllowed),'false');
  for(const id of ['printer-download','printer-pdf','printer-reprint'])assert.equal(await page.locator('#'+id).isDisabled(),true);
  await page.locator('#printer-history').selectOption('ALLOWED');
  assert.equal(await page.locator('#printer-pdf').isEnabled(),true);
});
test('5.1.1 real worker refuses OFFLINE READY when a precached resource is missing', {timeout:55000},async t=>{
  const {page}=await session(t,'allow');
  await page.goto(url);await page.locator('#cover-enter').click();
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  const removed=await page.evaluate(async()=>{
    const version=document.querySelector('meta[name="training-app-version"]').content;
    const name=(await caches.keys()).find(k=>k.startsWith('mcdu-pwa:')&&k.endsWith(':'+version));
    if(!name)return false;
    const cache=await caches.open(name);
    const result=await cache.delete(new URL('app.js',location.href).href);
    window.dispatchEvent(new Event('online'));
    return result;
  });
  assert.equal(removed,true); // isolated disposable browser context only
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='false');
  assert.match(await page.locator('#offline').textContent(),/not verified/);
});
