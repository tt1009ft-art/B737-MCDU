const { authenticate, enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, webkit, devices } = require('playwright');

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
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'MENU');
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

    // Stationary alignment; acceleration changes only the shared simulation clock.
    await page.locator('#sim-speed').fill('0');
    await page.getByRole('button', { name: 'APPLY' }).click();
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'OURAIRPORTS');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'A12');
    await enter(page, 'HND', 2, 'L');
    await textOnScreen(page, 'AIRPORT POSITION');
    await lsk(page, 2, 'R');
    await textOnScreen(page, 'N3533');
    await lsk(page, 5, 'R');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, 'ALIGNING');
    await textOnScreen(page, 'FMC POS / GPS');
    await page.getByText('Independent Fault Injection', { exact: true }).click();
    await page.locator('#fault-radio').check();
    await page.locator('#sim-gps').uncheck();
    await textOnScreen(page, 'FMC POS / NONE');
    await page.locator('#sim-rate').selectOption('120');
    await textOnScreen(page, 'FMC POS / IRS');
    await page.locator('#sim-rate').selectOption('1');
    await page.locator('#sim-speed').fill('250');
    await page.getByRole('button', { name: 'APPLY' }).click();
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
    await textOnScreen(page, 'NAV STATUS>');
    assert.match(await display(page).innerText(), /\d{2}:\d{2}Z/);
    await key(page, 'NEXT PAGE');
    assert.match(await display(page).innerText(), /[LR] \d+\.\d NM/);
    await page.getByText('Navigation Training Controls', { exact: true }).click();
    await page.locator('#nav-sequence').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).sim.sequence === 1);
    await key(page, 'FIX');
    await enter(page, 'RJTT', 1, 'L');
    await textOnScreen(page, 'RJTT');
    await textOnScreen(page, 'RADIAL / DIST');
    await enter(page, '090/20', 2, 'L');
    await textOnScreen(page, '090/20.0');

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
    await page.reload(); await enterSimulator(page);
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
    await textOnScreen(page, 'N2519.5');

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
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await lsk(page, 4, 'R');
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
    await lsk(page, 4, 'R');
    await textOnScreen(page, 'FMC1');
    await page.locator('#source').selectOption({ label: 'BOTH ON L' });
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await lsk(page, 4, 'R');
    await textOnScreen(page, 'FMC1');

    await page.locator('#cdu-source').selectOption('cdu');
    await textOnScreen(page, 'POS SHIFT');
    await textOnScreen(page, 'APPLIED');
    await key(page, 'INIT REF');
    await lsk(page, 1, 'R');
    await page.getByText('VNAV Training Controls', { exact: true }).click();
    await page.locator('#cdu-style').selectOption('INTERNATIONAL');
    await lsk(page, 5, 'R');
    await textOnScreen(page, 'FMC COMM');
    await lsk(page, 2, 'L');
    await textOnScreen(page, 'WINDS REQUEST');
    await lsk(page, 6, 'L');
    await textOnScreen(page, 'INIT/REF INDEX');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('D18-01/03: cold BITE, display-only MENU status, program/data flags and IDENT subpages', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      if (localStorage.getItem('mcdu-v3')) return;
      const utc = Date.UTC(2027, 0, 1, 12);
      localStorage.setItem('mcdu-v3', JSON.stringify({ clock: { wallTime: Date.now(), simulationTime: utc, rate: 1, paused: true } }));
    });
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'SELF TEST');
    await textOnScreen(page, 'MENU');
    await page.getByText('Internal Logic Monitor', { exact: true }).click();
    await page.waitForFunction(() => document.getElementById('state').textContent.includes('startupTests'));
    const startup = JSON.parse(await page.locator('#state').textContent()).startupTests;
    assert.equal(Object.keys(startup).length, 6);
    assert.equal(startup['MCDU Internal BITE'], 'PASS');

    await key(page, 'X');
    await lsk(page, 1, 'R');
    assert.equal(await page.locator('.cdu-scratchpad').textContent(), 'X');
    await key(page, 'CLR');
    await key(page, 'RTE'); // A mode key with no active FMC opens IDENT.
    await textOnScreen(page, '737-800');
    await textOnScreen(page, 'CFM56-7B');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, '2/2');
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'PERF DEFAULTS');
    await lsk(page, 6, 'L');
    await textOnScreen(page, '1/2');
    await key(page, 'NEXT PAGE');
    await key(page, 'PREV PAGE');
    await textOnScreen(page, 'OURAIRPORTS');
    await enter(page, 'SIPART', 5, 'L');
    await textOnScreen(page, 'SIPART NOT AVAILABLE');
    await key(page, 'CLR');

    await page.getByText('Independent Fault Injection', { exact: true }).click();
    for (const id of ['airframePin','enginePin','performanceDatabase','pinPerformanceMismatch']) {
      await page.locator('#fault-' + id).check();
      assert.doesNotMatch(await display(page).innerText(), /737-800|CFM56-7B/);
      await page.locator('#fault-' + id).uncheck();
    }
    await page.locator('#fault-navDatabase').check();
    assert.doesNotMatch(await display(page).innerText(), /OURAIRPORTS|^NAV DATA\n/m);
    await page.locator('#fault-navDatabase').uncheck();

    await page.locator('#ground').selectOption('air');
    await enter(page, 'SWAP', 3, 'R');
    await textOnScreen(page, 'DB SWAP INHIBITED');
    assert.match(await display(page).innerText(), /OURAIRPORTS/);
    await key(page, 'CLR');
    await page.locator('#ground').selectOption('ground');
    await lsk(page, 3, 'R');
    await textOnScreen(page, 'FAA 2612');
    await textOnScreen(page, 'NAV DATA OUT DATE');
    await page.locator('#cycle').click();
    await textOnScreen(page, 'MENU');
    await textOnScreen(page, 'NAV DATA OUT DATE');
    await key(page, 'CLR');
    await lsk(page, 1, 'L');
    await enter(page, 'SWAP', 3, 'R');
    await textOnScreen(page, 'OURAIRPORTS');

    await page.locator('#fault-fmc1Ofp').check();
    await textOnScreen(page, 'OP PROGRAM INVALID');
    await textOnScreen(page, 'MENU');
    assert.doesNotMatch(await display(page).innerText(), /<FMC/);
    assert.match(await page.locator('#warning').innerText(), /BOTH ON RIGHT/);
    await page.locator('#source').selectOption('BOTH ON R');
    await lsk(page, 1, 'L');
    await textOnScreen(page, 'SINGLE FMC OPERATION');
    await page.locator('#fault-cdu').check();
    assert.equal(await display(page).innerText(), '');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('D18-04/05: INDEX conditions, REF/GATE errors, GPS time, internal fallback and LAST POS', { timeout: 65000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await textOnScreen(page, 'SEL CONFIG>');
    await textOnScreen(page, 'MAINT>');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'MAINT INDEX');
    await key(page, 'INIT REF');
    for (const [speed, allowed] of [['19.9',true],['20',false],['35',false]]) {
      await page.locator('#sim-speed').fill(speed);
      await page.getByRole('button', { name: 'APPLY' }).click();
      assert.equal((await display(page).innerText()).includes('MAINT>'), allowed);
    }

    await page.locator('#ground').selectOption('air');
    assert.doesNotMatch(await display(page).innerText(), /SEL CONFIG>|MAINT>/);
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'NAV STATUS');
    await key(page, 'INIT REF');
    await textOnScreen(page, 'APPROACH REF');
    await lsk(page, 6, 'L');
    await page.locator('#ground').selectOption('ground');
    await lsk(page, 5, 'R');
    await textOnScreen(page, 'ACARS ON');
    await lsk(page, 1, 'L');
    await lsk(page, 6, 'L');
    assert.doesNotMatch(await display(page).innerText(), /ACARS>/);
    await lsk(page, 2, 'L');
    await enter(page, 'A12', 3, 'L');
    await textOnScreen(page, 'ENTER REF AIRPORT');
    await key(page, 'CLR');
    await key(page, 'DEL');
    await key(page, 'CLR');
    await enter(page, 'QQQQ', 2, 'L');
    await textOnScreen(page, 'AIRPORT NOT IN DB');
    await key(page, 'CLR');
    await key(page, 'DEL');
    await key(page, 'CLR');
    await enter(page, 'HND', 2, 'L');
    await textOnScreen(page, 'N3533.0E13947.2');
    await enter(page, 'A12', 3, 'L');
    await textOnScreen(page, 'GATE NOT IN DB');
    await key(page, 'CLR');
    await key(page, 'DEL');
    await key(page, 'CLR');

    await textOnScreen(page, 'TIME / GPS');
    await enter(page, '1530', 5, 'L');
    await textOnScreen(page, 'CLOCK SET INHIBITED');
    await key(page, 'CLR');
    await page.locator('#sim-gps').uncheck();
    await textOnScreen(page, 'TIME / INTERNAL');
    await lsk(page, 5, 'L');
    await textOnScreen(page, '15:30Z');
    await page.locator('#sim-gps').check();
    await textOnScreen(page, 'TIME / GPS');
    await page.locator('#cycle').click();
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'LAST POS');
    assert.ok(await page.evaluate(() => !!JSON.parse(localStorage.getItem('mcdu-v3')).pos.last));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function servePwaUpgrade(t) {
  const fs = require('node:fs/promises');
  const http = require('node:http');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const worker = await fs.readFile(path.join(root, 'sw.js'), 'utf8');
  const appVersion = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8')).version;
  const previousVersion = '0.0.1';
  let release = 'before';
  let disconnected = false;
  const server = http.createServer(async (req, res) => {
    if (disconnected) {
      res.destroy();
      return;
    }
    const pathname = new URL(req.url, 'http://localhost').pathname;
    try {
      if (pathname === '/probe') {
        res.setHeader('Content-Type', 'text/html');
        res.end('<title>PWA update observer</title>');
        return;
      }
      const file = pathname === '/simulator/' ? 'index.html' : pathname.slice('/simulator/'.length);
      const filename = path.resolve(root, file);
      if (!pathname.startsWith('/simulator/') || !filename.startsWith(root + path.sep)) {
        res.writeHead(404).end();
        return;
      }
      const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif' };
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      if (file === 'sw.js') {
        res.end(release === 'before' ? worker.replace(appVersion, previousVersion) : worker);
      } else {
        const contents = await fs.readFile(filename);
        if (file === 'index.html' || file === 'manifest.json') {
          const versioned = release === 'before' ? contents.toString().replaceAll(appVersion, previousVersion) : contents.toString();
          res.end(versioned.replace('<html lang="ja">', `<html lang="ja" data-release="${release}">`));
        } else if (file === 'app.js') {
          res.end(`window.fixtureAppRelease = ${JSON.stringify(release)};\n${contents}`);
        } else {
          res.end(contents);
        }
      }
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  t.after(() => server.close());
  return {
    origin: 'http://127.0.0.1:' + server.address().port, appVersion, previousVersion,
    publish() { release = 'after'; },
    setDisconnected(value) { disconnected = value; }
  };
}

test('PWA upgrade keeps each open page on one release and goes offline with the new cache', { timeout: 55000 }, async t => {
  const { origin, appVersion, previousVersion, publish, setDisconnected } = await servePwaUpgrade(t);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(origin + '/simulator/'); await enterSimulator(page);
  await textOnScreen(page, 'MENU');
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  async function expectRelease(tab, expected) {
    assert.deepEqual(await tab.evaluate(() => [document.documentElement.dataset.release, window.fixtureAppRelease]),
      [expected, expected]);
  }
  await expectRelease(page, 'before');
  await lsk(page, 1, 'L');
  await key(page, 'RTE');
  await enter(page, 'HND', 1, 'L');

  publish();
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed');
  await page.reload(); await enterSimulator(page);
  await textOnScreen(page, 'MENU');
  await expectRelease(page, 'before');

  // The observer is outside the worker scope, so the old worker has no clients when
  // the simulator tab closes. The same browser context retains the cache and user data.
  const observer = await context.newPage();
  await observer.goto(origin + '/probe');
  await observer.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration(new URL('/simulator/', location.href));
    window.fixturePreviousWorker = registration.active;
  });
  await page.close();
  await observer.waitForFunction(async ({ appVersion, previousVersion }) => {
    const registration = await navigator.serviceWorker.getRegistration(new URL('/simulator/', location.href));
    if (registration?.active?.state !== 'activated' || registration.waiting ||
        window.fixturePreviousWorker.state !== 'redundant' || registration.active === window.fixturePreviousWorker) return false;
    const names = await caches.keys();
    const current = names.find(name => name.endsWith(':' + appVersion));
    if (!current || names.some(name => name.endsWith(':' + previousVersion))) return false;
    const cache = await caches.open(current);
    const html = await cache.match(new URL('index.html', registration.scope));
    const script = await cache.match(new URL('app.js', registration.scope));
    return (await html?.text())?.includes('data-release="after"') &&
      (await script?.text())?.startsWith('window.fixtureAppRelease = "after"');
  }, { appVersion, previousVersion });
  setDisconnected(true);
  const updated = await context.newPage();
  // A fresh launch URL also exercises the worker's scope-to-index mapping without reusing the prior document.
  await updated.goto(origin + '/simulator/?launch=after'); await enterSimulator(updated);
  await textOnScreen(updated, 'MENU');
  await updated.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // Chromium may retain a whole previous navigation snapshot in its renderer during worker activation.
  // Never accept a mixed HTML/script version; verify a single offline reload under the activated worker.
  const firstRelease=await updated.evaluate(()=>[document.documentElement.dataset.release,window.fixtureAppRelease]);
  assert.equal(firstRelease[0],firstRelease[1]);
  if(firstRelease[0]==='before'){
    await updated.reload(); await enterSimulator(updated);
    await textOnScreen(updated,'MENU');
    await updated.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  }
  await expectRelease(updated, 'after');
  await lsk(updated, 1, 'L');
  await key(updated, 'RTE');
  await textOnScreen(updated, 'RJTT / HND');
});

for (const [name, browserType, launchOptions, mobileDevice] of [
  ['Chromium', chromium, { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] }, 'Pixel 5'],
  ['WebKit', webkit, {}, 'iPhone 13 Mini']
]) {
  test(`PWA cover update checks the network and activates the new version in one tap (${name})`, {
    timeout: 55000, skip: name === 'WebKit' && !process.env.MCDU_TEST_WEBKIT
  }, async t => {
    const { origin, appVersion, previousVersion, publish, setDisconnected } = await servePwaUpgrade(t);
    const browser = await browserType.launch(launchOptions);
    t.after(() => browser.close());
    const { defaultBrowserType, ...device } = devices[mobileDevice];
    const context = await browser.newContext(device);
    const page = await context.newPage();
    await page.goto(origin + '/simulator/');
    const control = page.locator('#cover-update');
    await page.waitForFunction(() => document.querySelector('#training-cache-status').dataset.ready === 'true');
    assert.match(await control.innerText(), new RegExp('Ver\\.' + previousVersion.replaceAll('.', '\\.')));
    const masthead = await page.locator('.cover-masthead').boundingBox();
    const button = await control.boundingBox();
    assert.ok(button.height >= 44 && button.width >= 44);
    assert.ok(Math.abs(button.x + button.width - masthead.x - masthead.width) < 1);

    await page.evaluate(() => localStorage.setItem('pwa-update-history-fixture', 'kept'));
    setDisconnected(true);
    await control.tap();
    await page.waitForFunction(() => document.querySelector('#training-toast').textContent.includes('更新を確認できませんでした'));
    assert.equal(await control.isEnabled(), true);
    assert.equal(await page.locator('#training-cover').isVisible(), true);
    assert.equal(await page.locator('html').getAttribute('data-release'), 'before');

    setDisconnected(false);
    publish();
    await control.tap();
    await page.waitForFunction(version => {
      return document.documentElement.dataset.release === 'after' &&
        document.querySelector('#cover-update')?.textContent.includes('Ver.' + version) &&
        document.querySelector('#training-cache-status').dataset.ready === 'true';
    }, appVersion);
    assert.equal(await page.locator('#training-cover').isVisible(), true);
    assert.equal(await page.locator('#training-menu').isVisible(), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('pwa-update-history-fixture')), 'kept');

    // The same button reloads the current version without requiring a second action.
    await Promise.all([page.waitForEvent('load'), control.tap()]);
    assert.equal(await page.locator('html').getAttribute('data-release'), 'after');
  });
}

