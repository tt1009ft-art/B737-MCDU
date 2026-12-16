const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, devices, webkit } = require('playwright');
const origin = process.env.MCDU_TEST_URL || 'http://localhost:3000/';

const unit = page => page.locator('#unit');
const display = page => page.locator('#display');
const text = (page, string) => page.waitForFunction(value => document.querySelector('#display').textContent.includes(value), string, { timeout: 10000 });
const title = (page, value) => page.waitForFunction(expected =>
  document.querySelector('#display .cdu-title span')?.textContent === expected, value, { timeout: 10000 });
const key = (page, name) => unit(page).getByRole('button', { name, exact: true }).tap();
const lsk = (page, address) => key(page, 'LSK ' + address);
const store = page => page.evaluate(() => JSON.parse(localStorage.getItem('mcdu-v3')));
const scratch = page => display(page).locator('.cdu-scratchpad').textContent();
const panel = page => page.locator('#acars-training > summary').click();
const selectUplink = async (page, kind) => {
  await page.locator('#acars-inject-kind').selectOption(kind);
  await page.locator('#acars-inject').click();
};
async function fixture(t, options = {}) {
  const engine = options.engine || chromium;
  const sandbox = engine === chromium ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {};
  const browser = await engine.launch(sandbox);
  t.after(() => browser.close());
  const { defaultBrowserType, ...device } = devices[options.device || 'iPad Mini'];
  const context = await browser.newContext({ ...device, serviceWorkers: options.offline ? 'allow' : 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.addInitScript(mockAtis => {
    if (localStorage.getItem('mcdu-v3')) return;
    const now = Date.UTC(2026, 11, 10, 23, 40);
    localStorage.setItem('mcdu-v3', JSON.stringify({
      atisMockTraining: mockAtis, cduStyle: 'INTERNATIONAL', clock: { wallTime: Date.now(), simulationTime: now, rate: 1, paused: true },
      active: { origin: 'RJTT', dest: 'RJOO', flt: '0123', legs: [{ name: 'RJBB', via: 'DIRECT' }] },
      perf: { gw: '68.0', ci: '55', alt: 'FL250' },
      sim: { lat: 35.55, lon: 139.78, alt: 25000, at: now, speed: 240, heading: 270 },
      perfAcars: { link: { training: { delay: 400 } } }
    }));
  }, options.mockAtis === true);
  await page.goto(origin); await enterSimulator(page);
  await title(page, 'MENU');
  return { page, context };
}

async function geometry(page, baseline) {
  const sizes = await page.evaluate(() => {
    const data = [...document.querySelectorAll('#display .cdu-data')];
    const keys = [...document.querySelectorAll('#l button'), ...document.querySelectorAll('#r button')];
    const mid = element => { const r = element.getBoundingClientRect(); return r.y + r.height / 2; };
    const styles = getComputedStyle(data[0]);
    return { font: styles.fontFamily, color: styles.color, rows: document.querySelector('#display').children.length,
      scratchIsLast: document.querySelector('#display').lastElementChild.matches('.cdu-scratchpad'),
      delta: Math.max(...keys.map((button, i) => Math.abs(mid(button) - mid(data[i % 6])))),
      bodyFit: document.documentElement.scrollWidth <= innerWidth };
  });
  assert.equal(sizes.rows, 14);
  assert.equal(sizes.scratchIsLast, true);
  assert.ok(sizes.delta <= 1);
  assert.equal(sizes.bodyFit, true);
  if (baseline) assert.deepEqual([sizes.font, sizes.color], [baseline.font, baseline.color]);
  return sizes;
}

test('ACARS AOC uses shared CDU geometry; Initialize, print, company acceptance and held FMC recover offline', { timeout: 95000 }, async t => {
  const { page, context } = await fixture(t, { offline: true });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await lsk(page, '1L');
  await key(page, 'RTE');
  const baseline = await geometry(page);
  await key(page, 'X');
  await key(page, 'MENU');
  await lsk(page, '2L');
  await lsk(page, '1L');
  await text(page, 'ACARS MENU');
  await key(page, 'NEXT PAGE');
  await text(page, '2/3');
  await key(page, 'NEXT PAGE');
  await text(page, '3/3');
  await key(page, 'PREV PAGE');
  await key(page, 'PREV PAGE');
  await lsk(page, '1L');
  await text(page, 'INITIALIZE');
  assert.equal(await scratch(page), '');
  await geometry(page, baseline);
  await lsk(page, '4L');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).perfAcars.link.flight.initialized === true);
  await text(page, 'VHF COMM');
  await text(page, 'ACKD');
  assert.equal((await store(page)).perfAcars.link.flight.flight, '0123');
  await panel(page);
  await page.getByText('Virtual Printer', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#acars-printer').textContent.includes('INITIALIZATION'));
  await selectUplink(page, 'FLT PLAN');
  await text(page, 'F-PLAN ACK RQRD');
  await lsk(page, '6R');
  await text(page, 'LOG NO');
  await lsk(page, '1R');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('mcdu-v3')).perfAcars.link.inactive.some(a=>a.code==='SELECT LOG NO'));
  // The earlier INIT/UTC advisories have higher priority; wait for their simulated timeout.
  await page.waitForFunction(()=>document.querySelector('#display').textContent.includes('SELECT LOG NO'),null,{timeout:15000});
  await lsk(page, '1L');
  await lsk(page, '1R');
  assert.ok((await store(page)).perfAcars.link.rx.some(message => message.title === 'FLT PLAN' && message.crewAcknowledged));
  assert.equal((await store(page)).active.dest, 'RJOO');
  await key(page, 'RTE');
  assert.equal(await scratch(page), 'X');
  await key(page, 'CLR');
  await context.setOffline(true);
  await page.reload(); await enterSimulator(page);
  await title(page, 'MENU');
  await lsk(page, '2L');
  await lsk(page, '1L');
  await lsk(page, '1L');
  await text(page, 'RJTT');
  assert.equal((await store(page)).active.flt, '0123');
});

