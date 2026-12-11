const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices } = require('playwright');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];

const key = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const lsk = (page, address) => key(page, 'LSK ' + address);
const title = (page, expected) => page.waitForFunction(text =>
  document.querySelector('.cdu-title span')?.textContent === text, expected);
const text = (page, expected) => page.waitForFunction(text =>
  document.querySelector('#display').innerText.includes(text), expected);
const monitor = async page => JSON.parse(await page.locator('#state').textContent());
async function enter(page, address, value) {
  for (const char of value) await key(page, char);
  await lsk(page, address);
}

async function start(t, browserOptions = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, ...browserOptions });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(() => {
    if (localStorage.getItem('mcdu-v3')) return;
    const utc = Date.UTC(2026, 11, 10, 12, 0);
    localStorage.setItem('mcdu-v3', JSON.stringify({
      active: { origin: 'KSFO', dest: 'KJFK', arrRwy: '04L', legs: [{ name: 'KDEN', constraint: '260/FL190A' }] },
      clock: { wallTime: Date.now(), simulationTime: utc, rate: 1, paused: true },
      perf: { gw: '68.0', res: '3.0', ci: '60', alt: 'FL350' },
      sim: { lat: 37.64, lon: -122.36, alt: 35000, heading: 80, track: 80, speed: 420, verticalSpeed: 0,
        at: utc, irs: { lat: 37.64, lon: -122.36, at: utc, ready: utc } }
    }));
  });
  await page.goto(url); await enterSimulator(page);
  await title(page, 'MENU');
  await page.getByText('Internal Logic Monitor', { exact: true }).click();
  await page.locator('#ground').selectOption('air');
  await lsk(page, '1L');
  await title(page, 'IDENT');
  return { page, context };
}

test('No.4 CDU review, modes, forecast entries and iPad offline remain independent of aircraft state',
  { timeout: 75000 }, async t => {
    const { page, context } = await start(t);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await key(page, 'CLB');
    await title(page, 'ECON CLB');
    assert.equal((await monitor(page)).verticalNavigation.flightPhase, 'CRUISE');
    assert.equal(await page.locator('.perf-target').count(), 1);
    await text(page, 'KDEN');
    await lsk(page, '4L');
    await title(page, 'CLB MODES');
    await lsk(page, '2L');
    await title(page, 'MAX ANGLE CLB');
    await lsk(page, '4L');
    await lsk(page, '3L');
    await title(page, 'MAX RATE CLB');
    await enter(page, '2L', '245');
    await title(page, 'MANUAL SPD CLB');
    assert.equal((await monitor(page)).verticalNavigation.actual.groundSpeedKt, 420);

    await key(page, 'CRZ');
    await title(page, 'ECON CRZ');
    await lsk(page, '4L');
    await lsk(page, '2L');
    await title(page, 'LRC CRZ');
    await enter(page, '2L', 'M.76');
    await title(page, 'MANUAL SPD CRZ');
    await enter(page, '3L', 'FL370');
    await text(page, 'STEP DTG / ETA');
    assert.ok((await monitor(page)).verticalNavigation.profile.stepPoint.predictedTimeUtc > 0);

    await enter(page, '1L', 'FL370');
    await title(page, 'CRZ CLB');
    await text(page, 'SAVING / PENALTY');
    await lsk(page, '6R');
    await enter(page, '1L', 'FL320');
    await title(page, 'CRZ DES');
    await text(page, 'ACT WIND');
    const cruise = await monitor(page);
    assert.equal(cruise.perf.cruiseAltitudeFt, 35000);
    assert.equal(cruise.verticalPlan.requestedCruiseAltitudeFt, 32000);
    assert.equal(cruise.verticalNavigation.actual.altitudeFt, 35000);
    await lsk(page, '5L');
    await key(page, 'DES');
    await title(page, 'ECON PATH DES');
    await lsk(page, '4L');
    await lsk(page, '3L');
    await title(page, 'ECON SPD DES');
    await enter(page, '2L', '250');
    await title(page, '250 KT DES');
    assert.equal((await monitor(page)).verticalPlan.descentStrategy, 'SPD');

    await lsk(page, '6L');
    await title(page, 'DES FORECASTS');
    await enter(page, '1L', 'FL180');
    await enter(page, '1R', '500');
    await enter(page, '2L', 'FL100/350/40');
    await enter(page, '3L', 'FL200/010/40');
    await enter(page, '2R', 'FL230');
    await enter(page, '3R', '9000');
    await enter(page, '4R', '5');
    await enter(page, '5R', '1012');
    const forecast = (await monitor(page)).verticalPlan.forecast;
    assert.equal(forecast.transitionLevel, 180);
    assert.equal(forecast.cabinDescentRateFpm, 500);
    assert.equal(forecast.taiOnAltitudeFt, 23000);
    assert.equal(forecast.taiOffAltitudeFt, 9000);
    assert.equal(forecast.isaDeviationC, 5);
    assert.equal(forecast.qnhHpa, 1012);
    assert.equal(Object.keys(forecast.windLayers).length, 2);
    await lsk(page, '6L');
    await lsk(page, '4L');
    await enter(page, '2R', 'KDEN/130000');
    await key(page, 'EXEC');
    await lsk(page, '1R');
    await title(page, 'RTA DES');
    await text(page, 'RTA TIME ERROR');
    await key(page, 'CLB');
    await lsk(page, '4L');
    await lsk(page, '1R');
    await title(page, 'RTA CLB');
    await text(page, 'RTA TIME ERROR');
    await key(page, 'CRZ');
    await lsk(page, '4L');
    await lsk(page, '1R');
    await title(page, 'RTA CRZ');
    await text(page, 'RTA TIME ERROR');
    assert.equal((await monitor(page)).verticalPlan.rta.waypoint, 'KDEN');

    await context.setOffline(true);
    await page.reload(); await enterSimulator(page);
    await title(page, 'MENU');
    await lsk(page, '1L');
    await key(page, 'DES');
    await lsk(page, '6L');
    await title(page, 'DES FORECASTS');
    await text(page, '1012');
    await text(page, '10000/350/040');
  });

