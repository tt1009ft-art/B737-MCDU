const { authenticate, enterMenu } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, devices, webkit } = require('playwright');
const store = require('../modules/hydraulic-power/session.js');
const { init, dispatch, advance } = require('../modules/hydraulic-power/model.js');

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const moduleUrl = new URL('modules/hydraulic-power/index.html', url).href;
const frameSelector = '#hydraulic-frame-slot iframe';
async function open(t, { browserType = chromium, device = 'iPad Mini', offline = false } = {}) {
  const browser = await browserType.launch(browserType === chromium ?
    { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  t.after(() => browser.close());
  const { defaultBrowserType, ...options } = devices[device];
  const context = await browser.newContext({ ...options, serviceWorkers: offline ? 'allow' : 'block' });
  const page = await context.newPage();
  return { context, page };
}
async function card(page) {
  await page.locator('[data-module="hydraulic-power"]').click();
  await page.locator('#training-hydraulic[data-boot-state="ready"]').waitFor({ state: 'visible' });
  return page.frameLocator(frameSelector);
}
async function launchMcdu(page) {
  await page.locator('#launch-mcdu').click();
  await page.waitForFunction(() => window.B737TrainingLauncher?.ready === true &&
    document.querySelector('#display').textContent.includes('MENU'));
}
async function tab(frame, id) { await frame.locator('#tab-' + id).click(); }
async function inputs(frame, names) {
  const first = frame.locator('[name="' + Object.keys(names)[0] + '"]');
  const form = first.locator('xpath=ancestor::form');
  const details = form.locator('xpath=parent::details');
  if (await details.count() && await details.getAttribute('open') === null) await details.locator('summary').click();
  for (const [name, value] of Object.entries(names)) {
    const field = form.locator('[name="' + name + '"]');
    if (await field.evaluate(el => el.tagName === 'SELECT')) await field.selectOption(String(value));
    else await field.fill(String(value));
  }
  await form.getByRole('button', { name: '適用' }).click();
}
async function walkE3(page) {
  await tab(page, 'exercise');
  await page.locator('[data-exercise="E3"]').click();
  for (const values of [{ wheel: 61 }, { wheel: 59 }, { air: true }, { air: false, teUp: true }]) {
    await tab(page, 'training');
    await inputs(page, values);
    if ('teUp' in values) {
      await inputs(page, { ffmPsi: 3700 });
      await page.locator('#speed').selectOption('5');
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('b737.training.ata29.v1')).exercise.state.memory.ffmTrip);
    }
    await tab(page, 'exercise');
    await page.locator('#assess').click();
  }
  assert.equal(await page.locator('#exercise-task').textContent(), '演習完了');
}

