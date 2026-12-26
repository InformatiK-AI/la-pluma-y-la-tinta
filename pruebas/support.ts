import { test as base, expect, type Page } from '@playwright/test';
import type {} from '../src/escenas/LevelScene';
import type {} from '../src/escenas/RoomScene';

export { expect };

/** Every test fails if the browser reports an error while it runs. */
export const test = base.extend<{ browserErrors: string[] }>({
  browserErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('requestfailed', (request) =>
        errors.push(`Failed: ${request.url().slice(0, 200)}`),
      );
      page.on('response', (response) => {
        if (response.status() >= 400) {
          errors.push(`HTTP ${response.status()}: ${response.url()}`);
        }
      });
      await use(errors);
      expect(errors, 'browser errors').toEqual([]);
    },
    { auto: true },
  ],
});

/** Opens a view and waits for the signal the game gives after its first frame. */
export async function openGame(page: Page, path = './'): Promise<string> {
  await page.goto(path);
  const html = page.locator('html[data-renderer]');
  await html.waitFor({ timeout: 30_000 });
  return (await html.getAttribute('data-renderer')) ?? '';
}
