const { enterSimulator } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const { chromium, devices, webkit } = require('playwright');

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const { defaultBrowserType, ...ipad } = devices['iPad Mini'];
const unit = page => page.locator('#unit');
const cduKey = (page, name) => unit(page).getByRole('button', { name, exact: true });
const tap = (page, name) => cduKey(page, name).tap();
const scratch = page => page.locator('.cdu-scratchpad').textContent();
const title = (page, text) => page.waitForFunction(expected =>
  document.querySelector('.cdu-title span')?.textContent === expected, text);
const indicator = page => page.locator('.cdu-title span').last().textContent();

function near(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) <= 1, `${message}: ${actual} vs ${expected} CSS px`);
}

async function load(page) {
  await page.goto(url); await enterSimulator(page);
  await title(page, 'MENU');
  await page.evaluate(() => document.fonts.ready);
}

async function displayGeometry(page) {
  return page.evaluate(() => [...document.querySelectorAll('#display, #display > *, #display .cdu-title span:last-child')]
    .map(node => {
      const { top, left, height, width } = node.getBoundingClientRect();
      return { top, left, height, width, font: getComputedStyle(node).font };
    }));
}

async function waitForRestingKeys(page) {
  await page.waitForFunction(() => !document.querySelector('#unit button:active'));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function layout(page) {
  await waitForRestingKeys(page);
  return page.evaluate(() => {
    const rect = node => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height, centerX: (left + right) / 2, centerY: (top + bottom) / 2 };
    };
    const elements = selector => [...document.querySelectorAll(selector)];
    const subgrid = selector => elements(selector).map(node =>
      ({ name: node.textContent.replace(/\s+/g, ' ').trim(), ...rect(node),
        radius: getComputedStyle(node).borderRadius }));
    const controls = elements('#unit button,#brt').map(node =>
      ({ name: node.ariaLabel || node.textContent.trim(), ...rect(node) }));
    const display = document.querySelector('#display');
    const style = selector => getComputedStyle(document.querySelector(selector));
    return {
      controls,
      size: rect(document.querySelector('#unit')),
      functions: subgrid('#f > *'),
      auxiliary: subgrid('#f-lower button'),
      letters: subgrid('#a button'),
      numbers: subgrid('#n button'),
      knob: rect(document.querySelector('.brt-cap')),
      message: rect(document.querySelector('#msg')),
      lsk: [...subgrid('#l button'), ...subgrid('#r button')],
      data: subgrid('.cdu-data'),
      display: rect(display),
      scratchpad: rect(document.querySelector('.cdu-scratchpad')),
      title: rect(document.querySelector('.cdu-title')),
      pageNumber: rect(document.querySelector('.cdu-title span:last-child')),
      fontFamily: style('#display').fontFamily,
      labelSize: style('.cdu-label').fontSize,
      dataSize: style('.cdu-data').fontSize,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  });
}