test('ATA29 C01 C03 C07 C08 C11 D07 isolated training entry, schematic, reload and MCDU session retention', { timeout: 50000 }, async t => {
  const { page } = await open(t);
  const mcduRequests = [];
  page.on('request', req => { if (new URL(req.url()).pathname.endsWith('/app.js') && !req.url().includes('/modules/')) mcduRequests.push(req.url()); });
  await page.goto(url);
  await enterMenu(page);
  assert.equal(await page.locator('.module-count strong').textContent(), '11');
  assert.equal(await page.locator('.training-module[aria-disabled="true"]').count(), 0);
  const frame = await card(page);
  assert.deepEqual(mcduRequests, []);
  assert.equal(await page.locator('#training-simulator-entry').count(), 0);
  await frame.locator('[data-switch="sys"]').click();
  assert.equal(await frame.locator('#psi-a').textContent(), '3000');
  await tab(frame, 'exercise');
  await frame.locator('[data-exercise="E1"]').click();
  await tab(frame, 'training');
  await inputs(frame, { eng1Loss: true });
  await tab(frame, 'flow');
  const mapWidth = await frame.locator('#diagram svg').evaluate(el => el.getBoundingClientRect().width);
  await frame.locator('#zoom').click();
  assert.ok(await frame.locator('#diagram svg').evaluate(el => el.getBoundingClientRect().width) > mapWidth);
  await frame.locator('#zoom').click();
  await frame.locator('#observe').selectOption('edp-a');
  assert.match(await frame.locator('#observation').textContent(), /吐出0 psi/);
  await frame.locator('[aria-label="A Manifold"]').press('Enter');
  assert.match(await frame.locator('#observation').textContent(), /3,000 psi/);
  await frame.locator('#observe').selectOption('left-tr');
  assert.match(await frame.locator('#observation').textContent(), /一次 \/ Standby0 psi/);
  await tab(frame, 'exercise');
  await frame.locator('#assess').click();
  assert.equal(await frame.locator('#exercise-task').textContent(), '演習完了');
  await frame.locator('[data-exercise="E2"]').click();
  await tab(frame, 'deck');
  await frame.locator('[data-switch="guardAlt"]').click();
  await frame.locator('[data-switch="alt"][data-value="true"]').click();
  await frame.locator('#down').press('Space');
  assert.equal(await frame.locator('#down').getAttribute('aria-pressed'), 'false');
  const state = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), store.key);
  assert.equal((await state()).exercise.state.memory.k3, true);
  await frame.locator('#pause').click();
  const frozen = (await state()).exercise.state.simTimeMs;
  await frame.locator('#training-return').click();
  await page.waitForFunction(() => document.activeElement.dataset.module === 'hydraulic-power');
  assert.equal(await page.evaluate(() => localStorage.getItem('mcdu-v3')), null);
  await launchMcdu(page);
  assert.deepEqual(await page.evaluate(() => ['#display > *', '#l button', '#r button'].map(x => document.querySelectorAll(x).length)), [14, 6, 6]);
  await page.locator('#unit').getByRole('button', { name: 'A', exact: true }).tap();
  await page.waitForFunction(() => document.querySelector('.cdu-scratchpad').textContent.includes('A'));
  const scratch = await page.locator('.cdu-scratchpad').textContent();
  await page.locator('#training-home').click();
  await card(page);
  assert.equal((await state()).exercise.state.simTimeMs, frozen);
  await frame.locator('#training-return').click();
  await page.locator('#launch-mcdu').click();
  await page.locator('#training-simulator').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.cdu-scratchpad').textContent(), scratch);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#reset').click();
  assert.equal((await state()).exercise.state.memory.k3, true);
  await page.reload();
  await enterMenu(page);
  await card(page);
  assert.equal((await state()).exercise.state.memory.k3, true);
  assert.equal(await frame.locator('#pause').textContent(), '再開');
  await tab(frame, 'exercise');
  await frame.locator('#end-exercise').click();
  assert.equal((await state()).active, null);
  await tab(frame, 'training');
  const mcdu = await page.evaluate(() => localStorage.getItem('mcdu-v3'));
  await frame.locator('#reset').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('mcdu-v3')), mcdu);
  assert.ok(scratch.includes('A'));
  assert.equal(await page.locator(frameSelector).count(), 1);
});

test('ATA29 C02 C06 standalone E3, URL consumption, corrupted/future/protected storage and denial', { timeout: 45000 }, async t => {
  const { page, context } = await open(t);
  await context.route('**/data/nav-data.js', route => route.abort());
  await page.goto(moduleUrl);
  await authenticate(page);
  await walkE3(page);
  await page.locator('#training-return').click();
  await authenticate(page);
  await page.locator('#training-menu').waitFor({ state: 'visible' });
  assert.equal(new URL(page.url()).searchParams.has('training'), false);
  const frame = await card(page);
  await tab(frame, 'exercise');
  assert.equal(await frame.locator('#exercise-task').textContent(), '演習完了');
  for (const record of ['broken record', '{"schemaVersion":99}']) {
    await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [store.key, record]);
    await page.goto(moduleUrl);
    await authenticate(page);
    assert.match(await page.locator('#checkpoint').textContent(), /保存データを保護中/);
    await page.locator('[data-switch="sys"]').click();
    assert.equal(await page.evaluate(key => localStorage.getItem(key), store.key), record);
  }
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key.includes('ata29')) throw new Error('simulated storage denial');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('ata29')) throw new Error('simulated storage denial');
      return set.call(this, key, value);
    };
  });
  await page.goto(moduleUrl);
  await authenticate(page);
  await page.locator('[data-switch="sys"]').click();
  assert.match(await page.locator('#checkpoint').textContent(), /保存不可/);
  assert.equal(await page.locator('#psi-a').textContent(), '3000');
});

