// The whole level with real keys, from the entrance to the final room. The
// state is only read, and every wait is on the state and not on the time.
import type { Page } from '@playwright/test';
import { expect, inMenu, openGame, play, test } from './support';

const level = (page: Page) =>
  page.evaluate(() => {
    if (!greyLevel) throw new Error('The level is not running');
    const { mouse, blots, tip, healthShown, checkpointMs, arenaClosed } =
      greyLevel.level;
    return {
      ...{ x: mouse.x, y: mouse.y, vx: mouse.vx, charged: mouse.charged },
      ...{ action: mouse.action, grounded: mouse.grounded },
      ...{ thin: blots.thin.health, big: blots.big.health },
      ...{ tip, healthShown, checkpointMs, arenaClosed },
    };
  });
// A few seconds of play can take over thirty on a runner without a graphics
// card, where the game runs in slow motion.
const until = (page: Page, condition: string) =>
  page.waitForFunction(
    `((l, m) => ${condition})(greyLevel.level, greyLevel.level.mouse)`,
    undefined,
    { polling: 'raf', timeout: 90_000 },
  );
const settled = (page: Page) =>
  until(page, 'm.action === null && m.grounded && m.vx === 0');

/** Holds the key to the right and jumps whenever something stops the mouse. */
async function goTo(page: Page, x: number) {
  const { keyboard } = page;
  await keyboard.down('KeyD');
  for (;;) {
    await until(page, `m.x >= ${x} || (m.vx === 0 && m.grounded)`);
    if ((await level(page)).x >= x) break;
    await keyboard.press('Space');
    await until(page, `m.x >= ${x} || m.vx > 0`);
  }
  await keyboard.up('KeyD');
  await settled(page);
}
async function hit(page: Page) {
  await page.keyboard.press('KeyJ');
  await until(page, 'm.action !== null');
  await settled(page);
}
async function absorb(page: Page) {
  await page.keyboard.press('KeyK');
  await until(page, 'm.charged');
  await settled(page);
}

test('keyboard: from the entrance to the final room and again', async ({
  page,
}, info) => {
  // The runners draw without a graphics card, where the lit library runs in
  // slow motion.
  test.setTimeout(360_000);
  await openGame(page, './?medir=1');
  await play(page);
  const { keyboard } = page;
  const shoot = async (name: string) => {
    // The tips fade in.
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };
  expect(await level(page)).toMatchObject({ x: 160, tip: 'tip_move' });
  await shoot('t1-inicio');

  await goTo(page, 680);
  expect((await level(page)).tip).toBe('tip_jump');
  await shoot('t1-saltar');
  await goTo(page, 2180);
  await shoot('t1-escalones');

  await goTo(page, 3680);
  expect((await level(page)).tip).toBe('tip_absorb');
  await shoot('t2-charco');
  await absorb(page);
  expect((await level(page)).tip).toBeNull();
  await goTo(page, 4136);
  expect((await level(page)).tip).toBe('tip_hit');
  await shoot('t2-mancha');
  await hit(page);
  expect(await level(page)).toMatchObject({ thin: 0, charged: false });

  await goTo(page, 6480);
  expect((await level(page)).tip).toBe('tip_charged');
  await absorb(page);
  await goTo(page, 6696);
  await shoot('t3-mancha-entera');
  await hit(page);
  expect((await level(page)).big).toBe(4);
  await shoot('t3-mancha-grieta-1');
  await hit(page);
  await hit(page);
  expect((await level(page)).big).toBe(2);
  await shoot('t3-mancha-grieta-2');
  await hit(page);
  await hit(page);
  expect((await level(page)).big).toBe(0);

  await goTo(page, 7300);
  expect((await level(page)).healthShown).toBe(false);
  await goTo(page, 8330);
  const quiet = await level(page);
  expect(quiet.healthShown).toBe(true);
  expect(quiet.checkpointMs).not.toBeNull();
  await shoot('t4-tintero');

  await keyboard.down('KeyD');
  await until(page, 'l.arenaClosed');
  await until(page, 'm.x === 8960 + 872');
  await keyboard.up('KeyD');
  await shoot('t5-sala-final');

  // Leaves in the middle of the fight and starts again from the beginning.
  await keyboard.press('Escape');
  await inMenu(page, "m?.page === 'pause'");
  await keyboard.press('ArrowUp');
  await inMenu(page, "m?.item === 'menu_quit'");
  await keyboard.press('Enter');
  await inMenu(page, "m?.page === 'title'");
  await play(page);
  expect(await level(page)).toMatchObject({
    ...{ x: 160, thin: 2, big: 6, arenaClosed: false, healthShown: false },
  });
  await goTo(page, 400);
});

test('the fluency only shows when asked', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#fluidez')).toHaveCount(0);
  await openGame(page, './?medir=1');
  await expect(page.locator('#fluidez')).toContainText('meta: 95 %');
});

test('simulated gamepad: the tips name its buttons', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.getGamepads = () => [
      {
        ...{ id: 'Simulated', index: 0, connected: true, mapping: 'standard' },
        timestamp: performance.now(),
        axes: [(globalThis as unknown as { axis?: number }).axis ?? 0, 0],
        buttons: [],
      } as unknown as Gamepad,
    ];
  });
  await openGame(page);
  await play(page);
  await page.evaluate(() => Object.assign(globalThis, { axis: 1 }));
  await until(page, 'm.x > 660');
  expect(await page.evaluate(() => greyLevel?.text())).toBe(
    'Salta con el botón de abajo (A o cruz)',
  );
});