function checkLayout(actual, viewport) {
  assert.deepEqual(actual.functions.map(key => key.name), [
    'INIT REF', 'RTE', 'CLB', 'CRZ', 'DES', 'BRT', 'MENU', 'LEGS', 'DEP ARR', 'HOLD', 'PROG', 'EXEC'
  ]);
  assert.deepEqual(actual.auxiliary.map(key => key.name), ['N1 LIMIT', 'FIX', 'PREV PAGE', 'NEXT PAGE']);
  assert.deepEqual(actual.letters.map(key => key.name), [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'SP', 'DEL', '/', 'CLR']);
  assert.deepEqual(actual.numbers.map(key => key.name), [...'123456789.0', '+/-']);

  for (const [i, button] of actual.functions.entries()) {
    const above = actual.functions[i % 6];
    near(button.centerX, above.centerX, 'aligned function columns');
    near(button.top, actual.functions[Math.floor(i / 6) * 6].top, 'aligned function rows');
    if (i % 6) assert.ok(button.left > actual.functions[i - 1].right, button.name);
  }
  near(actual.knob.centerX, actual.functions.at(-1).centerX, 'BRT above EXEC');
  near(actual.knob.width, actual.knob.height, 'circular BRT cap');
  assert.ok(actual.knob.bottom < actual.functions.at(-1).top, 'BRT must sit above EXEC');

  for (const [i, button] of actual.auxiliary.entries()) {
    const row = Math.floor(i / 2);
    near(button.top, actual.letters[row * 5].top, 'shared auxiliary and letter rows');
    assert.ok(button.right < actual.letters[row * 5].left, button.name);
  }
  for (const [i, button] of actual.letters.entries()) {
    near(button.top, actual.letters[Math.floor(i / 5) * 5].top, 'aligned letter rows');
    near(button.centerX, actual.letters[i % 5].centerX, 'aligned letter columns');
    near(button.height, actual.letters[0].height, 'uniform letter height');
    near(button.width, actual.letters[0].width, 'uniform letter width');
  }
  for (const [i, button] of actual.numbers.entries()) {
    const row = Math.floor(i / 3);
    near(button.width, button.height, 'round numeral');
    near(button.width, actual.numbers[0].width, 'uniform diameter');
    near(button.centerX, actual.numbers[i % 3].centerX, 'aligned numeral columns');
    near(button.bottom, actual.letters[(row + 2) * 5].bottom, 'shared numeric and letter baseline');
    assert.equal(button.radius, '50%');
  }
  near(actual.message.centerX, actual.lsk[11].centerX, 'MSG below right LSKs');
  assert.ok(actual.message.top > actual.lsk[11].bottom);
  actual.lsk.forEach((key, i) => near(key.centerY, actual.data[i % 6].centerY, 'LSK aligned with CDU row'));

  // The enclosure and screen dimensions recorded before UI-002 at each viewport.
  near(actual.size.width, Math.min(510, viewport - 10), 'original enclosure width');
  near(actual.size.height, 802, 'original enclosure height');
  // No.11 adds an external launcher header. Preserve the original hardware-relative offsets.
  near(actual.display.top - actual.size.top, 42, 'original display inset');
  near(actual.display.height, 262, 'original display height');
  near(actual.display.left, actual.size.left + 55, 'original display left inset');
  near(actual.title.top - actual.size.top, 54, 'original title inset');
  near(actual.pageNumber.right, actual.display.right - 7, 'original page number position');
  near(actual.scratchpad.top - actual.size.top, 275, 'original scratchpad inset');
  assert.match(actual.fontFamily, /Courier New/);
  assert.equal(actual.labelSize, '11px');
  near(parseFloat(actual.dataSize), Math.max(10, Math.min(17, viewport * 0.027)), 'original display font size');
  assert.ok(actual.overflow <= 1, 'the CDU must fit the viewport');

  for (const [i, target] of actual.controls.entries()) {
    assert.ok(target.width > 0 && target.height > 0, target.name);
    for (const other of actual.controls.slice(i + 1)) {
      const overlaps = target.left < other.right && other.left < target.right &&
        target.top < other.bottom && other.top < target.bottom;
      assert.equal(overlaps, false, `${target.name} overlaps ${other.name}`);
    }
  }
}

async function verifyResponsive(browser) {
  const context = await browser.newContext({ ...ipad, serviceWorkers: 'block' });
  const page = await context.newPage();
  await load(page);
  await tap(page, 'LSK 1L');
  await title(page, 'IDENT');
  for (const [width, height] of [[768, 1024], [1024, 768], [375, 900], [320, 900], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    checkLayout(await layout(page), width);
    assert.equal(await indicator(page), '1/2');
  }
  await context.close();

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const desktopPage = await desktop.newPage();
  await load(desktopPage);
  await cduKey(desktopPage, 'LSK 1L').click();
  await title(desktopPage, 'IDENT');
  checkLayout(await layout(desktopPage), 1440);
  await desktop.close();
}

test('UI-002 Chromium keypad dimensions, touch targets, and display layout', { timeout: 40000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  await verifyResponsive(browser);
});

test('UI-002 WebKit keypad dimensions, touch targets, and display layout',
  { skip: !process.env.MCDU_TEST_WEBKIT && 'MCDU_TEST_WEBKIT is unset', timeout: 40000 }, async t => {
    const browser = await webkit.launch();
    t.after(() => browser.close());
    await verifyResponsive(browser);
  });

test('UI-002 touch keys retain every function, scratchpad operation and LSK address', { timeout: 50000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, serviceWorkers: 'block' });
  const page = await context.newPage();
  const source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  const handler = '  function lsk(row, side) {';
  assert.ok(source.includes(handler));
  await page.addInitScript(() => { window.observedLsk = []; });
  await page.route('**/app.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: source.replace(handler, handler + '\n    window.observedLsk.push([row, side]);')
  }));
  await load(page);
  for (let row = 0; row < 6; row++) {
    for (let side = 0; side < 2; side++) {
      await tap(page, 'LSK ' + (row + 1) + (side === 0 ? 'L' : 'R'));
      assert.deepEqual(await page.evaluate(() => window.observedLsk.at(-1)), [row, side]);
      await tap(page, 'MENU');
    }
  }

  await tap(page, 'LSK 1L');
  await title(page, 'IDENT');
  await tap(page, 'NEXT PAGE');
  assert.equal(await indicator(page), '2/2');
  await tap(page, 'PREV PAGE');
  assert.equal(await indicator(page), '1/2');
  for (const [key, screen] of [
    ['INIT REF', 'INIT/REF INDEX'], ['RTE', 'RTE 1'], ['CLB', 'ECON CLB'], ['CRZ', 'ECON CRZ'], ['DES', 'ECON PATH DES'],
    ['LEGS', 'LEGS'], ['DEP ARR', 'DEP/ARR INDEX'], ['HOLD', 'RTE HOLD'], ['PROG', 'PROGRESS'],
    ['N1 LIMIT', 'N1 LIMIT'], ['FIX', 'FIX INFO']
  ]) {
    await tap(page, key);
    await title(page, screen);
  }

  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWX') await tap(page, letter);
  assert.equal(await scratch(page), 'ABCDEFGHIJKLMNOPQRSTUVWX');
  await tap(page, 'CLR');
  assert.equal(await scratch(page), 'ABCDEFGHIJKLMNOPQRSTUVW');
  await tap(page, 'DEL');
  assert.equal(await scratch(page), 'DELETE');
  await tap(page, 'CLR');
  await tap(page, 'Y');
  await tap(page, 'Z');
  await tap(page, 'SP');
  await tap(page, '/');
  assert.equal(await scratch(page), 'YZ /');
  await tap(page, 'DEL');
  await tap(page, 'CLR');
  for (const number of '123456789.0') await tap(page, number);
  await tap(page, '+/-');
  assert.equal(await scratch(page), '-123456789.0');
  await tap(page, '+/-');
  assert.equal(await scratch(page), '123456789.0');
  await tap(page, 'DEL');
  await tap(page, 'CLR');

  await tap(page, 'RTE');
  for (const letter of 'HND') await tap(page, letter);
  await tap(page, 'LSK 1L');
  for (const letter of 'JFK') await tap(page, letter);
  await tap(page, 'LSK 1R');
  const exec = cduKey(page, 'EXEC');
  const execBox = await exec.boundingBox();
  const lit = () => page.locator('#execbar').evaluate(bar => bar.classList.contains('on'));
  assert.equal(await lit(), false);
  await tap(page, 'LSK 6R');
  await title(page, 'MOD RTE 1');
  assert.equal(await lit(), true);
  assert.deepEqual(await exec.boundingBox(), execBox);
  await tap(page, 'LSK 6L');
  await title(page, 'RTE 1');
  assert.equal(await lit(), false);
  await tap(page, 'LSK 6R');
  await tap(page, 'EXEC');
  await title(page, 'ACT RTE 1');
  assert.equal(await lit(), false);
  await waitForRestingKeys(page);
  assert.deepEqual(await exec.boundingBox(), execBox);
});

