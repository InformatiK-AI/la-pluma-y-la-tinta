import { expect, test } from '@playwright/test';

test('the keys that compare the effects only work when asked', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('./');
  await page.waitForSelector('html[data-renderer]');
  await expect(page.locator('#comparar')).toHaveCount(0);

  await page.goto('./?comparar=1');
  await page.waitForSelector('html[data-renderer]');
  const panel = page.locator('#comparar');
  await expect(panel).toContainText('6');
  const before = await panel.textContent();
  await page.keyboard.press('5');
  await expect(panel).not.toHaveText(before ?? '');
  await page.keyboard.press('5');
  await expect(panel).toHaveText(before ?? '');
  expect(problems).toEqual([]);
});
