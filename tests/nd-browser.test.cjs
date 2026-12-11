const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices, webkit } = require('playwright');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const instrument = page => page.locator('#nd-svg');
const layer = (page, name) => instrument(page).locator('[data-layer="' + name + '"]');
const light = (page, id) => page.locator('#' + id).evaluate(el => el.classList.contains('on'));
const scratch = page => page.locator('.cdu-scratchpad').textContent();
const persisted = page => page.evaluate(() => JSON.parse(localStorage.getItem('mcdu-v3')));
const tap = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const lsk = (page, address) => tap(page, 'LSK ' + address);
const display = page => page.locator('#display').innerText();
const text = (page, expected) => page.waitForFunction(value => document.querySelector('#display').textContent.includes(value),
  expected, { timeout: 8000 });
const ndAttribute = (page, attr, expected) => page.waitForFunction(([name, value]) =>
  document.querySelector('#nd-svg').dataset[name] === value, [attr, String(expected)], { timeout: 10000 });
const activeScreen = (page, name) => page.waitForFunction(expected => {
  const screen = document.querySelector('#sim-' + expected);
  const motion = new DOMMatrix(getComputedStyle(screen).transform);
  return document.querySelector('#sim-screens').dataset.screen === expected && Math.abs(motion.e) < 0.01;
}, name, { timeout: 6000 });
const switchScreen = (page, name) => page.locator('#show-' + name).click();
const alert = (page, name) => instrument(page).locator('[data-alert="' + name + '"]');

async function type(page, value) {
  for (const char of value) await tap(page, char === ' ' ? 'SP' : char);
}

async function enter(page, address, value) {
  await type(page, value);
  await lsk(page, address);
}

async function otherScreen(page, name) {
  await switchScreen(page, name);
  await activeScreen(page, name);
}

async function range(page, value) {
  const ranges = [5, 10, 20, 40, 80, 160, 320, 640];
  const knob = page.locator('#efis-rangeNm');
  const index = ranges.indexOf(value);
  await knob.press('Home');
  for (let i = 0; i < index; i++) await knob.press('ArrowRight');
  await ndAttribute(page, 'range', value);
  await ndAttribute(page, 'receivedRange', value);
}

