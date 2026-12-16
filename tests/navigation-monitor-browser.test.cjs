const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices } = require('playwright');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const screen = page => page.locator('#display');
const text = (page, value) => page.waitForFunction(expected => document.querySelector('#display').innerText.includes(expected), value);
const pageNumber = (page, value) => page.waitForFunction(expected =>
  document.querySelector('.cdu-title span:last-child')?.textContent === expected, value);
const tap = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const lsk = (page, address) => tap(page, 'LSK ' + address);
const monitor = async page => JSON.parse(await page.locator('#state').textContent());
const light = (page, id) => page.locator('#' + id).evaluate(el => el.classList.contains('on'));
const scratch = page => page.locator('.cdu-scratchpad').textContent();

async function enter(page, address, value) {
  for (const char of value) await tap(page, char);
  await lsk(page, address);
}

async function navigateRnp(page) {
  await tap(page,'PROG');
  for (let i = 0; i < 3; i++) await tap(page,'NEXT PAGE');
  await pageNumber(page,'4/4');
}

async function setup(t, withOffline = false) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, serviceWorkers: withOffline ? 'allow' : 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(() => {
    if (localStorage.getItem('mcdu-v3')) return;
    const utc = Date.UTC(2026, 11, 9, 23, 55);
    localStorage.setItem('mcdu-v3', JSON.stringify({
      active: { origin:'KSFO', dest:'KJFK', arrRwy:'04L', app:'ILS OR LOC RWY 04L',
        legs:[{name:'KDEN', constraint:'260/FL190A'},{name:'KORD'}] },
      clock: { wallTime:Date.now(), simulationTime:utc, rate:1, paused:true },
      perf: { gw:'68.0', res:'3.0', ci:'60', alt:'FL350' },
      aircraftInputs: { fuelKg:12000, fuelValid:true, engineOut:false },
      sim: { lat:37.64, lon:-122.36, alt:9000, heading:45, track:90, speed:420, verticalSpeed:0, at:utc,
        irs: { lat:37.64, lon:-122.36, at:utc, ready:utc } },
      verticalAircraft: { wind:{direction:270,speed:35}, ias:250, mach:0.75 },
      navReview: { alternates:[null,null,null,null,null], manualRadio:{L:'',R:''},
        air:{tasKt:330,casKt:249,satC:-10}, trainingWeather:{KJFK:'TRAINING VMC'}, trainingRta:'' }
    }));
  });
  await page.goto(url); await enterSimulator(page);
  await text(page,'MENU');
  await page.getByText('Internal Logic Monitor',{ exact:true }).click();
  await lsk(page,'1L');
  await text(page,'IDENT');
  return { page, context };
}

test('No.5 PROGRESS monitors route, fuel, air data, requirement sources, history and flight completion', { timeout:65000 }, async t => {
  const { page, context } = await setup(t,true);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await tap(page,'RTE');
  await enter(page,'3R','AB1234567');
  assert.equal(await scratch(page),'INVALID ENTRY');
  await tap(page,'CLR');
  await tap(page,'DEL');
  await tap(page,'CLR');
  await enter(page,'3R','AB123456');
  assert.equal(await light(page,'execbar'),true);
  await tap(page,'EXEC');
  await tap(page,'PROG');
  await pageNumber(page,'1/4');
  await text(page,'PROGRESS AB123456');
  await text(page,'KDEN');
  await text(page,'KORD');
  assert.equal(await page.locator('.cdu-data .perf-target').textContent(),'KDEN');
  assert.equal((await monitor(page)).navigationMonitoring.summary.currentFuelKg,12000);
  await tap(page,'NEXT PAGE');
  await pageNumber(page,'2/4');
  await text(page,'TAILWIND');
  await text(page,'330 KT');
  await text(page,'090°T');
  assert.equal((await monitor(page)).navigationMonitoring.air.displayedSatC,null);
  assert.doesNotMatch(await screen(page).innerText(),/VERT DEV/);
  await page.locator('#ground').selectOption('air');
  await text(page,'-10°C');
  await page.locator('#sim-vs').fill('-1000');
  await page.getByRole('button',{ name:'APPLY', exact:true }).tap();
  await text(page,'VERT DEV');
  await lsk(page,'5L');
  assert.equal((await monitor(page)).perfAcars.flightReport.status,'RECORDED LOCALLY');
  await lsk(page,'6L');
  await page.waitForFunction(() => document.querySelector('#nav-weather-response').textContent.includes('TRAINING VMC'));

  await navigateRnp(page);
  const anp = (await monitor(page)).navigationMonitoring.performance.lateralAnpNm;
  await enter(page,'2L','1.25');
  await enter(page,'2R','150');
  const manual = (await monitor(page)).navigationMonitoring.performance;
  assert.equal(manual.rnpSource,'MANUAL');
  assert.equal(manual.lateralRnpNm,1.25);
  assert.equal(manual.verticalRnpFt,150);
  assert.equal(manual.lateralAnpNm,anp);
  assert.equal((await monitor(page)).sim.sequence,0);
  await page.getByText('Navigation Training Controls',{ exact:true }).click();
  await page.locator('#nav-sequence').tap();
  await tap(page,'PROG');
  await pageNumber(page,'1/4');
  const passed = (await monitor(page)).navigationMonitoring;
  assert.equal(passed.summary.from.waypointId,'KDEN');
  assert.equal(passed.summary.from.fuelWeightKg,12000);
  assert.equal(passed.summary.from.headingDeg,45);
  assert.equal(passed.summary.to.id,'KORD');
  await page.locator('#sim-alt').fill('10000');
  await page.getByRole('button',{ name:'APPLY', exact:true }).tap();
  assert.equal((await monitor(page)).navigationMonitoring.summary.from.altitudeFt,9000);

  await context.setOffline(true);
  await page.reload(); await enterSimulator(page);
  await text(page,'MENU');
  await lsk(page,'1L');
  await tap(page,'PROG');
  await text(page,'PROGRESS AB123456');
  await text(page,'KDEN');
  await page.getByText('Performance Training Controls',{ exact:true }).click();
  await page.locator('#perf-flight-complete').tap();
  assert.equal(await page.locator('.cdu-title span').first().textContent(),'PROGRESS');
});

