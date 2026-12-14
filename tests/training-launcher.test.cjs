const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices } = require('playwright');
const { enterSimulator } = require('./helpers/launcher.cjs');

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const availableModules = [
  'Hydraulic Power', 'Electric Power', 'Pneumatic Power',
  'MCDU', 'Exterior', 'Interior', 'Flight Control', 'Air Conditioning', 'Engine Bleed Air', 'Engine'
];

async function session(t, device = devices['iPad Mini'], offline = false) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox']
  });
  t.after(() => browser.close());
  const { defaultBrowserType, ...config } = device;
  const context = await browser.newContext({ ...config, serviceWorkers: offline ? 'allow' : 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'launcher and simulator must not throw page errors'));
  return { context, page };
}

async function notInitialized(page) {
  assert.equal(await page.locator('#display > *').count(), 0, 'MCDU must not mount behind the cover or menu');
  assert.equal(await page.evaluate(() => localStorage.getItem('mcdu-v3')), null,
    'opening the learning menu must not create simulator state');
}

async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'the current screen must fit the viewport without horizontal scrolling');
}

async function waitForMcduMenu(page) {
  await page.waitForFunction(() => document.getElementById('display').textContent.includes('MENU'));
}

test('No.11 cover, ten learning modules, two future modules and one-time MCDU initialization',
  { timeout: 45000 }, async t => {
    const { page } = await session(t);
    await page.goto(url);
    await page.locator('#training-cover').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#training-menu').isVisible(), false);
    assert.equal(await page.locator('#training-simulator').isVisible(), false);
    await notInitialized(page);

    await page.locator('#cover-enter').click();
    await page.locator('#training-menu').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#training-cover').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'training-menu-title');
    const cards = page.locator('#training-menu .training-module, #launch-mcdu');
    assert.equal(await cards.count(), 10);
    const labels = await cards.allTextContents();
    for (const name of availableModules) assert.ok(labels.some(label => label.includes(name)), name);
    // aria-disabled communicates unavailable learning content; the explanatory toast stays clickable.
    const locked = page.locator('#training-menu .training-module[aria-disabled="true"]');
    assert.equal(await locked.count(), 2);
    for (let i = 0; i < 2; i++) {
      await locked.nth(i).click({ force: true });
      await page.waitForFunction(() => /実装|準備|今後|COMING SOON/i.test(document.getElementById('training-toast').textContent));
      assert.equal(await page.locator('#training-menu').isVisible(), true);
      assert.equal(await page.locator('#training-simulator').isVisible(), false);
      await notInitialized(page);
    }
    await page.locator('#training-diagram-open').click();
    await page.locator('#training-diagram').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#training-diagram').evaluate(element => element.matches(':modal')), true);
    assert.ok(await page.locator('#training-diagram svg').count() > 0, 'the overview drawing must be present');
    await page.locator('#training-diagram-close').click();
    await page.locator('#training-diagram').waitFor({ state: 'hidden' });
    await notInitialized(page);
    assert.notEqual(await page.locator('#launch-mcdu').getAttribute('aria-disabled'), 'true');
    await page.locator('#launch-mcdu').click();
    await page.locator('#training-simulator').waitFor({ state: 'visible' });
    await waitForMcduMenu(page);
    assert.equal(await page.locator('#display > *').count(), 14, 'the existing 14-line CDU renderer is retained');
    await page.evaluate(() => { window.fixtureOriginalUnit = document.getElementById('unit'); });
    await page.locator('#unit').getByRole('button', { name: 'A', exact: true }).click();
    const scratch = await page.locator('.cdu-scratchpad').textContent();
    assert.ok(scratch.includes('A'));
    await page.locator('#training-home').click();
    await page.locator('#training-menu').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#training-simulator').isVisible(), false);
    await page.locator('#launch-mcdu').click();
    await page.locator('#training-simulator').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => document.getElementById('unit') === window.fixtureOriginalUnit), true,
      'returning to the learning menu must retain the live simulator DOM');
    assert.equal(await page.locator('.cdu-scratchpad').textContent(), scratch,
      'the unfinished scratchpad entry must survive a round trip');
    assert.equal(await page.locator('script[src$="app.js"]').count(), 1,
      'the app must initialize once per document');
  });

test('No.11 iPhone and iPad cover and menu fit portrait and landscape, with usable targets',
  { timeout: 45000 }, async t => {
    const { page } = await session(t, devices['iPhone 13 Mini']);
    await page.goto(url);
    await page.locator('#training-cover').waitFor({ state: 'visible' });
    for (const viewport of [
      { width: 375, height: 812 }, { width: 812, height: 375 },
      { width: 810, height: 1080 }, { width: 1080, height: 810 }
    ]) {
      await page.setViewportSize(viewport);
      await noOverflow(page);
      const button = await page.locator('#cover-enter').boundingBox();
      assert.ok(button.width >= 44 && button.height >= 44, 'start button must remain a usable touch target');
    }
    await page.locator('#cover-enter').click();
    await page.locator('#training-menu').waitFor({ state: 'visible' });
    for (const viewport of [
      { width: 375, height: 812 }, { width: 812, height: 375 },
      { width: 810, height: 1080 }, { width: 1080, height: 810 }
    ]) {
      await page.setViewportSize(viewport);
      await noOverflow(page);
      const sizes = await page.locator('#training-menu .training-module, #launch-mcdu').evaluateAll(nodes => nodes.map(node => {
        const { width, height } = node.getBoundingClientRect();
        return { width, height, hasIcon: !!node.querySelector('svg, img') };
      }));
      for (const card of sizes) {
        assert.ok(card.width >= 44 && card.height >= 44, 'learning cards must remain usable touch targets');
        assert.ok(card.hasIcon, 'each learning module needs its own icon');
      }
    }
  });