async function start(t, { inactive = false, paused = true, offline = false, engine = chromium, device = ipad, legacyBrightness = null } = {}) {
  const browser = await engine.launch(engine === chromium
    ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  t.after(() => browser.close());
  const context = await browser.newContext({ ...device, serviceWorkers: offline ? 'allow' : 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(({ inactive, paused, legacyBrightness }) => {
    if (localStorage.getItem('mcdu-v3')) return;
    const now = Date.UTC(2026, 11, 10, 8);
    const route = { origin: 'KSFO', dest: 'KSJC', arrRwy: '30L', legs: [
      { name: 'KSQL', constraint: '210/5000A' }, { name: 'KHWD' }, { name: 'KOAK' }
    ] };
    localStorage.setItem('mcdu-v3', JSON.stringify({
      efis: legacyBrightness !== null ? { brightness: legacyBrightness } : {},
      [inactive ? 'initial' : 'active']: route, sim: {
        lat: 37.6196, lon: -122.382, alt: 5000, heading: 105, speed: 230, track: 90, at: now,
        irs: { lat: 37.6196, lon: -122.382, at: now, ready: now }
      }, clock: { wallTime: Date.now(), simulationTime: now, rate: 1, paused },
      aircraftInputs: { fuelKg: 5000, fuelFlowKgPerHour: 600, fuelValid: true },
      perf: { gw: '68.0', ci: '55', alt: '5000' },
      settings: { rnp: 0.05 }, verticalAircraft: { wind: { direction: 190, speed: 20 } },
      navReview: { alternates: [null, null, null, null, null], manualRadio: { L: '', R: '' },
        trainingWeather: {}, air: { tasKt: 216 } },
      mcp: { altitudeFt: 5000, operative: true, selectedHeadingTrue: 85 }
    }));
  }, { inactive, paused, legacyBrightness });
  await page.goto(url); await enterSimulator(page);
  await activeScreen(page, 'mcdu');
  await text(page, 'MENU');
  await lsk(page, '1L');
  return { page, context };
}

async function swipe(page, cdp, selector, dx, dy = 0, startOffsetY = 0) {
  const surface = page.locator(selector);
  await surface.scrollIntoViewIfNeeded();
  const bounds = await surface.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + Math.min(bounds.height / 2, 130) + startOffsetY * bounds.height;
  const event = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await event('touchStart', [{ x, y }]);
  for (let step = 1; step <= 4; step++) {
    await event('touchMove', [{ x: x + dx * step / 4, y: y + dy * step / 4 }]);
  }
  await event('touchEnd', []);
}

test('ND-001 touch screens preserve CDU, scratchpad, EXEC and one advancing clock while isolating controls', { timeout: 70000 }, async t => {
  const { page, context } = await start(t, { paused: false });
  const origin = await page.evaluate(() => performance.timeOrigin);
  const cdp = await context.newCDPSession(page);
  await tap(page, 'LEGS');
  await enter(page, '2L', 'KPAO');
  await text(page, 'MOD LEGS');
  assert.equal(await light(page, 'execbar'), true);
  const beforeFuel = (await persisted(page)).aircraftInputs.fuelKg;
  await swipe(page, cdp, '#display', -130, 12);
  await activeScreen(page, 'nd');
  await ndAttribute(page, 'mode', 'MAP');
  const clock = await instrument(page).getAttribute('data-utc');
  await page.waitForFunction(previous => Number(document.querySelector('#nd-svg').dataset.utc) > Number(previous), clock);
  assert.ok((await persisted(page)).aircraftInputs.fuelKg < beforeFuel);
  assert.equal(await layer(page, 'active-route').locator('path').first().getAttribute('stroke'), '#fd75fc');
  assert.equal(await layer(page, 'modified-route').locator('path').first().getAttribute('stroke'), '#e8eff1');

  const rangeBefore = await instrument(page).getAttribute('data-range');
  await swipe(page, cdp, '#efis-rangeNm', 76, 0, -0.42);
  await activeScreen(page, 'nd');
  await page.waitForFunction(previous => document.querySelector('#nd-svg').dataset.range !== previous, rangeBefore,
    { timeout: 6000 });
  await swipe(page, cdp, '#nd-svg', 122, 7);
  await activeScreen(page, 'mcdu');
  await text(page, 'MOD LEGS');
  await tap(page, 'K');
  await tap(page, 'L');
  assert.equal(await scratch(page), 'KL');
  await swipe(page, cdp, '#display', -125, 6);
  await activeScreen(page, 'nd');
  await page.setViewportSize({ width: 1024, height: 768 });
  await otherScreen(page, 'mcdu');
  assert.equal(await scratch(page), 'KL');
  assert.equal(await light(page, 'execbar'), true);
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await swipe(page, cdp, '#n button:nth-child(2)', -72);
  await activeScreen(page, 'mcdu');
  await swipe(page, cdp, '#display', 20, -110);
  await activeScreen(page, 'mcdu');
});

test('ND-001 synchronizes inactive, MOD, EXEC, ERASE, STEP, profile, radio options and both range limits', { timeout: 95000 }, async t => {
  const { page } = await start(t, { inactive: true });
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'receivedRange', 40);
  const cyan = layer(page, 'inactive-route').locator('path').first();
  assert.equal(await cyan.getAttribute('stroke'), '#73e7f8');
  assert.equal(await cyan.getAttribute('stroke-dasharray'), '8 6');
  assert.equal(await instrument(page).locator('[data-wind-arrow]').count(), 1);

  await otherScreen(page, 'mcdu');
  await tap(page, 'RTE');
  await lsk(page, '6R');
  await otherScreen(page, 'nd');
  assert.equal(await layer(page, 'modified-route').locator('path').first().getAttribute('stroke'), '#e8eff1');
  assert.equal(await layer(page, 'active-route').locator('path').count(), 0);
  await otherScreen(page, 'mcdu');
  await tap(page, 'EXEC');
  await tap(page, 'LEGS');
  await enter(page, '2L', 'KPAO');
  await otherScreen(page, 'nd');
  assert.equal(await layer(page, 'modified-route').locator('path').count(), 1);
  assert.equal(await layer(page, 'active-route').locator('path').count(), 1);
  await otherScreen(page, 'mcdu');
  await lsk(page, '6L');
  await otherScreen(page, 'nd');
  assert.equal(await layer(page, 'modified-route').locator('path').count(), 0);

  await page.locator('#efis-ctr').click();
  await ndAttribute(page, 'format', 'CENTERED');
  await range(page, 5);
  assert.equal(await instrument(page).locator('[data-half-range]').getAttribute('data-half-range'), '2.5');
  assert.equal(await layer(page, 'trend').getAttribute('data-segments'), '1');
  await range(page, 640);
  assert.equal(await layer(page, 'trend').getAttribute('data-segments'), '3');
  await range(page, 20);
  assert.equal(await layer(page, 'trend').getAttribute('data-segments'), '2');
  assert.ok(await layer(page, 'profile').locator('text').count() > 0);
  await page.locator('#efis-WPT').click();
  await page.locator('#efis-STA').click();
  await page.locator('#efis-ARPT').click();
  await page.locator('#efis-DATA').click();
  await page.waitForFunction(() => document.querySelector('#nd-svg [data-kind="ARPT"]'));
  assert.ok(await instrument(page).locator('[data-kind="ARPT"]').count() <= 22);
  assert.equal(await instrument(page).locator('[data-kind="active-waypoint"] path').getAttribute('stroke'), '#fd75fc');
  assert.equal(await instrument(page).locator('[data-kind="active"] path').first().getAttribute('stroke'), '#e8eff1');
  await page.locator('#efis-WXR').click();
  await page.waitForFunction(() => document.querySelector('#nd-svg').textContent.includes('WXR NO DATA'));
  await page.locator('#efis-bearing-R').press('End');
  await page.waitForFunction(() => document.querySelector('#nd-svg').textContent.includes('ADF 2'));

  await page.locator('#efis-mode').press('End');
  await ndAttribute(page, 'mode', 'PLAN');
  assert.equal(await instrument(page).locator('[data-wind-arrow]').count(), 0);
  assert.match(await instrument(page).textContent(), /NORTH UP TRU/);
  const before = await persisted(page);
  await otherScreen(page, 'mcdu');
  await tap(page, 'LEGS');
  await text(page, 'MAP CTR STEP>');
  await lsk(page, '6R');
  await text(page, 'CTR');
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'review', '1/ACT/1');
  assert.match(await instrument(page).textContent(), /CTR KHWD/);
  const after = await persisted(page);
  assert.equal(after.sim.sequence, before.sim.sequence);
  assert.deepEqual(after.active, before.active);
  assert.deepEqual(after.requests, before.requests);
  await otherScreen(page, 'mcdu');
  await page.getByText('Navigation Training Controls', { exact: true }).click();
  await page.locator('#nav-sequence').click();
  await otherScreen(page, 'nd');
  assert.equal(await instrument(page).locator('[data-active-ident]').getAttribute('data-active-ident'), 'KHWD');
  await ndAttribute(page, 'review', '1/ACT/1');
});

test('ND-001 uses shared FMC data and isolates MAP, VTK, range and RNP faults, including offline EFIS', { timeout: 95000 }, async t => {
  const { page, context } = await start(t, { offline: true });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'mapStatus', 'VALID');
  await ndAttribute(page, 'receivedRange', 40);
  await alert(page, 'UNABLE REQD NAV PERF - RNP').waitFor();
  assert.equal(await layer(page, 'map').count(), 1);
  await ndAttribute(page, 'verticalStatus', 'INHIBITED');
  assert.equal(await alert(page, 'VTK').count(), 0);
  assert.equal(await layer(page, 'vertical-deviation').count(), 0);
  const prior = await instrument(page).getAttribute('data-position');

  await otherScreen(page, 'mcdu');
  await page.getByText('Independent Fault Injection', { exact: true }).click();
  await page.locator('#fault-ndVertical').check();
  await otherScreen(page, 'nd');
  await alert(page, 'VTK').waitFor();
  assert.equal(await layer(page, 'vertical-deviation').count(), 0);
  assert.equal(await layer(page, 'map').count(), 1);
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-ndVertical').uncheck();
  await page.locator('#fault-ndMap').check();
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'mapStatus', 'INVALID');
  assert.equal(await layer(page, 'map').count(), 0);
  assert.equal(await layer(page, 'compass').count(), 1);
  await alert(page, 'MAP').waitFor();
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-ndMap').uncheck();
  await page.locator('#fault-ndMapNcd').check();
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'mapStatus', 'NCD');
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-ndMapNcd').uncheck();
  await page.locator('#fault-ndRange').check();
  await otherScreen(page, 'nd');
  await page.locator('#efis-rangeNm').press('ArrowRight');
  await ndAttribute(page, 'range', 80);
  await alert(page, 'MAP RANGE DISAGREE').waitFor();
  assert.equal(await layer(page, 'map').count(), 0);
  assert.equal(await instrument(page).getAttribute('data-received-range'), '40');
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-ndRange').uncheck();
  await page.locator('#source').selectOption('BOTH ON R');
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'source', 'fmc2');
  await ndAttribute(page, 'receivedRange', 80);
  const newPosition = await instrument(page).getAttribute('data-position');
  assert.notEqual(newPosition, prior);
  assert.equal(await layer(page, 'map').count(), 1);
  assert.equal(await alert(page, 'MAP RANGE DISAGREE').count(), 0);

  await context.setOffline(true);
  await page.reload(); await enterSimulator(page);
  await activeScreen(page, 'mcdu');
  await text(page, 'MENU');
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'receivedRange', 80);
  assert.equal(await layer(page, 'active-route').locator('path').count(), 1);
  assert.ok(await page.locator('.nd-bezel').evaluate(el => getComputedStyle(el).aspectRatio === '1 / 1'));
});

