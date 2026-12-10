const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices } = require('playwright');

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const display = page => page.locator('#display');
const textOnScreen = (page, text) => page.waitForFunction(
  expected => document.getElementById('display').innerText.includes(expected), text
);
const lsk = (page, number, side) => page.getByRole('button', { name: `LSK ${number}${side}`, exact: true }).click();
const key = (page, name) => page.locator('.unit').getByRole('button', { name, exact: true }).click();
async function enter(page, value, number, side) {
  for (const letter of value) await key(page, letter);
  await lsk(page, number, side);
}

test('iPad-sized touch PWA: navigation, Ver.3.0 data, fault handling and offline reload', { timeout: 90000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox']
  });
  try {
    const { defaultBrowserType, ...device } = devices['iPad Mini'];
    const context = await browser.newContext(device);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (localStorage.getItem('mcdu-v3')) return;
      localStorage.setItem('mcdu-v3', JSON.stringify({
        initial: { legs: [] }, perf: { gw: '67.0' }, pos: { gate: 'A12' },
        history: ['DEU 1 FAULT'], logs: []
      }));
    });
    await page.goto(url);
    await page.waitForFunction(() => document.getElementById('offline').textContent === 'Offline cache ready' &&
      navigator.serviceWorker.controller);
    await page.locator('#world-map').tap();
    assert.notEqual(await page.locator('#sim-lat').inputValue(), '35.55');
    await page.locator('#sim-lat').fill('36');
    await page.locator('#sim-lon').fill('140');
    await page.locator('#sim-alt').fill('10000');
    await page.locator('#sim-heading-value').fill('90');
    await page.locator('#sim-speed').fill('250');
    await page.getByRole('button', { name: 'APPLY' }).click();
    assert.match(await page.locator('#sim-position').innerText(), /10000 ft.*90.0°T.*250 kt/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await lsk(page, 1, 'L');
    await textOnScreen(page, 'OURAIRPORTS');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'A12');
    await enter(page, 'HND', 2, 'L');
    await textOnScreen(page, 'RJTT / HND');
    await lsk(page, 2, 'R');
    await textOnScreen(page, 'N3533');
    await lsk(page, 5, 'R');
    await lsk(page, 3, 'R');
    await textOnScreen(page, 'ALIGNING');
    await textOnScreen(page, 'FMC POS / GPS');
    await page.getByText('Independent Fault Injection', { exact: true }).click();
    await page.locator('#fault-radio').check();
    await page.locator('#sim-gps').uncheck();
    await textOnScreen(page, 'FMC POS / NONE');
    await textOnScreen(page, 'FMC POS / IRS');
    await page.locator('#sim-gps').check();
    await textOnScreen(page, 'FMC POS / GPS');
    await page.locator('#fault-radio').uncheck();

    await key(page, 'RTE');
    await enter(page, 'RJTT', 1, 'L');
    await enter(page, 'JFK', 1, 'R');
    await textOnScreen(page, 'DB/DB');
    await textOnScreen(page, 'KJFK / JFK');
    await key(page, 'NEXT PAGE');
    await enter(page, 'RJAA', 1, 'R');
    await lsk(page, 6, 'R');
    await key(page, 'EXEC');
    await key(page, 'LEGS');
    await textOnScreen(page, 'RJAA');
    await textOnScreen(page, 'JFK');
    await textOnScreen(page, 'NM');
    await key(page, 'PROG');
    await textOnScreen(page, 'NEXT LEG>');
    assert.match(await display(page).innerText(), /\d{2}:\d{2}Z/);
    assert.match(await display(page).innerText(), /[LR] \d+\.\d NM/);
    await lsk(page, 6, 'R');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).sim.sequence === 1);
    await key(page, 'FIX');
    await enter(page, 'RJTT', 1, 'L');
    await textOnScreen(page, 'RJTT / HND');
    await enter(page, '090/20', 2, 'L');
    await textOnScreen(page, 'ENTERED POINT');
    assert.match(await display(page).innerText(), /E140/);

    await key(page, 'LEGS');
    await enter(page, 'RJBB', 1, 'L');
    await textOnScreen(page, 'MOD LEGS');
    await page.locator('#fault').selectOption('fmc1');
    await textOnScreen(page, 'MENU');
    assert.equal(await page.locator('#execbar').evaluate(bar => bar.classList.contains('on')), true);
    await page.locator('#source').selectOption('BOTH ON R');
    await lsk(page, 1, 'L');
    await key(page, 'CLR');
    await key(page, 'EXEC');
    await key(page, 'LEGS');
    await textOnScreen(page, 'ACT LEGS');
    await textOnScreen(page, 'RJBB');

    await key(page, 'MENU');
    await lsk(page, 4, 'L');
    await lsk(page, 2, 'L');
    await textOnScreen(page, 'DEU 1 FAULT');
    await lsk(page, 6, 'L');
    await page.locator('#ground').selectOption('air');
    await lsk(page, 3, 'L');
    await textOnScreen(page, 'TEST INHIBITED');
    await key(page, 'CLR');
    await page.locator('#ground').selectOption('ground');
    await page.locator('#fault').selectOption('du');
    await lsk(page, 3, 'L');
    await lsk(page, 1, 'L');
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'RED');
    assert.equal(await page.locator('#du').evaluate(du => du.style.background), 'red');
    await lsk(page, 6, 'L');
    await lsk(page, 2, 'L');
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'FAIL (SIM)');
    await lsk(page, 6, 'L');
    await page.locator('#fault').selectOption('deu');
    await lsk(page, 3, 'L');
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'FAIL (SIM)');
    await page.locator('#cycle').click();
    await textOnScreen(page, 'SELF TEST');
    await page.locator('#ground').selectOption('air');
    await textOnScreen(page, 'MENU');

    await context.setOffline(true);
    await page.reload();
    await textOnScreen(page, 'MENU');
    assert.match(await page.locator('#nav-source').innerText(), /2026-12-10/);
    await page.locator('#world-map').tap();
    assert.match(await page.locator('#sim-feedback').innerText(), /position selected/);
    await lsk(page, 1, 'L');
    await key(page, 'PROG');
    await textOnScreen(page, 'RJBB');
    await key(page, 'INIT REF');
    await lsk(page, 3, 'L');
    await textOnScreen(page, '67.0');
    await key(page, 'INIT REF');
    await lsk(page, 2, 'L');
    await key(page, 'DEL');
    await lsk(page, 2, 'L');
    await enter(page, 'OCA', 2, 'L');
    await textOnScreen(page, '---- / OCA');

    // These catalogs and their route selections must work without network access.
    await key(page, 'DEP ARR');
    await lsk(page, 1, 'L');
    await lsk(page, 2, 'L');
    await textOnScreen(page, 'DEP RUNWAYS');
    await textOnScreen(page, '8202 FT');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, '34R');

    await key(page, 'RTE');
    await enter(page, 'SFO', 1, 'L');
    await key(page, 'DEP ARR');
    await lsk(page, 1, 'L');
    await lsk(page, 2, 'R');
    await textOnScreen(page, 'CIITY3');
    await lsk(page, 1, 'L');
    await lsk(page, 4, 'R');
    await textOnScreen(page, 'DEDHD');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, 'TIPRE');

    await key(page, 'DEP ARR');
    await lsk(page, 1, 'R');
    await lsk(page, 2, 'R');
    await textOnScreen(page, 'CAMRN5');
    await lsk(page, 1, 'L');
    await lsk(page, 2, 'L');
    await lsk(page, 1, 'L');
    await lsk(page, 3, 'R');
    await textOnScreen(page, '04L HIQ');
    await textOnScreen(page, '110.90 MHZ');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, '31R RTH');
    await lsk(page, 6, 'L');
    await lsk(page, 5, 'R');
    await textOnScreen(page, 'ILS OR LOC RWY 04L');
    await lsk(page, 2, 'L');
    await key(page, 'EXEC');
    await page.waitForFunction(() => {
      const { active } = JSON.parse(localStorage.getItem('mcdu-v3'));
      return active?.sid === 'CIITY3' && active.star === 'CAMRN5' && active.arrRwy === '04L' &&
        active.app === 'ILS OR LOC RWY 04L';
    });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('dual CDU views and transactional POS SHIFT on the simulator controls', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await textOnScreen(page, 'GPS ONLY (SIM)');
    await textOnScreen(page, 'FMC1');
    await lsk(page, 6, 'R');
    await lsk(page, 4, 'L');
    await enter(page, 'N3534.0E13947.0', 2, 'L');
    await textOnScreen(page, 'EXEC TO APPLY');
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mcdu-v3')).corrections).length), 0);
    await key(page, 'EXEC');
    await textOnScreen(page, 'APPLIED');
    await textOnScreen(page, 'N3534.0');

    await page.locator('#cdu-source').selectOption('cdu2');
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await textOnScreen(page, 'FMC2');
    await page.locator('#source').selectOption({ label: 'BOTH ON L' });
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await textOnScreen(page, 'FMC1');

    await page.locator('#cdu-source').selectOption('cdu');
    await textOnScreen(page, 'POS SHIFT');
    await textOnScreen(page, 'APPLIED');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
