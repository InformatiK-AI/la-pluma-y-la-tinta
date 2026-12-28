// The fight with real keys. To save time the tests put the mouse next to the
// final room and may leave the monster with little health. The rest is played.
import type { Page } from '@playwright/test';
import { expect, inMenu, openGame, play, test } from './support';

/** Waits on the level (l), the mouse (m) and the fight (f). */
const until = (page: Page, condition: string, timeout = 60_000) =>
  page.waitForFunction(
    `((l, m, f) => ${condition})(greyLevel.level, greyLevel.level.mouse, greyLevel.level.fight)`,
    undefined,
    { polling: 'raf', timeout },
  );
const state = (page: Page) =>
  page.evaluate(() => {
    if (!greyLevel) throw new Error('The level is not running');
    const { mouse, fight, difficulty, attempt } = greyLevel.level;
    return {
      ...{ x: mouse.x, health: mouse.health, difficulty, attempt },
      monster: fight?.health ?? null,
    };
  });

async function enterRoom(page: Page) {
  await page.evaluate(() => {
    if (greyLevel) greyLevel.level.mouse.x = 8900;
  });
  await page.keyboard.down('KeyD');
  await until(page, 'l.arenaClosed');
}

test('defeat: try again, and change the mode without going back', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openGame(page);
  await play(page, 'hard');
  const { keyboard } = page;
  await enterRoom(page);
  await keyboard.up('KeyD');
  expect(await page.evaluate(() => greyLevel?.text())).toBeDefined();
  await until(page, "f.state === 'telegraph'");
  await page.screenshot({ path: info.outputPath('warning.png') });

  // Nobody dodges: the three points go away with real attacks.
  await inMenu(page, "m?.page === 'defeat' && m.item === 'defeat_retry'");
  expect(await state(page)).toMatchObject({ health: 0, attempt: 1 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('defeat.png') });
  // The key to hit also chooses.
  await keyboard.press('KeyJ');
  await inMenu(page, 'm === null');
  expect(await state(page)).toEqual({
    ...{ x: 8320, health: 3, difficulty: 'hard', attempt: 2, monster: null },
  });

  await enterRoom(page);
  await keyboard.up('KeyD');
  await page.evaluate(() => {
    if (greyLevel) greyLevel.level.mouse.health = 1;
  });
  await inMenu(page, "m?.page === 'defeat'");
  await keyboard.press('ArrowDown');
  await inMenu(page, "m.item === 'defeat_change'");
  await keyboard.press('Enter');
  await inMenu(page, "m.page === 'difficulty' && m.item === 'diff_hard'");
  await keyboard.press('Escape');
  await inMenu(page, "m.page === 'defeat' && m.item === 'defeat_change'");
  await keyboard.press('Enter');
  await inMenu(page, "m.page === 'difficulty'");
  await keyboard.press('ArrowUp');
  await inMenu(page, "m.item === 'diff_normal'");
  await keyboard.press('ArrowUp');
  await inMenu(page, "m.item === 'diff_easy'");
  await keyboard.press('Enter');
  await inMenu(page, 'm === null');
  expect(await state(page)).toEqual({
    ...{ x: 8320, health: 5, difficulty: 'easy', attempt: 3, monster: null },
  });

  // Third attempt in the easy mode: the help is written.
  await enterRoom(page);
  await keyboard.up('KeyD');
  await page.waitForFunction(
    "greyLevel.text() === 'El monstruo pierde fuerza: ahora ataca un poco más lento.'",
  );
});

test('victory: hits only count in the pause, and the end', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openGame(page, './?medir=1');
  await play(page, 'easy');
  // As if it came from two defeats: winning must forget them.
  await page.evaluate(() => {
    if (greyLevel) greyLevel.level.attempt = 3;
  });
  const { keyboard } = page;
  await enterRoom(page);

  // Out of the slam and back to hit, always holding a direction.
  await until(page, "f.state === 'telegraph' && f.attack === 'slam'");
  await keyboard.up('KeyD');
  await keyboard.down('KeyA');
  await until(page, 'm.x < 8960 + 690');
  await keyboard.up('KeyA');
  await until(page, "f.state === 'tired'");
  expect((await state(page)).health).toBe(5);
  await keyboard.down('KeyD');
  await until(page, 'm.x > 8960 + 790');
  await keyboard.press('KeyJ');
  await until(page, 'f.health === 15');
  await page.screenshot({ path: info.outputPath('hit.png') });

  // As soon as it stands up, the same hit does nothing.
  await until(page, "f.state === 'idle' && m.action === null");
  const { monster } = await state(page);
  await keyboard.press('KeyJ');
  await until(page, "m.action === 'golpe'");
  await until(page, 'm.action === null');
  expect((await state(page)).monster).toBe(monster);

  await page.evaluate(() => {
    if (greyLevel?.level.fight) greyLevel.level.fight.health = 1;
  });
  for (;;) {
    await until(
      page,
      "f.state === 'defeat' || (f.state === 'tired' && m.action === null && m.x > 8960 + 790)",
    );
    if ((await state(page)).monster === 0) break;
    await keyboard.press('KeyJ');
    await until(page, "f.state === 'defeat' || m.action !== null");
  }
  await keyboard.up('KeyD');
  await inMenu(page, "m?.page === 'win' && m.item === 'win_again'");
  await expect(page.locator('#fluidez')).toContainText('resultado');
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('win.png') });

  await keyboard.press('Enter');
  await inMenu(page, 'm === null');
  await expect(page.locator('#fluidez')).not.toContainText('resultado');
  expect(await state(page)).toMatchObject({
    ...{ x: 160, difficulty: 'easy', health: 5, attempt: 1, monster: null },
  });
});
