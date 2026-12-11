const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices } = require('playwright');
const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const scratch = page => page.locator('.cdu-scratchpad');
const key = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const monitor = async page => JSON.parse(await page.locator('#state').textContent());
const fault = (page, id, value = true) => page.locator('#fault-' + id).setChecked(value);
const waitForScratch = (page, text) => page.waitForFunction(value =>
  document.querySelector('.cdu-scratchpad')?.textContent.includes(value), text);

async function setup(t, side = 'CAPT') {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ ...ipad, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(side => {
    if (localStorage.getItem('mcdu-v3')) return;
    const utc = Date.UTC(2026, 11, 11, 8);
    localStorage.setItem('mcdu-v3', JSON.stringify({
      active: { origin: 'KSFO', dest: 'KSJC', legs: [{ name: 'KSQL' }] },
      clock: { wallTime: Date.now(), simulationTime: utc, rate: 1, paused: true },
      sim: { lat: 37.64, lon: -122.36, alt: 9000, heading: 90, track: 90, speed: 210, at: utc,
        irs: { lat: 37.64, lon: -122.36, at: utc, ready: utc } },
      settings: { rnp: 0.3 }, efis: { side, mode: 'MAP', rangeNm: 40 }
    }));
  }, side);
  await page.goto(url); await enterSimulator(page);
  await page.waitForFunction(() => document.querySelector('.cdu-title span').textContent === 'MENU');
  await page.getByText('Independent Fault Injection', { exact: true }).click();
  await page.locator('#state').evaluate(el => { el.parentElement.open = true; });
  await page.waitForFunction(() => !!JSON.parse(document.querySelector('#state').textContent || '{}').hardware);
  return page;
}

test('HOTFIX-002/007 CDU selection is independent, source warnings persist until repair, and FO ND has its own source', { timeout: 45000 }, async t => {
  const page = await setup(t, 'FO');
  await key(page, 'LSK 1L');
  await fault(page, 'fmc2');
  await waitForScratch(page, 'SINGLE FMC OPERATION');
  assert.match(await page.locator('#warning').textContent(), /FMC WARNING/);
  await key(page, 'CLR');
  assert.notEqual(await scratch(page).textContent(), 'SINGLE FMC OPERATION');
  assert.match(await page.locator('#warning').textContent(), /FMC WARNING/);
  await page.locator('#cdu-source').selectOption('cdu2');
  assert.equal((await monitor(page)).hardware.source, 'fmc1');
  await waitForScratch(page, 'SINGLE FMC OPERATION');
  await page.locator('#show-nd').click();
  await page.locator('#nd-svg [data-alert="MAP"]').waitFor();
  assert.equal(await page.locator('#nd-svg').getAttribute('data-source'), 'fmc2');
  await page.locator('#show-mcdu').click();
  await fault(page, 'fmc2', false);
  assert.equal(await page.locator('#warning').textContent(), '');
  assert.notEqual(await scratch(page).textContent(), 'SINGLE FMC OPERATION');
  await page.locator('#show-nd').click();
  await page.waitForFunction(() => document.querySelector('#nd-svg').dataset.source === 'fmc2');
  await page.locator('#show-mcdu').click();
  await page.locator('#source').selectOption('BOTH ON R');
  assert.equal((await monitor(page)).hardware.source, 'fmc2');
  await fault(page, 'busL');
  assert.equal((await monitor(page)).hardware.components.cdu.power, false);
  assert.equal((await monitor(page)).hardware.components.cdu2.power, true);
  assert.equal((await monitor(page)).hardware.source, 'fmc2');
  assert.equal(await page.locator('#warning').textContent(), '');
});

test('HOTFIX-003/004 GPS integrity, DME fault propagation and live ND RNP alert', { timeout: 45000 }, async t => {
  const page = await setup(t);
  await fault(page, 'gpsL');
  await fault(page, 'gpsR');
  await fault(page, 'dmeReceiverL');
  await fault(page, 'dmeReceiverR');
  const noRadio = await monitor(page);
  assert.equal(noRadio.navigation.fmc.fmc1.mode, 'ADIRU ONLY');
  assert.equal(noRadio.radio.dmeStatus.filter(record => record.frequencySsm === 'FAIL').length, 2);
  assert.ok(noRadio.radio.dmeStatus.every(record => !record.usedForNavigation));
  await key(page, 'LSK 1L');
  await key(page, 'PROG');
  await key(page, 'LSK 6R');
  await page.waitForFunction(() => document.querySelector('.cdu-title span').textContent.startsWith('NAV STATUS'));
  const status = await page.locator('#display').textContent();
  assert.match(status, /DME 1 UNIT/);
  assert.match(status, /DME 2 UNIT/);
  assert.equal((status.match(/FAIL/g) || []).length, 2);
  await fault(page, 'adiruL');
  await fault(page, 'adiruR');
  await fault(page, 'gpsL', false);
  await fault(page, 'gpsR', false);
  const normal = await monitor(page);
  await fault(page, 'gpsBiasL');
  const biased = await monitor(page);
  assert.equal(biased.anp, normal.anp);
  assert.notDeepEqual(biased.navigation.fmc.fmc1.position, normal.navigation.fmc.fmc1.position);
  await fault(page, 'gpsDegradedL');
  await fault(page, 'gpsDegradedR');
  const degraded = await monitor(page);
  assert.equal(degraded.navigationMonitoring.performance.exceeded, true);
  assert.ok(degraded.anp > normal.anp);
  await page.locator('#show-nd').click();
  const warning = page.locator('#nd-svg [data-alert="UNABLE REQD NAV PERF - RNP"]');
  await warning.waitFor();
  // With both IR processors failed the RNP message does not invalidate FMC map data,
  // but the independent TRK flag suppresses the track-oriented map rendering.
  assert.equal(await page.locator('#nd-svg').getAttribute('data-map-status'),'VALID');
  assert.equal(await page.locator('#nd-svg [data-alert="TRK"]').count(),1);
  assert.equal(await page.locator('#nd-svg [data-layer="map"]').count(),0);
  await page.locator('#show-mcdu').click();
  await fault(page, 'gpsDegradedR', false);
  await page.locator('#show-nd').click();
  await warning.waitFor({ state: 'detached' });
});
