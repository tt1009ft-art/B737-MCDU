const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices, webkit } = require('playwright');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const screen = page => page.locator('#display');
const text = (page, value) => page.waitForFunction(expected => document.querySelector('#display').innerText.includes(expected), value,
  { timeout: 6500 });
const indicator = page => page.locator('.cdu-title span').last().textContent();
const tap = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const lsk = (page, address) => tap(page, 'LSK ' + address);
const state = async page => JSON.parse(await page.locator('#state').textContent());
const classOn = (page, id) => page.locator('#' + id).evaluate(el => el.classList.contains('on'));
const scratch = page => page.locator('.cdu-scratchpad').textContent();

async function type(page, value) {
  for (const char of value) await tap(page, char === ' ' ? 'SP' : char === '-' ? '+/-' : char);
}

async function enter(page, address, value) {
  await type(page, value);
  await lsk(page, address);
}

async function clearEntry(page) {
  await tap(page, 'CLR');
  await tap(page, 'DEL');
  await tap(page, 'CLR');
}

async function start(t, { offline = false } = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, serviceWorkers: offline ? 'allow' : 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(() => {
    if (localStorage.getItem('mcdu-v3')) return;
    const utc = Date.UTC(2026, 11, 10, 12, 0);
    const values = {
      active: { origin: 'KSFO', dest: 'KJFK', arrRwy: '04L', app: 'ILS OR LOC RWY 04L', flt: 'SIM01',
        legs: [{ name: 'KDEN' }, { name: 'KORD' }] },
      clock: { wallTime: Date.now(), simulationTime: utc, rate: 1, paused: true },
      perf: { gw: '68.0', res: '3.0', ci: '60', alt: 'FL350' },
      sim: { lat: 37.62, lon: -122.38, alt: 14000, heading: 80, track: 80, speed: 210, verticalSpeed: 0, at: utc,
        irs: { lat: 37.62, lon: -122.38, at: utc, ready: utc } }
    };
    localStorage.setItem('mcdu-v3', JSON.stringify(values));
  });
  await page.goto(url); await enterSimulator(page);
  await text(page, 'MENU');
  await page.getByText('Internal Logic Monitor', { exact: true }).click();
  await lsk(page, '1L');
  await text(page, 'IDENT');
  return { page, context };
}

async function openIndex(page) {
  await tap(page, 'INIT REF');
  if ((await screen(page).innerText()).includes('APPROACH REF')) await lsk(page, '6L');
  await text(page, 'INIT/REF INDEX');
}

