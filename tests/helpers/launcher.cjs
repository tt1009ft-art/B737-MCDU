// Use the normal prompt for both the launcher and direct lesson links.
async function authenticate(page) {
  const password = process.env.MCDU_TEST_PASSWORD;
  if (!password) throw new Error('Set MCDU_TEST_PASSWORD for browser tests. See TEST_CASES.md.');
  const input = page.locator('#access-password');
  await input.waitFor({ state: 'visible' });
  await input.fill(password);
  await page.locator('#access-submit').click();
  await page.locator('#training-access').waitFor({ state: 'hidden' });
}

async function enterMenu(page) {
  await page.locator('#cover-enter').click();
  await authenticate(page);
  await page.locator('#training-menu').waitFor({ state: 'visible' });
}

async function enterSimulator(page) {
  await enterMenu(page);
  await page.locator('#launch-mcdu').click();
  await page.locator('#training-simulator').waitFor({ state: 'visible' });
  await page.waitForFunction(() => window.B737TrainingLauncher?.ready === true);
}

module.exports = { authenticate, enterMenu, enterSimulator };
