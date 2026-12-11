// Exercise the same launch flow as a user; no hidden test-only entry route.
async function enterSimulator(page) {
  await page.locator('#training-cover').waitFor({ state: 'visible' });
  await page.locator('#cover-enter').click();
  await page.locator('#training-menu').waitFor({ state: 'visible' });
  await page.locator('#launch-mcdu').click();
  await page.locator('#training-simulator').waitFor({ state: 'visible' });
  await page.waitForFunction(() => window.B737TrainingLauncher?.ready === true);
}

module.exports = { enterSimulator };