test('No.6 APPROACH REF, reference database layers, effectivity, Flight Complete, and offline persistence', { timeout: 95000 }, async t => {
  const { page, context } = await start(t, { offline: true });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await openIndex(page);
  await lsk(page, '5L');
  await text(page, 'APPROACH REF');
  await text(page, 'RUNWAY LENGTH');
  await text(page, '110.90');
  assert.match(await screen(page).innerText(), /FT\/\d+M/);
  assert.ok(await page.locator('.perf-candidate').count() >= 4);
  assert.equal(await page.locator('.cdu-option-selected').textContent(), 'ON');
  await lsk(page, '5L');
  assert.match(await page.locator('.cdu-option-selected').textContent(), /OFF/);
  await lsk(page, '2R');
  await text(page, 'FLAP/SPD');
  assert.equal((await state(page)).approachReference.selected.flapSetting, 30);
  await enter(page, '1L', '65');
  await enter(page, '4R', '30/135');
  await enter(page, '5R', '0');
  assert.equal((await state(page)).approachReference.correctedSpeedKt, 135);
  await enter(page, '5R', '20');
  assert.equal((await state(page)).approachReference.correctedSpeedKt, 155);
  await enter(page, '5R', '21');
  assert.equal(await scratch(page), 'INVALID ENTRY');
  await clearEntry(page);
  assert.equal((await state(page)).approachReference.currentCalculatedGrossWeightKg, 68000);
  await lsk(page, '6L');
  await lsk(page, '1R');
  await text(page, 'REF NAV DATA');
  assert.doesNotMatch(await screen(page).innerText(), /SUMMARY/);
  await enter(page, '2L', 'SFO');
  await text(page, 'AIRPORT REFERENCE');
  await text(page, 'ELEVATION');
  await lsk(page, '6L');
  await enter(page, '1L', 'RW04L/JFK');
  await text(page, 'RUNWAY REFERENCE');
  await text(page, 'THRESHOLD LAT');
  await lsk(page, '6L');
  await enter(page, '1L', 'ZZTEMP');
  await text(page, 'WAYPOINT REFERENCE');
  await text(page, '□□□□□□□□');
  await enter(page, '2L', 'N3800.0W12000.0');
  await lsk(page, '6R');
  assert.equal((await state(page)).navLayers.temporary[0].name, 'ZZTEMP');
  await lsk(page, '6L');
  await lsk(page, '6L');
  await enter(page, '1R', 'SUPP');
  await text(page, 'SUPP NAV DATA');
  await enter(page, '3R', '20261210');
  await tap(page, 'NEXT PAGE');
  await text(page, 'SUPP SUMMARY');
  await lsk(page, '6R');
  await enter(page, '1L', 'ZZSUPP');
  await enter(page, '2L', 'N3800.0W12100.0');
  await lsk(page, '6R');
  assert.equal((await state(page)).navLayers.supplemental[0].name, 'ZZSUPP');
  await openIndex(page);
  await lsk(page, '1L');
  await text(page, '2026-12-10');
  await page.getByText('Performance Training Controls', { exact: true }).click();
  await page.locator('#perf-flight-complete').click();
  assert.deepEqual((await state(page)).navLayers.temporary, []);
  assert.equal((await state(page)).navLayers.supplemental.length, 1);
  assert.equal((await state(page)).lastFlight.flightNumber, 'SIM01');
  await openIndex(page);
  await lsk(page, '5L');
  assert.doesNotMatch(await screen(page).innerText(), /FT\/\d+M/);
  await context.setOffline(true);
  await page.reload(); await enterSimulator(page);
  await text(page, 'MENU');
  await lsk(page, '1L');
  await text(page, '2026-12-10');
  await openIndex(page);
  await enter(page, '1R', 'SUPP');
  await lsk(page, '6R');
  await text(page, 'CONFIRM DELETE>');
  await lsk(page, '6R');
  await text(page, '□□□□□□□□');
});

test('No.6 HOLD definitions and PPOS freeze sequencing and require EXEC before leaving', { timeout: 55000 }, async t => {
  const { page } = await start(t);
  await tap(page, 'LEGS');
  await tap(page, 'HOLD');
  await text(page, 'RTE LEGS HOLD AT');
  await enter(page, '6L', 'HOLD AT KDEN');
  await text(page, 'MOD RTE HOLD');
  assert.equal(await classOn(page, 'execbar'), true);
  assert.equal((await state(page)).pending.hold.legTimeMin, 1);
  await enter(page, '2L', 'NW/270');
  await enter(page, '3L', '090/L');
  await enter(page, '5L', '4.5');
  assert.equal((await state(page)).pending.hold.courseSource, 'MANUAL');
  await lsk(page, '6L');
  assert.equal((await state(page)).pending.hold, undefined);
  await lsk(page, '6L');
  await lsk(page, '6R');
  assert.equal((await state(page)).pending.hold.fix.name, 'PPOS');
  assert.equal((await state(page)).holding.entries.length, 0);
  await tap(page, 'EXEC');
  assert.equal((await state(page)).holding.entries.length, 1);
  await page.locator('#ground').selectOption('air');
  await page.getByText('VNAV Training Controls', { exact: true }).click();
  await page.locator('#mcp-lnav').click();
  await page.locator('#sim-pause').click();
  await text(page, 'ACT RTE HOLD');
  assert.equal(await page.locator('#world-map').getAttribute('data-holding'), 'active');
  await text(page, 'EXIT HOLD>');
  await lsk(page, '6R');
  await text(page, 'EXIT ARMED>');
  assert.equal(await classOn(page, 'execbar'), true);
  assert.equal((await state(page)).holding.flying.status, 'ACTIVE');
  await lsk(page, '6L');
  await text(page, 'EXIT HOLD>');
  assert.equal(await classOn(page, 'execbar'), false);
  await lsk(page, '6R');
  await tap(page, 'EXEC');
  const actual = await state(page);
  assert.match(actual.holding.flying.status, /EXIT_COMMITTED|EXIT_AT_FIX/);
  assert.equal(actual.sim.sequence, 0);
});

