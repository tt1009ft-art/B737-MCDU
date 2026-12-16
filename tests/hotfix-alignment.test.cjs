const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const { chromium, devices, webkit } = require('playwright');
const registry = require('../systems/page-registry.js');
const pageSpec = require('../config/cdu-page-spec.json');
const defaultVerticalViews = new Set(['CLB#ECON','CRZ#ECON','DES#PATH','VERT MODES#CRZ']);
const verticalVariants = Object.keys(pageSpec.pages).filter(name =>
  /^(CLB|CRZ|DES|VERT MODES)#/.test(name) && !defaultVerticalViews.has(name));

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const key = (page, name) => page.locator('#unit').getByRole('button', { name, exact: true }).tap();
const scratch = page => page.locator('.cdu-scratchpad');
const title = (page, text) => page.waitForFunction(expected =>
  document.querySelector('.cdu-title span')?.textContent === expected, text);

async function measure(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.evaluate(() => {
    const screen = document.querySelector('.cdu-display-grid');
    const rect = node => node.getBoundingClientRect();
    const center = node => rect(node).top + rect(node).height / 2;
    const data = [...screen.querySelectorAll('.cdu-data')];
    const title = screen.querySelector('.cdu-title');
    const number = title.lastElementChild;
    const scratch = screen.querySelector('.cdu-scratchpad');
    return {
      rows: [...screen.children].map(node => [rect(node).top, rect(node).height]),
      display: [rect(screen).top, rect(screen).height],
      title: [rect(title).top, rect(title).left],
      number: [rect(number).top, rect(number).right],
      scratch: [rect(scratch).top, rect(scratch).height],
      errors: ['l', 'r'].flatMap(side => [...document.querySelectorAll('#' + side + ' button')]
        .map((button, i) => center(button) - center(data[i]))),
      overlaps: [...screen.querySelectorAll('.cdu-title,.cdu-label,.cdu-data')]
        .map(row => rect(row.firstElementChild).right - rect(row.lastElementChild).left),
      overflow: screen.scrollWidth - screen.clientWidth
    };
  });
}

function close(actual, expected, name) {
  assert.ok(Math.abs(actual - expected) <= 1, `${name}: ${actual} vs ${expected} CSS px`);
}

function verifyGeometry(actual, reference, name) {
  assert.equal(actual.rows.length, 14, name);
  assert.equal(actual.errors.length, 12, name);
  for (const [index, error] of actual.errors.entries()) {
    close(error, 0, `${name} LSK ${index % 6 + 1}${index < 6 ? 'L' : 'R'}`);
  }
  const [top, height] = actual.rows[0];
  for (const [index, row] of actual.rows.entries()) {
    close(row[0], top + index * height, `${name} row ${index + 1} top`);
    close(row[1], height, `${name} row ${index + 1} height`);
  }
  for (const part of ['display', 'title', 'number', 'scratch']) {
    actual[part].forEach((value, index) => close(value, reference[part][index], `${name} ${part} ${index}`));
  }
  assert.ok(actual.overlaps.every(overlap => overlap <= 1), `${name} left/right text overlaps`);
  assert.ok(actual.overflow <= 1, `${name} horizontal display overflow`);
}

async function registerGeometrySuite(browser, t) {
  const context = await browser.newContext({ ...ipad, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const app = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const entry = '  on(true);';
  assert.ok(app.includes(entry), 'test harness insertion point');
  // Select registered views using the real renderer and real pagination, including pages
  // whose normal access depends on a populated route or a maintenance condition.
  await page.route('**/app.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: app.replace(entry, `
  window.geometryFixture = {
    open(page) {
      Object.assign(cdu(), {page, catalog: 0, route: 0, leg: 0});
      draw(false);
      return pageNumber(cdu(), view(readSystem()));
    },
    next() {
      changePage(1);
      draw(false);
      return pageNumber(cdu(), view(readSystem()));
    },
    showVerticalVariant(variant) {
      const [page, mode] = variant.split('#');
      db.perf.cruiseAltitudeFt = 35000;
      db.verticalPlan = verticalPerf.initial();
      if (page === 'VERT MODES') {
        cdu().verticalPage = mode;
      } else if (mode === 'CRZ') {
        db.verticalPlan.requestedCruiseAltitudeFt = page === 'CLB' ? 37000 : 33000;
      } else if (mode === 'PATH' || mode === 'SPD') {
        db.verticalPlan.descentStrategy = mode;
      } else {
        db.verticalPlan.manual[page] = { ias: 255, mach: null };
        verticalPerf.setMode(db.verticalPlan, page, mode);
      }
      this.open(page);
      return view(readSystem()).variant;
    },
    resetVerticalFixture() {
      cdu().verticalPage = 'CRZ';
      db.verticalPlan = verticalPerf.initial();
      db.perf.cruiseAltitudeFt = null;
    },
    overflow() {
      cdu().page = 'MENU';
      renderDisplay('LONG TITLE '.repeat(8), '15/15', {
        '1L': {visible: true, cell: T('VERY LONG LEFT LABEL '.repeat(8), 'LONG LEFT DATA '.repeat(8))},
        '1R': {visible: true, cell: T('VERY LONG RIGHT LABEL '.repeat(8), 'LONG RIGHT DATA '.repeat(8))}
      }, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, 24));
    }
  };
${entry}`)
  }));
  await page.addInitScript(() => {
    localStorage.setItem('mcdu-v3', JSON.stringify({
      active: {
        origin: 'KSFO', dest: 'KJFK', sid: 'CIITY3', star: 'CAMRN5',
        legs: ['RJTT', 'KLAX', 'RJAA', 'KDEN', 'KSEA', 'KBOS', 'KMIA', 'KLAS', 'YSSY', 'EGLL', 'LFPG']
          .map(name => ({ name }))
      },
      logs: Array.from({ length: 17 }, (_, i) => `2026-12-10T00:00:00.000Z GEOMETRY FIXTURE ${i}`)
    }));
  });
  await page.goto(url); await enterSimulator(page);
  await title(page, 'SELF TEST');
  const boot = await measure(page);
  await title(page, 'MENU');
  verifyGeometry(boot, await measure(page), 'SELF TEST');

  for (const [name, width, height] of [
    ['iPad portrait', 768, 1024],
    ['iPad landscape', 1024, 768],
    ['iPad split view', 375, 900],
    ['narrow split view', 320, 900]
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.geometryFixture.open('MENU'));
    const reference = await measure(page);
    let views = 0;
    for (const id of Object.keys(registry.definitions)) {
      let indicator = await page.evaluate(id => window.geometryFixture.open(id), id);
      let [index, length] = indicator.split('/').map(Number);
      do {
        assert.equal(indicator, `${index}/${length}`, id);
        verifyGeometry(await measure(page), reference, `${name} ${id} ${indicator}`);
        views += 1;
        if (index === length) break;
        indicator = await page.evaluate(() => window.geometryFixture.next());
        index += 1;
      } while (index <= length);
    }
    for (const variant of verticalVariants) {
      assert.equal(await page.evaluate(name => window.geometryFixture.showVerticalVariant(name), variant), variant);
      verifyGeometry(await measure(page), reference, `${name} ${variant}`);
      views += 1;
    }
    await page.evaluate(() => window.geometryFixture.resetVerticalFixture());
    await page.evaluate(() => window.geometryFixture.overflow());
    verifyGeometry(await measure(page), reference, name + ' long text');
    assert.ok(await scratch(page).evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().width <= node.clientWidth + 1;
    }), `${name}: all 24 scratchpad characters fit`);
    t.diagnostic(`${name} ${width}×${height}: ${Object.keys(registry.definitions).length} registered pages, ${views} views`);
  }
  assert.deepEqual(errors, []);
  await context.close();

  const desktop = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(url); await enterSimulator(desktopPage);
  await title(desktopPage, 'MENU');
  const desktopMenu = await measure(desktopPage);
  await desktopPage.getByRole('button', { name: 'LSK 1L', exact: true }).click();
  await title(desktopPage, 'IDENT');
  verifyGeometry(await measure(desktopPage), desktopMenu, 'Desktop IDENT');
  await desktop.close();
}

test('HOTFIX-001 Chromium geometry across all pages, pagination and viewport changes', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  await registerGeometrySuite(browser, t);
});

test('HOTFIX-001 WebKit geometry across all pages, pagination and viewport changes',
  { skip: !process.env.MCDU_TEST_WEBKIT && 'MCDU_TEST_WEBKIT is unset', timeout: 320000 }, async t => {
    const browser = await webkit.launch();
    t.after(() => browser.close());
    await registerGeometrySuite(browser, t);
  });

test('HOTFIX-001 scratchpad and key positions survive real touch entries and system transitions', { timeout: 45000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(url); await enterSimulator(page);
  await title(page, 'MENU');
  const reference = await measure(page);
  async function check(name, expected) {
    if (expected !== undefined) assert.equal(await scratch(page).textContent(), expected);
    await page.evaluate(() => window.scrollTo(0, 0));
    verifyGeometry(await measure(page), reference, name);
  }
  async function type(value) {
    for (const letter of value) await key(page, letter);
  }

  const heldKey = await page.getByRole('button', { name: 'LSK 6R', exact: true }).boundingBox();
  await page.mouse.move(heldKey.x + heldKey.width / 2, heldKey.y + heldKey.height / 2);
  await page.mouse.down();
  await check('LSK held down');
  await page.mouse.up();
  await key(page, 'LSK 1L');
  await title(page, 'IDENT');
  await key(page, 'DEL');
  await key(page, 'CLR');
  await check('empty scratchpad and CLR', '');
  await type('123');
  await check('numeric input', '123');
  await key(page, 'DEL');
  await check('DEL', 'DELETE');
  await key(page, 'CLR');
  await type('HND');
  await check('alphabetic input', 'HND');
  await key(page, 'DEL');
  await key(page, 'CLR');
  await type('N3533.0E13947.2');
  await check('coordinates', 'N3533.0E13947.2');
  await key(page, 'DEL');
  await key(page, 'CLR');

  await key(page, 'LSK 6R');
  await title(page, 'POS INIT');
  await type('QQQQ');
  await key(page, 'LSK 2L');
  await check('airport validation message', 'AIRPORT NOT IN DB');
  await key(page, 'CLR');
  await key(page, 'DEL');
  await key(page, 'CLR');

  await key(page, 'RTE');
  await type('HND');
  await key(page, 'LSK 1L');
  await type('JFK');
  await key(page, 'LSK 1R');
  await key(page, 'LSK 6R');
  await title(page, 'MOD RTE 1');
  await check('route pending');
  await key(page, 'LSK 6L');
  await title(page, 'RTE 1');
  await check('ERASE');
  await key(page, 'LSK 6R');
  await key(page, 'EXEC');
  await title(page, 'ACT RTE 1');
  await check('EXEC');

  await page.locator('#source').selectOption('BOTH ON R');
  await title(page, 'MENU');
  await check('FMC source transition');
  await page.locator('#fault').selectOption('cdu');
  assert.equal(await page.locator('#display').innerText(), '');
  await check('CDU failed', '');
  await page.locator('#fault').selectOption('normal');
  await page.locator('#power').tap();
  await check('powered off', '');
  await page.locator('#power').tap();
  await title(page, 'SELF TEST');
  await check('power on self test', '');
  await title(page, 'MENU');
  await page.locator('#cycle').tap();
  await title(page, 'SELF TEST');
  await check('power cycle self test', '');
  await title(page, 'MENU');
  await check('power cycle complete');
});
