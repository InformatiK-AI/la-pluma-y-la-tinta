// Every menu with real keys, a simulated gamepad and the mouse.
import type { Page } from '@playwright/test';
import { expect, inMenu, openGame, play, test } from './support';

const press = async (page: Page, key: string, then: string) => {
  await page.keyboard.press(key);
  await inMenu(page, then);
};
const saved = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('la-pluma-y-la-tinta/opciones') ?? 'null'),
  );

test('keyboard: options change, are saved and can be reset', async ({
  page,
}, info) => {
  await openGame(page);
  await press(page, 'KeyS', "m.item === 'menu_options'");
  await press(page, 'Space', "m.page === 'options' && m.item === 'key:left'");
  await press(page, 'KeyS', "m.item === 'key:right'");
  await press(page, 'KeyS', "m.item === 'key:jump'");

  // Escape cancels: it is never assigned and does not close the page.
  await press(page, 'Enter', "m.waiting === 'key:jump'");
  await page.screenshot({ path: info.outputPath('waiting.png') });
  await press(page, 'Escape', "m.waiting === null && m.page === 'options'");
  expect(await saved(page)).toBeNull();

  // J belonged to the hit, so they swap.
  await press(page, 'Enter', "m.waiting === 'key:jump'");
  await press(page, 'KeyJ', 'm.waiting === null');
  const { controls } = await saved(page);
  expect(controls.jump).toContain('key:KeyJ');
  expect(controls.hit).toContain('key:Space');

  await press(page, 'ArrowDown', "m.item === 'key:hit'");
  await press(page, 'ArrowDown', "m.item === 'key:absorb'");
  await press(page, 'ArrowDown', "m.item === 'opt_music'");
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(async () => (await saved(page)).volumes)
    .toEqual({ music: 6, sfx: 8 });

  // After loading the page again they are still there, also in the game.
  await openGame(page);
  await play(page);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction('greyLevel.level.mouse.y < 560', undefined, {
    polling: 'raf',
  });

  await press(page, 'Escape', "m?.page === 'pause'");
  await press(page, 'ArrowDown', "m.item === 'menu_options'");
  await press(page, 'Enter', "m.page === 'options'");
  await press(page, 'ArrowUp', "m.item === 'menu_back'");
  await press(page, 'ArrowUp', "m.item === 'opt_reset'");
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => (await saved(page)).volumes)
    .toEqual({ music: 7, sfx: 8 });
  expect((await saved(page)).controls.jump).toContain('key:Space');
  await press(page, 'Escape', "m.page === 'pause'");
  await press(page, 'Escape', 'm === null');
});

test('the pause stops everything, also when the page is hidden', async ({
  page,
}, info) => {
  await openGame(page);
  await play(page);
  await page.keyboard.down('KeyD');
  await page.waitForFunction('greyLevel.level.mouse.x > 250', undefined, {
    polling: 'raf',
  });
  await press(page, 'Escape', "m?.page === 'pause'");
  await page.keyboard.up('KeyD');
  const x = () => page.evaluate(() => greyLevel?.level.mouse.x);
  const stopped = await x();
  await page.waitForTimeout(400);
  expect(await x()).toBe(stopped);
  await page.screenshot({ path: info.outputPath('pause.png') });

  // The space that chooses is not a jump, and the key let go is not held.
  await press(page, 'Space', 'm === null');
  // It brakes in less time than a jump lasts, so a jump would still be seen.
  await page.waitForFunction('greyLevel.level.mouse.vx === 0', undefined, {
    polling: 'raf',
  });
  const after = await page.evaluate(() => ({ ...greyLevel?.level.mouse }));
  expect(after).toMatchObject({ y: 600, grounded: true });
  expect((after.x ?? 0) - (stopped ?? 0)).toBeLessThan(30);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await inMenu(page, "m?.page === 'pause'");
});

test('mouse: title, difficulty, back and options', async ({ page }) => {
  await openGame(page);
  // The buttons of a new page take the pointer from the next frame on.
  const click = async (x: number, y: number) => {
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
    await page.mouse.click(x, y);
  };
  await click(640, 330);
  await inMenu(page, "m?.page === 'difficulty' && m.item === 'diff_normal'");
  await click(640, 548);
  await inMenu(page, "m?.page === 'title'");
  await click(640, 400);
  await inMenu(page, "m?.page === 'options'");
  // The arrow on the right of the music.
  await click(812, 434);
  await expect.poll(async () => (await saved(page))?.volumes.music).toBe(8);
  await page.keyboard.press('Escape');
  await inMenu(page, "m?.page === 'title'");
  await click(640, 330);
  await inMenu(page, "m?.page === 'difficulty'");
  await click(640, 444);
  await inMenu(page, 'm === null');
  expect(await page.evaluate(() => greyLevel?.level.difficulty)).toBe('hard');
});

test('simulated gamepad: menus, a new button and the pause', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const held = new Set<number>();
    Object.assign(globalThis, { held });
    navigator.getGamepads = () => [
      {
        ...{ id: 'Simulated', index: 0, connected: true, mapping: 'standard' },
        timestamp: performance.now(),
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => ({
          pressed: held.has(i),
          touched: held.has(i),
          value: Number(held.has(i)),
        })),
      } as unknown as Gamepad,
    ];
  });
  await openGame(page);
  const hold = (...buttons: number[]) =>
    page.evaluate((now) => {
      const { held } = globalThis as unknown as { held: Set<number> };
      held.clear();
      for (const button of now) held.add(button);
    }, buttons);
  const tap = async (button: number, then: string) => {
    await hold(button);
    await inMenu(page, then);
    await hold();
    // Long enough for the game to see it released.
    await page.waitForTimeout(150);
  };
  await tap(13, "m.item === 'menu_options'");
  await tap(0, "m.page === 'options'");
  // With the gamepad alone one can leave the wait for a keyboard key.
  await tap(0, "m.waiting === 'key:left'");
  await tap(1, "m.waiting === null && m.page === 'options'");
  await tap(15, "m.item === 'pad:left'");
  await tap(13, "m.item === 'pad:right'");
  await tap(13, "m.item === 'pad:jump'");
  await tap(0, "m.waiting === 'pad:jump'");
  await tap(5, 'm.waiting === null');
  expect((await saved(page)).controls.jump).toContain('pad:button5');
  await tap(1, "m.page === 'title'");
  await tap(12, "m.item === 'menu_play'");
  await tap(0, "m.page === 'difficulty'");
  await tap(0, 'm === null');
  await tap(9, "m?.page === 'pause'");
  await tap(9, 'm === null');
  await hold(5);
  await page.waitForFunction('greyLevel.level.mouse.y < 560', undefined, {
    polling: 'raf',
  });
});