test('ATA29 C04 slow load, duplicate actions, history and asset failure/retry', { timeout: 40000 }, async t => {
  const { page } = await open(t);
  let blocked = true;
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  t.after(() => resume());
  await page.route('**/modules/hydraulic-power/model.js', async route => {
    if (blocked) { await gate; await route.abort(); }
    else await route.continue();
  });
  await page.goto(url);
  await enterMenu(page);
  await page.locator('[data-module="hydraulic-power"]').evaluate(el => { el.click(); el.click(); });
  await page.locator('#hydraulic-launch-status').waitFor({ state: 'visible' });
  assert.equal(await page.locator(frameSelector).count(), 1);
  await page.evaluate(() => history.back());
  await page.locator('#training-menu').waitFor({ state: 'visible' });
  await page.evaluate(() => history.forward());
  await page.locator('#training-hydraulic').waitFor({ state: 'visible' });
  resume();
  await page.locator('#hydraulic-retry').waitFor({ state: 'visible' });
  blocked = false;
  await page.locator('#hydraulic-retry').click();
  await page.locator('#training-hydraulic[data-boot-state="ready"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator(frameSelector).count(), 1);
  await page.frameLocator(frameSelector).locator('#training-return').click();
  await launchMcdu(page);
  assert.equal(await page.locator('#display > *').count(), 14);
});

test('ATA29 C05 C09 P04 P06 P07 touch release, pause on Menu, SYS and responsive targets', { timeout: 40000 }, async t => {
  const { page } = await open(t, { device: 'iPhone 13 Mini' });
  const initial = store.initial();
  initial.free.state = advance(dispatch(init(), { type: 'inputs', values: { air: true, teUp: false, eng2Psi: 2300 } }), 250);
  initial.free.paused = true;
  await page.addInitScript(([key, json]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, json); }, [store.key, store.encode(initial)]);
  await page.goto(url);
  await enterMenu(page);
  const frame = await card(page);
  assert.equal(await frame.locator('#clock').textContent(), '00:00.25');
  await frame.locator('#training-return').click();
  await page.waitForTimeout(600);
  await card(page);
  assert.equal(await frame.locator('#clock').textContent(), '00:00.25');
  await frame.locator('#pause').tap();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).free.state.memory.ptuLatched, store.key);
  await frame.locator('[data-switch="sys"]').tap();
  assert.equal(await frame.locator('#psi-a').textContent(), '3000');
  await frame.locator('[data-switch="sys"]').tap();
  assert.equal(await frame.locator('#sys-data').isVisible(), false);
  await frame.locator('[data-switch="guardAlt"]').tap();
  await frame.locator('[data-switch="alt"][data-value="true"]').tap();
  await frame.locator('#down').tap();
  assert.equal(await frame.locator('#down').getAttribute('aria-pressed'), 'false');
  for (const [width, height] of [[320, 640], [375, 812], [812, 375], [820, 1180], [1180, 820]]) {
    await page.setViewportSize({ width, height });
    const fit = await frame.locator('body').evaluate(el => el.scrollWidth <= innerWidth + 1);
    assert.equal(fit, true, width + 'px must fit');
    const controls = await frame.locator('.lever, .guard, #down, [data-switch="sys"]').evaluateAll(items =>
      items.map(element => [element.getBoundingClientRect().width, element.getBoundingClientRect().height]));
    assert.ok(controls.every(([w, h]) => w >= 44 && h >= 44), width + 'px target size');
  }
});

test('ATA29 C10 Chromium cache completeness and offline module + MCDU cold start', { timeout: 70000 }, async t => {
  const { context, page } = await open(t, { offline: true });
  await page.goto(url);
  await enterMenu(page);
  await page.waitForFunction(() => document.querySelector('#training-cache-status').dataset.ready === 'true');
  await context.setOffline(true);
  await page.goto(new URL('modules/hydraulic-power/', url).href);
  await authenticate(page);
  await tab(page, 'references');
  assert.match(await page.locator('#references').textContent(), /29-25 F3-17/);
  await page.locator('#training-return').click();
  await authenticate(page);
  await card(page);
  await page.frameLocator(frameSelector).locator('#training-return').click();
  await launchMcdu(page);
  assert.equal(await page.locator('#display > *').count(), 14);
  const deleted = await page.evaluate(async () => {
    const version = document.querySelector('meta[name="training-app-version"]').content;
    const name = (await caches.keys()).find(value => value.startsWith('mcdu-pwa:') && value.endsWith(':' + version));
    const cache = await caches.open(name);
    const result = await cache.delete(new URL('modules/hydraulic-power/schematic.js', location.href));
    window.dispatchEvent(new Event('online'));
    return result;
  });
  assert.equal(deleted, true);
  await page.waitForFunction(() => document.querySelector('#training-cache-status').dataset.ready === 'false');
});

test('ATA29 C09 WebKit keyboard and touch-compatible iPad layout', { skip: !process.env.MCDU_TEST_WEBKIT, timeout: 30000 }, async t => {
  const { page } = await open(t, { browserType: webkit });
  await page.goto(moduleUrl);
  await authenticate(page);
  await page.locator('[data-switch="guardAlt"]').click();
  await page.locator('[data-switch="alt"][data-value="true"]').click();
  await page.locator('#down').press('Enter');
  const storage = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).free.state.memory.k3, store.key);
  assert.equal(storage, true);
  assert.equal(await page.locator('#down').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-switch="sys"]').click();
  assert.equal(await page.locator('#psi-b').textContent(), '3000');
});