test('PWA update page can still apply a release from an already-open old version', { timeout: 50000 }, async t => {
  const { origin, appVersion, publish } = await servePwaUpgrade(t);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const cover = await context.newPage();
  await cover.goto(origin + '/simulator/');
  await cover.waitForFunction(() => document.querySelector('#training-cache-status').dataset.ready === 'true');
  publish();
  const updater = await context.newPage();
  await updater.goto(origin + '/simulator/update.html');
  await updater.locator('#update').click();
  await updater.locator('#open').waitFor({ state: 'visible' });
  assert.equal(await updater.locator('#status').innerText(), 'Ver.' + appVersion + ' に更新しました。');
  await updater.locator('#open').click();
  await authenticate(updater);
  await updater.locator('#training-menu').waitFor({ state: 'visible' });
  assert.equal(await updater.locator('html').getAttribute('data-release'), 'after');
});

test('PERF INIT and PERF LIMITS use shared weight state, phase bounds and local PERF uplink', { timeout: 65000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await key(page, 'INIT REF');
    await lsk(page, 3, 'L');
    await textOnScreen(page, 'PLAN/FUEL KG');
    await enter(page, '60.0', 3, 'L');
    await textOnScreen(page, '65.0/---');
    await enter(page, '6.2', 2, 'L');
    await textOnScreen(page, '66.2/---');
    await page.getByText('Performance Training Controls', { exact: true }).click();
    await page.locator('#perf-engine-start').click();
    await textOnScreen(page, '65.0/---');
    await enter(page, '68.0/24', 1, 'L');
    await textOnScreen(page, '68.0/24');
    await textOnScreen(page, '63.0');
    await page.locator('#perf-unit').selectOption('LB');
    await textOnScreen(page, '149.9/24');
    await page.locator('#perf-unit').selectOption('KG');
    await textOnScreen(page, '68.0/24');
    await enter(page, 'FL350', 1, 'R');
    await textOnScreen(page, '35000');
    await key(page, '+/-');
    await enter(page, '22F', 3, 'R');
    await textOnScreen(page, '-30');

    await lsk(page, 5, 'R');
    await page.locator('#perf-payload').fill(JSON.stringify({ costIndex: 25, reserveFuelWeightKg: 2000 }));
    await page.locator('#perf-receive').click();
    await textOnScreen(page, '<LOAD');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mcdu-v3')).perf.costIndex), null);
    await lsk(page, 6, 'L');
    await textOnScreen(page, '25');
    await key(page, 'NEXT PAGE');
    await textOnScreen(page, 'PERF LIMITS');
    await enter(page, '5', 1, 'L');
    await enter(page, '200', 2, 'L');
    await enter(page, '199', 2, 'R');
    await textOnScreen(page, 'MIN SPD ABOVE MAX');
    await key(page, 'CLR');
    await key(page, 'DEL');
    await key(page, 'CLR');
    await enter(page, '250', 2, 'R');
    await lsk(page, 5, 'L');
    assert.match(await page.locator('#perf-acars-state').innerText(), /RECORDED LOCALLY/);
    await key(page, 'PREV PAGE');
    await textOnScreen(page, 'PERF INIT');

    await key(page, 'CLB');
    await textOnScreen(page, '35000');
    await enter(page, '240', 2, 'L');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mcdu-v3')).sim.speed), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('N1 LIMIT and TAKEOFF REF keep actual controls separate and confirm, reject and stale local results', { timeout: 85000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url); await enterSimulator(page);
    await textOnScreen(page, 'MENU');
    await lsk(page, 1, 'L');
    await key(page, 'RTE');
    await enter(page, 'HND', 1, 'L');
    await enter(page, 'JFK', 1, 'R');
    await enter(page, '04', 2, 'L');
    await lsk(page, 6, 'R');
    await key(page, 'EXEC');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'PERF INIT');
    await enter(page, '67', 1, 'L');

    await key(page, 'N1 LIMIT');
    await textOnScreen(page, '<TO ACT');
    assert.doesNotMatch(await display(page).innerText(), /TO-B/);
    await page.getByText('Performance Training Controls', { exact: true }).click();
    await page.locator('#perf-bump').check();
    await textOnScreen(page, '<TO-B');
    await lsk(page, 3, 'L');
    await textOnScreen(page, '<TO-1 ACT');
    await lsk(page, 4, 'L');
    await textOnScreen(page, '<TO-2 ACT');
    await lsk(page, 2, 'L');
    await lsk(page, 3, 'R');
    await textOnScreen(page, 'CLB-1 SEL');
    await page.locator('#perf-n1l').fill('65');
    await page.locator('#perf-n1l').press('Tab');
    await page.locator('#perf-n1-value').fill('96');
    await page.locator('#perf-save-n1').click();
    await textOnScreen(page, '96.0');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mcdu-v3')).aircraftInputs.actualEngine1N1), 65);

    await page.locator('#ground').selectOption('air');
    await textOnScreen(page, '<AUTO ACT');
    for (const [row, mode] of [[2,'GA'],[3,'CON'],[4,'CLB'],[5,'CRZ']]) {
      await lsk(page, row, 'L');
      await textOnScreen(page, '<' + mode + ' SEL');
    }
    await page.locator('#ground').selectOption('ground');
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'TAKEOFF REF');
    await textOnScreen(page, '□□');
    await enter(page, '3', 1, 'L');
    await textOnScreen(page, 'INVALID ENTRY');
    await key(page, 'CLR');
    await key(page, 'DEL');
    await key(page, 'CLR');
    await enter(page, '5', 1, 'L');
    await enter(page, '24', 3, 'L');
    await page.locator('#perf-payload').fill('{"v1":121,"vr":125,"v2":130,"trim":5.0}');
    await page.locator('#perf-stage').click();
    await textOnScreen(page, '125');
    assert.ok(await page.locator('.perf-candidate').filter({ hasText: '125' }).count());
    await lsk(page, 2, 'R');
    assert.equal(await page.locator('.perf-candidate').filter({ hasText: '125' }).count(), 0);
    assert.ok(await page.locator('.perf-candidate').filter({ hasText: '121' }).count());
    assert.match(await page.locator('#perf-display').innerText(), /V1\/VR\/V2 ---\/125\/---/);
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'QRH ON');
    assert.doesNotMatch(await display(page).innerText(), /125/);
    await lsk(page, 6, 'R');
    await textOnScreen(page, 'QRH OFF');
    await textOnScreen(page, '125');

    await key(page, 'NEXT PAGE');
    await textOnScreen(page, '2/2');
    await textOnScreen(page, '/035');
    await enter(page, '400', 4, 'L');
    await enter(page, '9999', 4, 'R');
    await enter(page, 'U0.5', 2, 'L');
    await textOnScreen(page, 'U0.5/035');
    await enter(page, '45/20C', 2, 'R');
    await textOnScreen(page, '45/20');

    await key(page, 'PREV PAGE');
    await textOnScreen(page, 'STALE');
    assert.match(await display(page).innerText(), /67.0\/67.0/);
    await lsk(page, 4, 'L');
    assert.doesNotMatch(await display(page).innerText(), /ACCEPT>/);
    await lsk(page, 5, 'R');
    await page.locator('#perf-uplink-kind').selectOption('takeoff');
    await page.locator('#perf-payload').fill('{"v1":124,"vr":128,"v2":132,"towKg":67000}');
    await page.locator('#perf-receive').click();
    await textOnScreen(page, 'ACCEPT>');
    await lsk(page, 4, 'L');
    assert.match(await page.locator('#perf-acars-state').innerText(), /TAKEOFF REJECTED/);
    await lsk(page, 4, 'L');
    await page.locator('#perf-receive').click();
    await lsk(page, 5, 'R');
    assert.match(await page.locator('#perf-display').innerText(), /124\/128\/132/);
    await lsk(page, 4, 'L');
    await page.locator('#perf-receive').click();
    await enter(page, '10', 1, 'L');
    await textOnScreen(page, 'UPLINK STALE');
    assert.doesNotMatch(await display(page).innerText(), /ACCEPT>/);
    await lsk(page, 4, 'L');
    assert.match(await page.locator('#perf-acars-state').innerText(), /TAKEOFF REJECTED/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