test('No.5 transaction protects active RTA and NAV OPTIONS propagates without switching off GPS', { timeout:60000 }, async t => {
  const { page } = await setup(t);
  await tap(page,'PROG');
  await tap(page,'NEXT PAGE'); await tap(page,'NEXT PAGE');
  await pageNumber(page,'3/4');
  assert.doesNotMatch(await screen(page).innerText(),/TIME ERROR/);
  await enter(page,'1L','KDEN');
  await enter(page,'1R','0010');
  assert.equal(await light(page,'execbar'),true);
  assert.equal((await monitor(page)).verticalPlan.rta,null);
  assert.doesNotMatch(await screen(page).innerText(),/TIME ERROR/);
  await tap(page,'EXEC');
  await text(page,'TIME ERROR');
  await text(page,'T/O WINDOW');
  assert.equal((await monitor(page)).verticalPlan.rta.utc,Date.UTC(2026,11,10,0,10));
  await enter(page,'1R','0015');
  await lsk(page,'6L');
  assert.equal((await monitor(page)).verticalPlan.rta.utc,Date.UTC(2026,11,10,0,10));
  await lsk(page,'6L');
  await text(page,'PERF LIMITS');
  await page.getByText('Navigation Training Controls',{ exact:true }).click();
  await page.locator('#nav-rta-uplink').fill('KORD/020000');
  await page.locator('#nav-rta-save').tap();
  await tap(page,'PROG');
  await tap(page,'NEXT PAGE'); await tap(page,'NEXT PAGE');
  await text(page,'<LOAD');
  await lsk(page,'6L');
  await tap(page,'EXEC');
  assert.equal((await monitor(page)).verticalPlan.rta.waypoint,'KORD');

  await page.locator('#nav-tune-R').fill('ILS/SFO');
  await page.locator('#nav-tune-R').press('Tab');
  await page.locator('#nav-tune-L').fill('SFO');
  await page.locator('#nav-tune-L').press('Tab');
  await tap(page,'PROG');
  await lsk(page,'6R');
  await text(page,'NAV STATUS');
  const manualRadio = (await monitor(page)).radio.receivers.L;
  assert.equal(manualRadio.identifier,'SFO');
  assert.equal(manualRadio.tunedBy,'M');
  const unavailableIls = (await monitor(page)).radio.receivers.R;
  assert.equal(unavailableIls.type,'LOC');
  assert.equal(unavailableIls.valid,false);
  const leftFrequency = page.locator('.cdu-data').first().locator(':scope > span').first();
  assert.equal(await leftFrequency.locator('.perf-candidate').textContent(),'M');
  assert.match(await leftFrequency.textContent(), /115\.80/);
  await lsk(page,'6R');
  await text(page,'POS SHIFT');
  await lsk(page,'6R');
  await text(page,'NAV OPTIONS');
  await enter(page,'1L','SFO');
  await enter(page,'2L','SFO');
  const before = await monitor(page);
  assert.equal(before.options.dmeIds[0],'SFO');
  assert.equal(before.options.vorIds[0],'SFO');
  await lsk(page,'3R');
  const inhibited = await monitor(page);
  assert.equal(inhibited.options.gps,true);
  assert.equal(inhibited.navigation.gps.L.valid,true);
  assert.equal(inhibited.navigation.gps.L.inhibited,true);
  assert.equal(inhibited.navigation.gps.L.usedForNavigation,false);
  assert.notEqual(inhibited.anp,before.anp);
  const gpsSwitch = page.locator('.cdu-data').nth(2).locator(':scope > span').last();
  assert.equal(await gpsSwitch.locator('.perf-candidate').first().textContent(),'ON');
  await lsk(page,'4R');
  await lsk(page,'3L');
  await lsk(page,'4L');
  assert.equal((await monitor(page)).options.loc,true);
  assert.equal((await monitor(page)).options.dme,true);
  assert.equal((await monitor(page)).options.vor,true);
  await tap(page,'PROG');
  await lsk(page,'6R');
  const gpsRow = page.locator('.cdu-data').nth(4).locator(':scope > span').first();
  assert.equal(await gpsRow.textContent(),'');
  await lsk(page,'6L');
  await text(page,'INIT/REF INDEX');
});