test('No.6 FIX pages remain independent and transfer an abeam point to the MOD route before EXEC', { timeout: 55000 }, async t => {
  const { page } = await start(t);
  await tap(page, 'FIX');
  assert.equal(await indicator(page), '1/2');
  await enter(page, '1L', 'KDEN');
  await text(page, 'RADIAL / DIST');
  await enter(page, '2L', '/10');
  await text(page, 'ETA/DTG/ALT');
  await lsk(page, '5L');
  await lsk(page, '5L');
  assert.match(await scratch(page), /^XF\d{4}$/);
  const generated = await scratch(page);
  await tap(page, 'LEGS');
  await lsk(page, '1L');
  assert.equal((await state(page)).draft.legs[0].generatedFix.name, generated);
  assert.equal((await state(page)).active.legs[0].name, 'KDEN');
  await tap(page, 'EXEC');
  await tap(page, 'FIX');
  await tap(page, 'NEXT PAGE');
  assert.equal(await indicator(page), '2/2');
  await enter(page, '1L', 'RW04L/JFK');
  await text(page, 'RW04L/JFK');
  assert.equal(await page.locator('#world-map').getAttribute('data-fixes'), '2');
  await tap(page, 'NEXT PAGE');
  assert.equal(await indicator(page), '2/2');
  await tap(page, 'PREV PAGE');
  await text(page, 'KDEN');
  await tap(page, 'DEL');
  await lsk(page, '1L');
  assert.equal(await page.locator('#world-map').getAttribute('data-fixes'), '1');
  assert.equal((await state(page)).fixInfo[0].fix, null);
  assert.equal((await state(page)).fixInfo[1].fix.name, 'RW04L/JFK');
  assert.equal((await state(page)).active.legs[0].generatedFix.name, generated);
});

test('No.6 international ACARS uses local review and EXEC, with CDU-scoped entry errors and shared program-pin alert', { timeout: 80000 }, async t => {
  const { page } = await start(t);
  await page.getByText('FMC Communication Training', { exact: true }).click();
  assert.equal(await page.locator('#comm-open').isVisible(), false);
  await page.getByText('VNAV Training Controls', { exact: true }).click();
  await page.locator('#cdu-style').selectOption('INTERNATIONAL');
  await page.locator('#comm-open').click();
  await lsk(page, '1L');
  assert.equal((await state(page)).perfAcars.flightPlan.status, 'REQUESTED');
  assert.equal(await classOn(page, 'msg'), false);
  await page.locator('#comm-payload').fill(JSON.stringify({ origin: 'KSFO', dest: 'KLAX', flt: 'SIM02', legs: ['KDEN'] }));
  await page.locator('#comm-receive').click();
  assert.equal((await state(page)).perfAcars.flightPlan.status, 'REVIEW_PENDING');
  await tap(page, 'RTE');
  await text(page, 'LOAD>');
  await lsk(page, '6R');
  assert.equal((await state(page)).draft.dest, 'KLAX');
  assert.equal((await state(page)).active.dest, 'KJFK');
  await lsk(page, '6L');
  assert.equal((await state(page)).draft, null);
  await lsk(page, '6R');
  await text(page, 'ACTIVATE>');
  await tap(page, 'EXEC');
  assert.equal((await state(page)).active.dest, 'KJFK');
  await lsk(page, '6R');
  await tap(page, 'EXEC');
  assert.equal((await state(page)).perfAcars.flightPlan.status, 'ACCEPTED');
  assert.equal((await state(page)).active.dest, 'KLAX');
  await page.locator('#comm-open').click();
  await lsk(page, '2L');
  await page.locator('#comm-kind').selectOption('winds');
  await page.locator('#comm-fail').click();
  assert.equal((await state(page)).perfAcars.winds.status, 'FAILED');
  await lsk(page, '2L');
  const forecastUtc = (await state(page)).fmcClock.utc;
  await page.locator('#comm-payload').fill(JSON.stringify([{ waypoint: 'KDEN', altitudeFt: 36000,
    directionDeg: 225, speedKt: 45, forecastUtc, validFromUtc: forecastUtc - 3600000, validUntilUtc: forecastUtc + 3600000 }]));
  await page.locator('#comm-receive').click();
  await lsk(page, '3R');
  assert.equal((await state(page)).perfAcars.winds.status, 'REVIEW_PENDING');
  await tap(page, 'EXEC');
  assert.equal((await state(page)).perfAcars.winds.status, 'ACCEPTED');
  assert.equal((await state(page)).verticalPlan.enrouteWind.entries[0].speedKt, 45);
  await tap(page, 'RTE');
  await enter(page, '3R', '123456789');
  assert.equal(await scratch(page), 'INVALID ENTRY');
  assert.equal(await classOn(page, 'msg'), true);

  await page.locator('#cdu-source').selectOption('cdu2');
  assert.equal(await scratch(page), '');
  assert.equal(await classOn(page, 'msg'), false);
  await lsk(page, '1L');
  await page.getByText('Independent Fault Injection', { exact: true }).click();
  await page.locator('#fault-airframePin').check();
  assert.equal(await scratch(page), 'PROGRAM PIN ERROR');
  await tap(page, 'CLR');
  await tap(page, 'PROG');
  assert.equal(await scratch(page), 'PROGRAM PIN ERROR');
  assert.match(await page.locator('#warning').textContent(), /FMC WARNING/);
  await page.locator('#cdu-source').selectOption('cdu');
  assert.equal(await scratch(page), 'INVALID ENTRY');
  await tap(page, 'CLR');
  assert.equal(await scratch(page), 'PROGRAM PIN ERROR');
  await page.locator('#fault-airframePin').uncheck();
  assert.doesNotMatch(await scratch(page), /PROGRAM PIN ERROR/);
  assert.equal(await page.locator('#warning').textContent(), '');
});