test('ND-001 WebKit switches EFIS and fits iPad narrow Split View',
  { skip: !process.env.MCDU_TEST_WEBKIT && 'MCDU_TEST_WEBKIT is unset', timeout: 55000 }, async t => {
    const { page } = await start(t, { engine: webkit });
    await otherScreen(page, 'nd');
    await ndAttribute(page, 'receivedRange', 40);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.locator('#efis-ctr').tap();
    await ndAttribute(page, 'format', 'CENTERED');
    await page.locator('#efis-mode').press('End');
    await ndAttribute(page, 'mode', 'PLAN');
    assert.equal(await page.locator('#efis-ctr').isDisabled(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const box = await page.locator('.nd-bezel').boundingBox();
    assert.ok(Math.abs(box.width - box.height) <= 1);
    await otherScreen(page, 'mcdu');
    await text(page, 'IDENT');
  });

test('ND-001 mirrors FIX, HOLD, lateral offset and corrected FMC positions', { timeout: 105000 }, async t => {
  const { page } = await start(t);
  await tap(page, 'FIX');
  await enter(page, '1L', 'KSQL');
  await enter(page, '2L', '/5');
  await lsk(page, '5L');
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'receivedRange', 40);
  await page.locator('#efis-ctr').click();
  await ndAttribute(page, 'format', 'CENTERED');
  await layer(page, 'fix').locator('text', { hasText: 'KSQL' }).waitFor();
  assert.ok(await layer(page, 'fix').locator('path[stroke-dasharray]').count() >= 1);

  await otherScreen(page, 'mcdu');
  await tap(page, 'LEGS');
  await tap(page, 'HOLD');
  await lsk(page, '6R');
  await text(page, 'MOD RTE HOLD');
  await otherScreen(page, 'nd');
  await layer(page, 'hold-preview').locator('path').first().waitFor();
  await otherScreen(page, 'mcdu');
  await tap(page, 'EXEC');
  await page.locator('#ground').selectOption('air');
  await page.getByText('VNAV Training Controls', { exact: true }).click();
  await page.locator('#mcp-lnav').click();
  await page.locator('#sim-pause').click();
  await text(page, 'ACT RTE HOLD');
  await otherScreen(page, 'nd');
  await layer(page, 'hold-active').locator('path').waitFor();
  await otherScreen(page, 'mcdu');
  await lsk(page, '6R');
  await text(page, 'EXIT ARMED>');
  await otherScreen(page, 'nd');
  assert.equal(await layer(page, 'hold-active').getAttribute('data-status'), 'EXIT_ARMED_PENDING_EXEC');
  assert.equal(await layer(page, 'hold-active').locator('path').count(), 1);

  await otherScreen(page, 'mcdu');
  await lsk(page, '6L');
  await tap(page, 'RTE');
  await lsk(page, '4R');
  await enter(page, '2L', 'L1');
  await enter(page, '3L', 'KSFO');
  await enter(page, '4L', 'KOAK');
  await otherScreen(page, 'nd');
  await layer(page, 'offset-pending').locator('path').waitFor();
  assert.equal(await layer(page, 'offset-active').locator('path').count(), 0);
  assert.match(await layer(page, 'offset-pending-endpoints').textContent(), /OFST START KSFO/);
  await otherScreen(page, 'mcdu');
  await tap(page, 'EXEC');
  assert.equal(await light(page, 'ofst'), true);
  await otherScreen(page, 'nd');
  await layer(page, 'offset-active').locator('path').waitFor();
  assert.equal(await layer(page, 'offset-pending').locator('path').count(), 0);
  assert.equal(await layer(page, 'active-route').locator('path').count(), 1);

  await otherScreen(page, 'mcdu');
  await page.locator('#sim-pause').click();
  await tap(page, 'INIT REF');
  await text(page, 'APPROACH REF');
  await lsk(page, '6L');
  await lsk(page, '1R');
  await lsk(page, '4R');
  await lsk(page, '6R');
  await text(page, 'POS SHIFT');
  await otherScreen(page, 'nd');
  const before = await instrument(page).getAttribute('data-position');
  await otherScreen(page, 'mcdu');
  await enter(page, '2L', 'N3738.0W12222.0');
  await tap(page, 'EXEC');
  await text(page, 'APPLIED');
  await otherScreen(page, 'nd');
  const shifted = await instrument(page).getAttribute('data-position');
  assert.notEqual(shifted, before);
  await otherScreen(page, 'mcdu');
  await page.locator('#sim-gps').uncheck();
  await otherScreen(page, 'nd');
  assert.notEqual(await instrument(page).getAttribute('data-position'), shifted);
  assert.equal(await instrument(page).locator('[data-layer="map"]').count(), 1);
});

test('ND-002 and EFIS-001 render seven formats, independent panels, track geometry and EFIS hardware controls', { timeout: 75000 }, async t => {
  const { page } = await start(t, { device: devices['iPhone 13'], legacyBrightness: 75 });
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'displayFormat', 'EXPANDED MAP');
  await ndAttribute(page, 'receivedRange', 40);
  const stacked = await page.locator('.nd-instrument, #efis-hardware, #nav-hardware, #nd-brightness-panel').evaluateAll(items =>
    items.map(item => [item.getBoundingClientRect().top, item.getBoundingClientRect().bottom]));
  assert.equal(stacked.length, 4);
  for (let i = 1; i < stacked.length; i++) assert.ok(stacked[i][0] > stacked[i - 1][1]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const snapshot = await persisted(page);
  const dial = selector => page.locator('#efis-' + selector);
  assert.equal(await layer(page, 'range').locator('path,circle').count(), 0);
  assert.deepEqual(await layer(page, 'range').locator('line').evaluateAll(items => items.map(item => Number(item.dataset.nm))), [10, 20, 30]);
  const ticks = await layer(page, 'compass').locator('[data-heading-tick]').evaluateAll(items =>
    items.map(item => Number(item.dataset.headingTick)));
  assert.ok(ticks.length >= 18);
  assert.ok(ticks.every((tick, index) => tick % 5 === 0 && (!index || tick - ticks[index - 1] === 5)));
  assert.equal(await instrument(page).locator('[data-track-readout] rect').count(), 1);
  assert.equal(await instrument(page).locator('[data-pointer="heading"]').count(), 1);
  assert.equal(await instrument(page).locator('[data-pointer="selected-heading"]').count(), 1);
  assert.equal(await instrument(page).locator('[data-fmc-label]').textContent(), 'FMC L');
  assert.doesNotMatch(await instrument(page).textContent(), /GPS ONLY|MAP EXP/);
  assert.match(await instrument(page).locator('[data-kind="active-waypoint"]').textContent(), /5000A/);
  assert.equal(await page.locator('#nd-brightness').getAttribute('aria-valuenow'), '75');
  const beforeBounds = await instrument(page).boundingBox();
  await page.locator('#nd-brightness').press('ArrowLeft');
  const afterBounds = await instrument(page).boundingBox();
  assert.equal(afterBounds.width, beforeBounds.width);
  assert.equal(afterBounds.height, beforeBounds.height);

  await dial('POS').tap();
  await layer(page, 'position').locator('[data-sensor="GPS-L"]').waitFor();
  assert.equal(await layer(page, 'position').locator('[data-sensor="GPS-R"]').count(), 0);
  await otherScreen(page, 'mcdu');
  await page.getByText('Independent Fault Injection', { exact: true }).click();
  await page.locator('#fault-gpsBiasR').check();
  await otherScreen(page, 'nd');
  await layer(page, 'position').locator('[data-sensor="GPS-R"]').waitFor();
  assert.notEqual(await layer(page, 'position').locator('[data-sensor="GPS-R"]').getAttribute('transform'),
    await layer(page, 'position').locator('[data-sensor="GPS-L"]').getAttribute('transform'));

  await dial('mode').press('Home');
  await ndAttribute(page, 'displayFormat', 'EXPANDED APP');
  assert.equal(await layer(page, 'radio-guidance').count(), 1);
  assert.equal(await layer(page, 'radio-guidance').locator('circle').count(), 10);
  assert.equal(await layer(page, 'active-route').count(), 0);
  await dial('ctr').tap();
  await ndAttribute(page, 'displayFormat', 'CENTERED APP');
  await dial('mode').press('ArrowRight');
  await ndAttribute(page, 'displayFormat', 'CENTERED VOR');
  assert.equal(await layer(page, 'radio-guidance').locator('circle').count(), 5);
  await dial('ctr').tap();
  await ndAttribute(page, 'displayFormat', 'EXPANDED VOR');
  await dial('mode').press('ArrowRight');
  await dial('ctr').tap();
  await ndAttribute(page, 'displayFormat', 'CENTERED MAP');
  await dial('mode').press('End');
  await ndAttribute(page, 'displayFormat', 'PLAN');
  assert.equal(await dial('ctr').isDisabled(), true);
  assert.equal(await layer(page, 'bearing-pointers').count(), 0);
  assert.equal(await instrument(page).locator('[data-wind-arrow]').count(), 0);

  for (const value of [5, 10, 20, 40, 80, 160, 320, 640]) await range(page, value);
  await dial('WXR').tap();
  await page.waitForFunction(() => document.querySelector('#nd-svg').textContent.includes('WXR INHIBIT'));
  for (const name of ['STA', 'WPT', 'ARPT', 'DATA', 'TERR', 'TFC', 'MTRS', 'FPV']) {
    await dial(name).tap();
    assert.equal(await dial(name).getAttribute('aria-pressed'), 'true');
  }

  await dial('mins-value').press('ArrowRight');
  assert.equal(await dial('mins-readout').textContent(), '10 FT');
  await dial('mins-ref').press('End');
  await dial('mins-value').press('ArrowRight');
  await dial('RST').tap();
  assert.equal((await persisted(page)).efis.baroBugVisible, false);
  assert.equal((await persisted(page)).efis.radioMinimumsFt, 10);
  await dial('baro-unit').press('End');
  await dial('baro-value').press('ArrowLeft');
  await dial('STD').tap();
  assert.equal(await dial('baro-readout').textContent(), '1013 STD');
  await dial('baro-unit').press('Home');
  assert.equal(await dial('baro-readout').textContent(), '29.92 STD');
  await dial('bearing-L').press('Home');
  await dial('bearing-R').press('End');
  assert.equal(await dial('bearing-L').getAttribute('data-position'), 'VOR');
  assert.equal(await dial('bearing-R').getAttribute('data-position'), 'ADF');
  await page.getByText('ND Training Configuration', { exact: true }).click();
  await page.locator('#nav-side').selectOption('R');
  await page.locator('#nav-adf').fill('379');
  await page.locator('#nav-adf').press('Tab');
  await dial('mode').press('ArrowLeft');
  await ndAttribute(page, 'displayFormat', 'CENTERED MAP');
  await layer(page, 'bearing-pointers').locator('[data-bearing-pointer="R"]').waitFor();
  assert.match(await layer(page, 'bearing-pointers').textContent(), /ADF 2SF379 kHz/);
  const after = await persisted(page);
  assert.deepEqual(after.active, snapshot.active);
  assert.equal(after.sim.lat, snapshot.sim.lat);
  assert.equal(after.sim.lon, snapshot.sim.lon);
});

test('NAV-001 frequency controls, shared NAV STATUS, panel BITE, power and isolated dual NAV settings work offline', { timeout: 75000 }, async t => {
  const { page, context } = await start(t, { offline: true });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await otherScreen(page, 'nd');
  const active = () => page.locator('#nav-active').textContent();
  const standby = () => page.locator('#nav-standby').textContent();
  assert.equal(await active(), '113.00');
  assert.equal(await standby(), '110.30');
  await page.locator('#nav-outer').press('ArrowRight');
  await page.locator('#nav-inner').press('ArrowRight');
  assert.equal(await active(), '113.00');
  assert.equal(await standby(), '111.35');
  await page.locator('#nav-tfr').tap();
  assert.equal(await active(), '111.35');
  assert.equal(await standby(), '113.00');
  await page.locator('#efis-mode').press('Home');
  await ndAttribute(page, 'mode', 'APP');
  await page.locator('#nav-test').tap();
  await instrument(page).locator('[data-radio-test="ILS"][data-signal="FAIL"]').waitFor();
  assert.match(await layer(page, 'radio-guidance').textContent(), /LOC FAILG\/S FAIL/);
  await page.getByText('ND Training Configuration', { exact: true }).click();
  await page.locator('#nav-dim-test').tap();
  assert.equal(await active(), '188.88');
  assert.equal((await persisted(page)).navRadio.L.activeKHz, 111350);
  await page.locator('#nav-dim-test').tap();
  await page.locator('#nav-side').selectOption('R');
  assert.equal(await active(), '114.00');
  await page.locator('#nav-tfr').tap();
  assert.equal(await active(), '115.80');
  await page.locator('#nav-side').selectOption('L');
  assert.equal(await active(), '111.35');
  await otherScreen(page, 'mcdu');
  await tap(page, 'PROG');
  await lsk(page, '6R');
  await text(page, 'NAV STATUS');
  assert.match(await display(page), /M\s*111\.35/);
  assert.match(await display(page), /M\s*115\.80/);
  await page.getByText('Independent Fault Injection', { exact: true }).click();
  await page.locator('#fault-navPanelL').check();
  await otherScreen(page, 'nd');
  assert.equal(await active(), 'FAIL');
  assert.equal(await standby(), 'FAIL');
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-navPanelDcL').check();
  await otherScreen(page, 'nd');
  assert.equal(await active(), '');
  assert.equal(await standby(), '');
  await otherScreen(page, 'mcdu');
  await page.locator('#fault-navPanelL').uncheck();
  await page.locator('#fault-navPanelDcL').uncheck();
  await otherScreen(page, 'nd');
  assert.equal(await active(), '111.35');
  await context.setOffline(true);
  await page.reload(); await enterSimulator(page);
  await activeScreen(page, 'mcdu');
  await otherScreen(page, 'nd');
  await ndAttribute(page, 'mode', 'APP');
  assert.equal(await active(), '111.35');
  assert.equal(await standby(), '113.00');
  await page.locator('#nav-tfr').tap();
  assert.equal(await active(), '113.00');
  await page.locator('#efis-mode').press('ArrowRight');
  await ndAttribute(page, 'mode', 'VOR');
  await page.locator('#nav-test').tap();
  await instrument(page).locator('[data-radio-test="VOR"][data-signal="FAIL"]').waitFor();
});