test('UI-002 BRT knob, button shortcuts, MSG and backlight preserve CDU geometry', { timeout: 35000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const context = await browser.newContext({ ...ipad, serviceWorkers: 'block' });
  const page = await context.newPage();
  await load(page);
  await tap(page, 'LSK 1L');
  await title(page, 'IDENT');
  const geometry = await displayGeometry(page);
  const brightness = page.getByRole('slider', { name: 'CDU brightness' });
  const marker = () => page.locator('.brt-mark').evaluate(node => getComputedStyle(node).transform);
  const displayOpacity = () => page.locator('#display').evaluate(node => Number(getComputedStyle(node).opacity));
  async function expectDimmed() {
    const value = Number(await brightness.inputValue());
    assert.ok(value < 100);
    assert.equal(await displayOpacity(), value / 100);
    assert.deepEqual(await displayGeometry(page), geometry);
  }

  assert.equal(await brightness.inputValue(), '100');
  const originalMarker = await marker();
  await tap(page, 'BRT');
  assert.equal(await brightness.inputValue(), '50');
  await expectDimmed();
  assert.notEqual(await marker(), originalMarker);
  await tap(page, 'BRT');
  assert.equal(await marker(), originalMarker);

  // Native hit testing for tapping and dragging the circular brightness control.
  const box = await brightness.boundingBox();
  await page.touchscreen.tap(box.x + 5, box.y + box.height / 2);
  await expectDimmed();
  await tap(page, 'BRT');
  await page.mouse.move(box.x + box.width - 7, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 8, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expectDimmed();

  await brightness.press('Home');
  assert.equal(await brightness.inputValue(), '15');
  await expectDimmed();
  await brightness.press('End');
  assert.equal(await displayOpacity(), 1);

  const letterStyle = () => cduKey(page, 'A').evaluate(node => getComputedStyle(node).textShadow);
  const unlitStyle = await letterStyle();
  await page.locator('#night').check();
  assert.notEqual(await letterStyle(), unlitStyle);
  await page.locator('#night').uncheck();
  assert.equal(await letterStyle(), unlitStyle);
  await page.evaluate(() => scrollTo(0, 0));

  const message = page.locator('#msg');
  const messageBox = await message.boundingBox();
  assert.equal(await message.evaluate(node => node.classList.contains('on')), false);
  await tap(page, 'LSK 6R');
  await title(page, 'POS INIT');
  for (const letter of 'QQQQ') await tap(page, letter);
  await tap(page, 'LSK 2L');
  assert.equal(await scratch(page), 'AIRPORT NOT IN DB');
  assert.equal(await message.evaluate(node => node.classList.contains('on')), true);
  assert.deepEqual(await message.boundingBox(), messageBox);
  await tap(page, 'CLR');
  assert.equal(await message.evaluate(node => node.classList.contains('on')), false);
  assert.deepEqual(await message.boundingBox(), messageBox);
});
