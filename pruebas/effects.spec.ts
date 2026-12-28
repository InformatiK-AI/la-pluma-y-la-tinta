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
  await expect(panel).toContainText('R Desenfoque al moverse: sí');
  const before = await panel.textContent();
  for (const key of ['5', '0', 'q']) {
    await page.keyboard.press(key);
    await expect(panel).not.toHaveText(before ?? '');
    await page.keyboard.press(key);
    await expect(panel).toHaveText(before ?? '');
  }
  expect(problems).toEqual([]);
});