test('ACARS ATS tracks each ATIS page and prints after reading; phone layout and link failures are isolated', { timeout: 90000 }, async t => {
  const { page } = await fixture(t, { device: 'iPhone 13', mockAtis: true });
  const baseline = await geometry(page);
  await lsk(page, '2L');
  await lsk(page, '1R');
  await lsk(page, '1L');
  await text(page, 'DEPARTURE ATIS');
  await lsk(page, '5L');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).perfAcars.link.rx.some(item => item.atis));
  await lsk(page, '6R');
  await text(page, 'OPEN');
  assert.ok((await store(page)).perfAcars.link.rx.find(message => message.atis).pagesSeen.includes(0));
  const pages = Number((await display(page).locator('.cdu-title span').nth(1).textContent()).split('/')[1]);
  assert.ok(pages > 1);
  for (let i = 2; i <= pages; i++) {
    await key(page, 'NEXT PAGE');
    await text(page, i < pages ? 'OPEN' : 'VIEWED');
  }
  await lsk(page, '5R');
  await page.setViewportSize({ width: 844, height: 390 });
  await geometry(page, baseline);
  await panel(page);
  await page.locator('#acars-vhf').uncheck();
  await page.locator('#acars-voice').check();
  await page.locator('#acars-scenario-kind').selectOption('failure');
  await page.locator('#acars-scenario').click();
  await text(page, 'VOX MODE');
  await page.locator('#acars-voice').uncheck();
  await text(page, 'NO COMM');
  await key(page, 'RTE');
  await key(page, 'RTE');
  await text(page, 'DATALINK');
  await page.locator('#acars-mu').uncheck();
  await text(page, 'FAIL');
  assert.equal((await store(page)).active.dest, 'RJOO');
});

test('long DEL rolls back only the loaded route, ACTIVATE and EXEC commit, and ND uses the committed route', { timeout: 90000 }, async t => {
  const { page } = await fixture(t);
  await lsk(page, '1L');
  await key(page, 'RTE');
  await panel(page);
  await selectUplink(page, 'FMC FLT PLAN');
  await text(page, 'LOAD>');
  await lsk(page, '6R');
  await text(page, 'ACTIVATE>');
  assert.equal((await store(page)).active.dest, 'RJOO');
  assert.equal((await store(page)).draft.dest, 'RJFF');
  assert.equal(await page.locator('#execbar').evaluate(el => el.classList.contains('on')), false);
  const del = await unit(page).getByRole('button', { name: 'DEL', exact: true }).boundingBox();
  await page.mouse.move(del.x + del.width / 2, del.y + del.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).draft === null);
  await page.mouse.up();
  await text(page, 'LOAD>');
  await lsk(page, '6R');
  await lsk(page, '6R');
  assert.equal(await page.locator('#execbar').evaluate(el => el.classList.contains('on')), true);
  await key(page, 'EXEC');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).active.dest === 'RJFF');
  await page.locator('#show-nd').click();
  await page.waitForFunction(() => document.querySelector('#nd-svg').dataset.revision === '1');
  assert.equal(await page.locator('#nd-svg [data-layer="modified-route"] path').count(), 0);
});

test('WebKit uses the existing monochrome CDU for local ACARS requests at Split View width',
  { skip: !process.env.MCDU_TEST_WEBKIT && 'MCDU_TEST_WEBKIT is unset', timeout: 55000 }, async t => {
    const { page } = await fixture(t, { engine: webkit });
    await page.setViewportSize({ width: 375, height: 900 });
    const baseline = await geometry(page);
    await lsk(page, '2L');
    await lsk(page, '1L');
    await lsk(page, '1L');
    await lsk(page, '4L');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mcdu-v3')).perfAcars.link.flight.initialized === true);
    await geometry(page, baseline);
    await text(page, 'VHF COMM');
    await text(page, 'ACKD');
  });

test('FREE TEXT keeps all 24 characters visible and edits the 21st line without changing the CDU', { timeout: 40000 }, async t => {
  const { page } = await fixture(t, { device: 'iPhone 13' });
  const baseline = await geometry(page);
  await lsk(page, '2L');
  await lsk(page, '1L');
  await lsk(page, '5L');
  await text(page, 'FREE TEXT');
  const full = 'ABCDEFGHIJKLMNOPQRSTUVWX';
  await page.evaluate(value => {
    for (const char of value) [...document.querySelectorAll('#a button')].find(button => button.textContent === char).click();
  }, full);
  await lsk(page, '3L');
  assert.equal(await display(page).locator('.cdu-data').nth(2).locator('span').first().textContent(), full);
  assert.equal(await display(page).locator('.cdu-data').nth(2).locator('span').first().evaluate(element =>
    element.scrollWidth <= element.clientWidth + 1), true);
  for (let i = 1; i < 11; i++) await key(page, 'NEXT PAGE');
  await text(page, 'MSG LINE 21');
  await key(page, 'Z');
  await lsk(page, '3L');
  await lsk(page, '1L');
  await lsk(page, '5R');
  const message = (await store(page)).perfAcars.link.tx.at(-1);
  assert.equal(message.payload.lines.length, 21);
  assert.equal(message.payload.lines[0], full);
  assert.equal(message.payload.lines[20], 'Z');
  await geometry(page, baseline);
});