test('No.5 alternate review preserves ACT route and offset ERASE and EXEC have distinct effects', { timeout:65000 }, async t => {
  const { page } = await setup(t);
  const route = (await monitor(page)).active;
  await tap(page,'RTE');
  await lsk(page,'4L');
  await text(page,'ALTN DEST');
  await enter(page,'1L','KLAX');
  await enter(page,'2L','SFO');
  await enter(page,'3L','KORD');
  await enter(page,'4L','KSFO');
  await enter(page,'5L','KDEN');
  assert.equal((await monitor(page)).navReview.alternates.filter(Boolean).length,5);
  await lsk(page,'1R');
  await text(page,'DIRECT');
  await lsk(page,'5L');
  await text(page,'MISAPP');
  await text(page,'DEST-ALTN');
  await text(page,'NO MISSED DATA');
  await lsk(page,'6R');
  await text(page,'NEAREST AIRPORTS');
  await lsk(page,'6R');
  await text(page,'MISAPP');
  await lsk(page,'6L');
  await text(page,'ALTN DEST');
  assert.deepEqual((await monitor(page)).active,route);

  await tap(page,'RTE');
  await lsk(page,'4R');
  await text(page,'LATERAL OFFSET');
  assert.doesNotMatch(await screen(page).innerText(),/START WAYPOINT/);
  await enter(page,'2L','R0.1');
  await text(page,'□□□□□□');
  assert.equal(await light(page,'execbar'),false);
  await enter(page,'3L','KLAX');
  assert.equal(await scratch(page),'NOT IN FLIGHT PLAN');
  await tap(page,'CLR');
  await tap(page,'DEL');
  await tap(page,'CLR');
  await enter(page,'3L','KSFO');
  await enter(page,'4L','KDEN');
  assert.equal(await light(page,'execbar'),true);
  assert.equal(await light(page,'ofst'),false);
  assert.equal(await page.locator('#world-map').getAttribute('data-offset'),'pending');
  const original = (await monitor(page)).offsetStatus.originalGeometry;
  await lsk(page,'6L');
  assert.equal(await light(page,'execbar'),false);
  assert.equal(await page.locator('#world-map').getAttribute('data-offset'),'none');
  await enter(page,'2L','L99.9');
  await enter(page,'3L','KSFO');
  await enter(page,'4L','KDEN');
  await tap(page,'EXEC');
  assert.equal(await light(page,'execbar'),false);
  assert.equal(await light(page,'ofst'),true);
  assert.equal(await page.locator('#world-map').getAttribute('data-offset'),'active');
  const committed = await monitor(page);
  assert.equal(committed.offsetStatus.active.distanceTenthsNm,999);
  assert.equal(committed.offsetStatus.active.direction,'LEFT');
  assert.deepEqual(committed.offsetStatus.originalGeometry,original);
  assert.deepEqual(committed.active,route);
  await enter(page,'2L','R20');
  assert.equal(await light(page,'execbar'),true);
  await lsk(page,'6L');
  assert.equal(await light(page,'execbar'),false);
  assert.equal(await light(page,'ofst'),true);
  assert.equal((await monitor(page)).offsetStatus.active.direction,'LEFT');
  await tap(page,'DEL');
  await lsk(page,'2L');
  assert.equal(await light(page,'ofst'),true);
  await tap(page,'EXEC');
  assert.equal(await light(page,'ofst'),false);
});