test('No.11 caching from the cover supports an offline cold launch through menu into MCDU',
  { timeout: 70000 }, async t => {
    const { context, page } = await session(t, devices['iPad Mini'], true);
    await page.goto(url);
    await page.locator('#training-cover').waitFor({ state: 'visible' });
    await notInitialized(page);
    await page.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active?.state === 'activated' && !!navigator.serviceWorker.controller;
    });
    await context.setOffline(true);
    await page.reload();
    await page.locator('#training-cover').waitFor({ state: 'visible' });
    await notInitialized(page);
    await enterSimulator(page);
    await waitForMcduMenu(page);
    assert.equal(await page.locator('#display > *').count(), 14);
    await page.locator('#show-adirs').click();
    assert.equal(await page.locator('#sim-screens').getAttribute('data-screen'), 'adirs');
    await page.locator('#show-printer').click();
    assert.equal(await page.locator('#sim-screens').getAttribute('data-screen'), 'printer');
    await page.locator('#show-mcdu').click();
    await page.locator('#training-home').click();
    await page.locator('#training-menu').waitFor({ state: 'visible' });
    await noOverflow(page);
    assert.equal(await page.locator('#training-menu .training-module, #launch-mcdu').count(), 10);
  });

test('No.11 LAUNCH-06/11/12 slow dependency, early menu, Back/Forward and deferred boot',
  {timeout:45000},async t=>{
    const {page}=await session(t);
    let resume;const gate=new Promise(resolve=>{resume=resolve;});t.after(()=>resume());
    await page.route('**/data/nav-data.js',async route=>{await gate;await route.continue();});
    await page.goto(url,{waitUntil:'commit'});
    // The shell must work before the parser-blocking dependency has returned.
    await page.locator('#cover-enter').click();
    await page.locator('#launch-mcdu').click();
    await page.locator('#training-load-status').waitFor({state:'visible'});
    assert.equal(await page.locator('#training-simulator-entry').count(),0);
    await page.evaluate(()=>history.back());
    await page.locator('#training-menu').waitFor({state:'visible'});
    await page.evaluate(()=>history.forward());
    await page.locator('#training-simulator').waitFor({state:'visible'});
    assert.equal(await page.locator('#training-simulator-entry').count(),0);
    await page.locator('#training-home').click();
    resume();
    await page.waitForFunction(()=>document.readyState==='complete');
    assert.equal(await page.locator('#training-menu').isVisible(),true);
    await notInitialized(page);
    await page.locator('#launch-mcdu').click();
    await page.waitForFunction(()=>window.B737TrainingLauncher?.ready===true);
    await waitForMcduMenu(page);
    assert.equal(await page.locator('#training-simulator-entry').count(),1);
  });

test('No.11 LAUNCH-13 app loads while hidden, resumes same DOM and renders DU', {timeout:45000},async t=>{
  const {page}=await session(t);
  let resume;const gate=new Promise(resolve=>{resume=resolve;});t.after(()=>resume());
  await page.route('**/app.js',async route=>{await gate;await route.continue();});
  await page.goto(url);
  await page.locator('#cover-enter').click();await page.locator('#launch-mcdu').click();
  await page.locator('#training-simulator-entry').waitFor({state:'attached'});
  await page.locator('#training-home').click();resume();
  await page.waitForFunction(()=>window.B737TrainingLauncher?.ready===true);
  assert.equal(await page.locator('#training-menu').isVisible(),true);
  await page.locator('#launch-mcdu').click();await waitForMcduMenu(page);
  await page.locator('#show-nd').click();
  await page.waitForFunction(()=>document.querySelector('#nd-svg')?.getBoundingClientRect().width>100);
  assert.ok(await page.locator('#nd-svg').evaluate(svg=>svg.children.length>0));
  await page.locator('#show-mcdu').click();
  assert.equal(await page.locator('#display > *').count(),14);
  assert.equal(await page.locator('#training-simulator-entry').count(),1);
});

test('No.11 LAUNCH-07/09 WebKit iPad-sized offline cold launch into MCDU and independent modules', {skip:!process.env.MCDU_TEST_WEBKIT,timeout:80000},async t=>{
  const {webkit}=require('playwright'),browser=await webkit.launch();t.after(()=>browser.close());
  const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),root=path.resolve(__dirname,'..');
  let disconnected=false;const server=http.createServer(async(req,res)=>{
    if(disconnected){res.destroy();return;}
    try{const pathname=new URL(req.url,'http://localhost').pathname;
      const f=path.resolve(root,pathname==='/'?'index.html':pathname.slice(1));if(!f.startsWith(root+path.sep))throw Error('outside root');
      const mime={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
      res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await fs.readFile(f));
    }catch{res.destroy();}
  });await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));t.after(()=>server.close());
  const local='http://127.0.0.1:'+server.address().port+'/';
  const {defaultBrowserType,...device}=devices['iPad Mini'];const context=await browser.newContext(device),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));
  await page.goto(local);await page.locator('#training-cover').waitFor({state:'visible'});
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  disconnected=true;await page.goto(local+'index.html');
  await enterSimulator(page);await waitForMcduMenu(page);assert.equal(await page.locator('#display > *').count(),14);
  await page.locator('#training-home').click();await page.locator('#training-diagram-open').click();await page.locator('#training-diagram').waitFor({state:'visible'});
  await page.locator('#training-diagram-close').click();assert.equal(await page.locator('#training-simulator').isVisible(),false);
  await page.locator('[data-module="pneumatic-power"]').click();
  const frame=page.frameLocator('#systems-frames iframe[data-module="pneumatic-power"]');
  await frame.locator('#tab-panel').click();
  assert.equal(await frame.locator('[data-reading="ductL"]').textContent(),'0 psi');
});
