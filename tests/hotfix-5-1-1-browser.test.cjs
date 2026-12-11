const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const {chromium, devices} = require('playwright');
const {enterSimulator} = require('./helpers/launcher.cjs');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
async function session(t, serviceWorkers='block'){
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const {defaultBrowserType,...device} = devices['iPad Mini'];
  const context = await browser.newContext({...device,serviceWorkers});
  return {context,page:await context.newPage()};
}

test('5.1.1 corrupted saved record is not overwritten by initial draw or ticks', {timeout:45000}, async t=>{
  const {page}=await session(t);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const raw='{"history":null}';
  await page.addInitScript(value=>{if(localStorage.getItem('mcdu-v3')===null)localStorage.setItem('mcdu-v3',value);},raw);
  await page.goto(url); await enterSimulator(page);
  await page.waitForFunction(()=>document.querySelector('#display').textContent.includes('MENU'));
  assert.match(await page.locator('#training-storage-status').textContent(),/上書きせず/);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(()=>localStorage.getItem('mcdu-v3')),raw);
  await page.locator('#reset').click();
  await page.waitForFunction(()=>document.querySelector('#display').textContent.includes('MENU'));
  await page.waitForFunction(()=>document.querySelector('#training-storage-status').textContent==='');
  assert.ok(await page.evaluate(()=>Array.isArray(JSON.parse(localStorage.getItem('mcdu-v3')).history)));
  await page.locator('#show-adirs').click();
  await page.waitForFunction(()=>document.querySelector('#msu-status').textContent.includes('NAV'));
  assert.equal(await page.locator('#isdu-displays [data-slot]').count(),13);
  assert.deepEqual(errors,[]);
});

test('5.1.1 partial startup cannot mark the simulator ready', {timeout:45000}, async t=>{
  const {page}=await session(t);
  const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
  await page.route('**/app.js', route=>route.fulfill({contentType:'text/javascript',
    body:app.replace("document.getElementById('training-simulator').dataset.appInitialized = 'true';",
      "throw new Error('TEST FIXTURE: initialization interrupted');")}));
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.locator('#cover-enter').click();await page.locator('#launch-mcdu').click();
  await page.waitForFunction(()=>document.getElementById('training-simulator').dataset.bootState==='failed');
  assert.equal(await page.locator('#display > *').count(),14);
  assert.equal(await page.locator('#sim-screens').evaluate(el=>el.inert),true);
  assert.equal(await page.evaluate(()=>window.B737TrainingLauncher.ready),false);
  assert.ok(errors.some(e=>e.includes('initialization interrupted')));
});

test('5.1.1 verified offline status agrees on launcher and simulator', {timeout:70000}, async t=>{
  const {context,page}=await session(t,'allow');
  await page.goto(url);
  await page.locator('#cover-enter').click();
  await page.waitForFunction(()=>document.getElementById('training-cache-status').dataset.ready==='true');
  assert.equal(await page.locator('#offline').textContent(),'Offline cache ready');
  await context.setOffline(true);
  await page.reload();
  await enterSimulator(page);
  await page.waitForFunction(()=>document.querySelector('#display').textContent.includes('MENU'));
  await page.waitForFunction(()=>document.getElementById('training-cache-status').dataset.ready==='true');
  assert.equal(await page.locator('#offline').textContent(),'Offline cache ready');
});
