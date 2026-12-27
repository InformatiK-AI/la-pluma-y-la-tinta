import { test as base, expect, type Page } from '@playwright/test';
import type {} from '../src/escenas/LevelScene';
import type {} from '../src/escenas/MenuScene';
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
      page.on('requestfailed', (request) => {
        const url = request.url();
        // Sounds still on their way are dropped when a test opens the page
        // again. That is the browser leaving, not the game failing.
        const why = request.failure()?.errorText ?? '';
        if (url.endsWith('.ogg') && /ABORTED/.test(why)) return;
        errors.push(`Failed: ${url.slice(0, 200)}`);
      });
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

/** Waits until the open menu, `m`, fulfils a condition. Closed, it is null. */
export const inMenu = (page: Page, condition: string) =>
  page.waitForFunction(
    `((m) => ${condition})(globalThis.gameMenu ?? null)`,
    undefined,
    { polling: 'raf', timeout: 30_000 },
  );

/** From the title to the level, with keys, in the mode that is proposed. */
export async function play(page: Page, mode = 'normal') {
  const { keyboard } = page;
  await inMenu(page, "m?.item === 'menu_play'");
  await keyboard.press('Enter');
  await inMenu(page, "m?.page === 'difficulty'");
  if (mode !== 'normal') {
    await keyboard.press(mode === 'easy' ? 'ArrowUp' : 'ArrowDown');
    await inMenu(page, `m?.item === 'diff_${mode}'`);
  }
  await keyboard.press('Enter');
  await inMenu(page, 'm === null');
}