test('No.6 WebKit iPad-sized PWA caches both FIX pages and restores reference data offline',
  { skip: !process.env.MCDU_TEST_WEBKIT && 'MCDU_TEST_WEBKIT is unset', timeout: 60000 }, async t => {
    const root = path.resolve(__dirname, '..');
    let denyNetwork = false;
    const server = http.createServer(async (request, response) => {
      if (denyNetwork) { response.destroy(); return; }
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.slice(1));
      const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif' };
      try {
        if (!file.startsWith(root + path.sep)) throw new Error('Outside app root');
        response.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-store' });
        response.end(await fs.readFile(file));
      } catch {
        response.destroy();
      }
    });
    await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
    t.after(() => server.close());
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await webkit.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ ...ipad, serviceWorkers: 'allow' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(() => assert.deepEqual(errors, []));
    await page.goto(origin); await enterSimulator(page);
    await text(page, 'MENU');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await lsk(page, '1L');
    await tap(page, 'FIX');
    await enter(page, '1L', 'HND');
    await tap(page, 'NEXT PAGE');
    await enter(page, '1L', 'KJFK');
    denyNetwork = true;
    await page.goto(origin + '/index.html'); await enterSimulator(page);
    await text(page, 'MENU');
    await lsk(page, '1L');
    await tap(page, 'FIX');
    await text(page, 'HND');
    await tap(page, 'NEXT PAGE');
    await text(page, 'KJFK');
    await page.locator('#show-nd').click();
    await page.waitForFunction(() => document.querySelector('#nd-svg').dataset.receivedRange === '40');
    // Cold IR is unaligned; the cached ND is still functional and reports TRK NCD.
    assert.equal(await page.locator('#nd-svg [data-layer="compass"]').count(), 0);
    assert.equal(await page.locator('#nd-svg [data-alert="TRK"]').count(), 1);
    assert.equal(await page.locator('.nd-bezel').evaluate(element => getComputedStyle(element).aspectRatio), '1 / 1');
    assert.ok(await page.evaluate(() => Object.keys(window.MCDU_RADIO_DETAILS.ils).length > 1000));
    await page.locator('#nav-outer').press('ArrowRight');
    await page.locator('#nav-tfr').tap();
    assert.equal(await page.locator('#nav-active').textContent(), '111.30');
  });