test('ATA29 C01 C08 E4 PTU qualification, hydraulic isolation and hold in the browser', { timeout: 35000 }, async t => {
  const { page } = await open(t);
  await page.goto(url);
  await enterMenu(page);
  const frame = await card(page);
  await tab(frame, 'exercise');
  await frame.locator('[data-exercise="E4"]').click();
  await tab(frame, 'training');
  await inputs(frame, { eng2Psi: 2300 });
  await tab(frame, 'flow');
  await frame.locator('#observe').selectOption('shaft');
  await frame.locator('#observation').getByText('成立', { exact: true }).waitFor();
  assert.match(await frame.locator('#observation').textContent(), /A→Bの流体移送0 gal/);
  await tab(frame, 'exercise');
  await frame.locator('#assess').click();
  await tab(frame, 'training');
  await inputs(frame, { eng2Psi: 2500 });
  await tab(frame, 'exercise');
  await frame.locator('#assess').click();
  await tab(frame, 'training');
  await inputs(frame, { teUp: true });
  await tab(frame, 'exercise');
  await frame.locator('#assess').click();
  assert.equal(await frame.locator('#exercise-task').textContent(), '演習完了');
});

test('QSG panels map right ENG 2, P7 reset preserves the cause, and PTU observes a 490/500 ms boundary', { timeout: 50000 }, async t => {
  const { page } = await open(t);
  await page.goto(moduleUrl);
  await authenticate(page);
  const axis = await page.locator('.pump-face').evaluate(panel => {
    const origin = panel.getBoundingClientRect();
    return [...panel.querySelectorAll('.pump-lever')].map(el => {
      const switchRect = el.getBoundingClientRect();
      return Math.round((switchRect.left + switchRect.width / 2 - origin.left) / origin.width * 550);
    });
  });
  assert.deepEqual(axis, [106,196,354,442]);
  const panel=page.locator('.pump-face');
  const registration=await panel.evaluate(el=>{
    const plate=el.getBoundingClientRect();
    const box=child=>{
      const r=child.getBoundingClientRect();
      return [(r.x-plate.x)*550/plate.width,(r.y-plate.y)*323/plate.height,r.width*550/plate.width,r.height*323/plate.height].map(Math.round);
    };
    const levers=[...el.querySelectorAll('.pump-lever')].map(box);
    const detents=[...el.querySelectorAll('.pump-detent')].map(box);
    const overlaps=([x,y,w,h],[lx,ly,lw,lh])=>x<lx+lw&&lx<x+w&&y<ly+lh&&ly<y+h;
    return { lamps:Object.fromEntries([...el.querySelectorAll('.pump-lamp')].map(child=>[child.dataset.light,box(child)])),
      labelsOverlap:detents.some(label=>levers.some(lever=>overlaps(label,lever))) };
  });
  assert.deepEqual(registration.lamps,{eng1Low:[55,123,94,46],elec2Hot:[154,75,94,46],elec2Low:[154,123,94,46],
    elec1Hot:[303,75,94,46],elec1Low:[303,123,94,46],eng2Low:[402,123,94,46]});
  assert.equal(registration.labelsOverlap,false);
  await tab(page,'training');
  await inputs(page,{eng2Psi:1000});
  await tab(page,'deck');
  await page.locator('[data-switch="sys"]').click();
  assert.equal(await page.locator('#psi-b').textContent(),'3000');
  assert.deepEqual(await page.locator('.pump-lamp.lit').evaluateAll(lamps=>lamps.map(el=>el.dataset.light)),['eng2Low']);
  await page.locator('[data-light="eng2Low"]').click();
  assert.match(await page.locator('#pump-inspection').textContent(),/ENG 2.*1000 psi/);
  await page.locator('[data-ack]').first().click();
  assert.equal(await page.locator('[data-light="master"].lit').count(),0);
  assert.equal(await page.locator('[data-light="hyd"].lit').count(),0);
  assert.equal(await page.locator('[data-light="eng2Low"].lit').count(),1);
  const recall=page.locator('[data-recall]').first();
  await recall.focus();await page.keyboard.down('Space');
  assert.equal(await page.locator('[data-light="test"].lit').count(),10);
  await page.keyboard.up('Space');
  assert.equal(await page.locator('[data-light="hyd"].lit').count(),1);
  await page.locator('#pause').click();
  await tab(page,'training');
  await inputs(page,{air:true,teUp:false});
  await tab(page,'flow');
  await page.locator('#hyd-plate').selectOption('ptu');
  await page.locator('#hyd-detail').getByRole('button',{name:'R353 / R625'}).click();
  await page.locator('#flow-step-ms').fill('490');
  await page.locator('#flow-step-apply').click();
  assert.match(await page.locator('#hyd-detail-reading').textContent(),/490 ms.*Hold 未成立/);
  await page.locator('#flow-step-ms').fill('10');
  await page.locator('#flow-step-apply').click();
  assert.match(await page.locator('#hyd-detail-reading').textContent(),/500 ms.*Hold 成立/);
});