test('No.4 MCP VNAV is independent of the CDU key and keeps MOD routes out of active guidance',
  { timeout: 55000 }, async t => {
    const { page } = await start(t, { serviceWorkers: 'block' });
    await page.getByText('VNAV Training Controls', { exact: true }).click();
    await key(page, 'CRZ');
    await lsk(page, '4L');
    await lsk(page, '3R');
    await title(page, 'ENG OUT CRZ');
    await text(page, 'MAX CONT N1');
    await page.locator('#mcp-lnav').tap();
    await page.locator('#mcp-vnav').tap();
    const advisory = await monitor(page);
    assert.equal(advisory.aircraftInputs.engineOut, false);
    assert.equal(advisory.guidance.vnav, 'ARMED');
    assert.ok(advisory.guidance.vertical.reasons.includes('ENG_OUT_ADVISORY'));
    await lsk(page, '4L');
    await lsk(page, '1L');
    await title(page, 'ECON CRZ');
    const active = await monitor(page);
    assert.equal(active.guidance.lnav, 'ACTIVE');
    assert.equal(active.guidance.vnav, 'ACTIVE');
    assert.equal(active.guidance.vertical.guidanceMode, 'PATH');
    assert.equal(active.interfaces.dfcs.verticalValid, true);
    assert.notEqual(active.interfaces.autothrottle.n1Target, active.verticalNavigation.cruise.turbulenceN1);

    await page.getByText('Independent Fault Injection', { exact: true }).click();
    await page.locator('#fault-fcc').check();
    await page.locator('#mcp-vnav').tap();
    const faulted = await monitor(page);
    assert.equal(faulted.guidance.vnav, 'SUSPENDED');
    assert.equal(faulted.guidance.lastFccRequest.transmitted, false);
    assert.equal(faulted.guidance.crossTrack, active.guidance.crossTrack);
    assert.equal(faulted.interfaces.dfcs.airspeedTarget, null);
    await page.locator('#fault-fcc').uncheck();

    await page.locator('#mcp-alt').fill('37000');
    await page.locator('#mcp-alt').press('Tab');
    await enter(page, '1L', 'FL370');
    await title(page, 'CRZ CLB');
    assert.equal((await monitor(page)).verticalNavigation.flightPhase, 'CRUISE');
    await page.locator('#mcp-alt-intv').tap();
    assert.equal((await monitor(page)).verticalNavigation.flightPhase, 'CRUISE_CLIMB');
    assert.equal((await monitor(page)).interfaces.dfcs.targetAltitude, 37000);
    await page.locator('#cdu-style').selectOption('INTERNATIONAL');
    await key(page, 'RTE');
    await page.locator('#cdu-vnav-page').tap();
    await title(page, 'CRZ CLB');
    assert.equal((await monitor(page)).guidance.vnav, 'ACTIVE');

    await key(page, 'LEGS');
    await enter(page, '1L', 'DISCO');
    await title(page, 'MOD LEGS');
    const draft = await monitor(page);
    assert.equal(draft.verticalNavigation.profile.valid, true);
    assert.equal(draft.verticalNavigation.modifiedProfile.valid, false);
    assert.equal(draft.verticalNavigation.activeWaypointId, 'KDEN');
    assert.equal(draft.routeRevision, active.routeRevision);
    await lsk(page, '6L');
    await title(page, 'ACT LEGS');
    await enter(page, '1L', 'DISCO');
    await key(page, 'EXEC');
    await title(page, 'ACT LEGS');
    const committed = await monitor(page);
    assert.equal(committed.routeRevision, active.routeRevision + 1);
    assert.equal(committed.verticalNavigation.profile.valid, false);
    assert.ok(committed.guidance.vertical.reasons.includes('END_OF_DESCENT_INVALID'));
    assert.equal(committed.interfaces.dfcs.airspeedTarget, null);
  });
