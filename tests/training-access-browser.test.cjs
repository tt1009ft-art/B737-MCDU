const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, webkit, devices } = require('playwright');
const { authenticate } = require('./helpers/launcher.cjs');

const root = process.env.MCDU_TEST_URL || 'http://localhost:3000/';

async function session(t, engine = chromium) {
  const browser = await engine.launch(engine === chromium
    ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
  t.after(() => browser.close());
  const { defaultBrowserType, ...device } = devices[engine === webkit ? 'iPhone 13 Mini' : 'iPad Mini'];
  const context = await browser.newContext(device);
  const errors = [];
  context.on('weberror', error => errors.push(error.error().message));
  t.after(() => assert.deepEqual(errors, []));
  return context.newPage();
}

async function incorrect(page, message) {
  await page.locator('#access-password').fill('incorrect test input');
  await page.locator('#access-password').press('Enter');
  await page.locator('#access-status').filter({ hasText: message }).waitFor();
  assert.equal(await page.locator('#access-password').inputValue(), '');
}

for (const engine of [chromium, webkit]) {
  test('Cover access, cancellation, successful reset and protected history on ' + engine.name(), {
    skip: engine === webkit && !process.env.MCDU_TEST_WEBKIT, timeout: 45000
  }, async t => {
    const page = await session(t, engine);
    await page.goto(root);
    await page.locator('#training-cover-title').tap();
    const field = page.locator('#access-password');
    await field.waitFor();
    assert.equal(await field.getAttribute('type'), 'password');
    assert.equal(await page.locator('#training-menu').isVisible(), false);
    assert.equal(await page.locator('#display > *').count(), 0);
    assert.ok(await page.locator('#training-access').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.locator('#access-submit').tap();
    assert.equal(await field.isEnabled(), true);
    await incorrect(page, 'あと2回');
    await page.locator('#access-cancel').tap();
    await page.locator('#cover-enter').tap();
    await incorrect(page, 'あと1回');
    await authenticate(page);
    await page.locator('#training-menu').waitFor();
    await page.locator('#menu-cover').tap();
    await page.goBack();
    await field.waitFor();
    assert.equal(await page.locator('#training-menu').isVisible(), false);
    await incorrect(page, 'あと2回');
    await authenticate(page);
    await page.locator('#training-menu').waitFor();
  });
}

test('Three failures lock cover and standalone lessons across tabs and offline reload for 60 seconds', {
  timeout: 60000
}, async t => {
  const page = await session(t);
  const now = Date.now();
  await page.clock.setFixedTime(new Date(now));
  await page.goto(new URL('?training=menu', root).href);
  await page.locator('#access-password').waitFor();
  assert.equal(await page.locator('#training-menu').isVisible(), false);
  await page.waitForFunction(() => document.querySelector('#training-cache-status').dataset.ready === 'true');
  await page.context().setOffline(true);
  const direct = await page.context().newPage();
  await direct.goto(new URL('modules/cbt-examination/', root).href);
  await direct.locator('#access-password').waitFor();
  assert.equal(await direct.locator('#subjects-title').count(), 0);
  await incorrect(page, 'あと2回');
  await incorrect(direct, 'あと1回');
  await page.reload();
  await page.locator('#cover-enter').tap();
  await incorrect(page, 'あと60秒');
  await direct.locator('#access-password:disabled').waitFor();
  assert.equal(await direct.locator('#access-submit').isDisabled(), true);
  await direct.reload();
  await direct.locator('#access-password:disabled').waitFor();
  await page.clock.setFixedTime(new Date(now + 59_999));
  await page.locator('#access-status').filter({ hasText: 'あと1秒' }).waitFor();
  assert.equal(await page.locator('#access-password').isDisabled(), true);
  await page.clock.setFixedTime(new Date(now + 60_000));
  await page.locator('#access-password:enabled').waitFor();
  await incorrect(page, 'あと2回');
  await authenticate(page);
  await page.locator('#training-menu').waitFor();
  await direct.locator('#access-password:enabled').waitFor();
  await authenticate(direct);
  await direct.locator('#subjects-title').waitFor();
});
