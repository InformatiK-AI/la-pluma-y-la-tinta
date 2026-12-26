// The room where the controls are tried, with real keys. The state is only read, never
// written, and every wait is on the state so that a slow machine still passes.
import type { Page } from '@playwright/test';
import { expect, openGame, test } from './support';

const mouse = (page: Page) =>
  page.evaluate(() => ({ ...greyRoom?.room.mouse }));
const block = (page: Page) => page.evaluate(() => greyRoom?.room.block.health);
const until = (page: Page, condition: string) =>
  page.waitForFunction(condition, undefined, {
    polling: 'raf',
    timeout: 20_000,
  });
/** Nothing in progress: on the ground, still and without an action. */
const settled = (page: Page) =>
  until(
    page,
    '((m) => m.action === null && m.grounded && m.vx === 0)(greyRoom.room.mouse)',
  );

test('keyboard: across the room to break the block', async ({ page }, info) => {
  await openGame(page, './?ver=sala');
  const { keyboard } = page;
  const shoot = (name: string) =>
    page.screenshot({ path: info.outputPath(`${name}.png`) });
  expect(await mouse(page)).toMatchObject({ x: 160, y: 600, charged: false });
  expect(await block(page)).toBe(6);

  // A jump leaves the ground and comes back.
  await keyboard.press('Space');
  await until(page, 'greyRoom.room.mouse.y < 540');
  await settled(page);

  // Run into the step, jump on it and go down to the puddle, which slows.
  await keyboard.down('KeyD');
  await until(page, 'greyRoom.room.mouse.x === 296');
  await keyboard.press('Space');
  await until(page, 'greyRoom.room.mouse.y === 510');
  await until(
    page,
    '((m) => m.x > 600 && m.y === 600 && m.vx === 150)(greyRoom.room.mouse)',
  );
  await keyboard.up('KeyD');
  await settled(page);

  // Absorbing the puddle charges the quill.
  await keyboard.press('KeyK');
  await until(page, 'greyRoom.room.mouse.charged');
  await settled(page);
  await shoot('charged');

  // Over the gap. Releasing early leaves room for a slow machine.
  await keyboard.down('ArrowRight');
  await until(page, 'greyRoom.room.mouse.x > 740');
  await keyboard.up('ArrowRight');
  await settled(page);
  expect((await mouse(page)).y, 'fell into the gap').toBe(600);
  await keyboard.down('ArrowRight');
  await keyboard.press('Space');
  await until(
    page,
    '((m) => m.x === 1064 && m.y === 600)(greyRoom.room.mouse)',
  );
  await keyboard.up('ArrowRight');
  await settled(page);

  // The charged hit takes 2 once and spends the charge; a normal one takes 1.
  await keyboard.press('KeyJ');
  await until(page, "greyRoom.room.mouse.action === 'golpe_cargado'");
  await settled(page);
  expect(await block(page)).toBe(4);
  expect((await mouse(page)).charged).toBe(false);
  await keyboard.press('KeyJ');
  await until(page, "greyRoom.room.mouse.action === 'golpe'");
  await settled(page);
  expect(await block(page)).toBe(3);
  await shoot('block-hit');
});

test('keyboard: damage, defeat and return', async ({ page }, info) => {
  await openGame(page, './?ver=sala');
  const { keyboard } = page;

  for (let left = 4; left > 0; left--) {
    await keyboard.press('KeyH');
    await until(page, `greyRoom.room.mouse.health === ${left}`);
    await until(page, 'greyRoom.room.mouse.invulnerableMs === 0');
  }
  await keyboard.press('KeyH');
  await until(page, "greyRoom.room.mouse.action === 'derrota'");
  await page.screenshot({ path: info.outputPath('defeat.png') });

  await until(page, 'greyRoom.room.mouse.health === 5');
  expect(await mouse(page)).toMatchObject({ x: 160, y: 600 });
  // It answers again after coming back.
  await keyboard.press('KeyJ');
  await until(page, "greyRoom.room.mouse.action === 'golpe'");
});

test('simulated gamepad: move, hit and jump', async ({ page }) => {
  // No real gamepad in a test: the browser function that reads them is replaced.
  await page.addInitScript(() => {
    const state = { axis: 0, buttons: new Set<number>() };
    Object.assign(globalThis, { fakePad: state });
    navigator.getGamepads = () => [
      {
        id: 'Simulated',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: performance.now(),
        axes: [state.axis, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => {
          const pressed = state.buttons.has(i);
          return { pressed, touched: pressed, value: pressed ? 1 : 0 };
        }),
      } as unknown as Gamepad,
    ];
  });
  await openGame(page, './?ver=sala');
  const set = (axis: number, ...buttons: number[]) =>
    page.evaluate(
      ([nextAxis, ...nextButtons]) => {
        const { fakePad } = globalThis as unknown as {
          fakePad: { axis: number; buttons: Set<number> };
        };
        fakePad.axis = nextAxis;
        fakePad.buttons = new Set(nextButtons);
      },
      [axis, ...buttons],
    );

  await set(1);
  await until(page, 'greyRoom.room.mouse.x > 200');
  await set(0);
  await settled(page);
  // Standard numbers of docs/contrato.md: 2 hits, 0 jumps.
  await set(0, 2);
  await until(page, "greyRoom.room.mouse.action === 'golpe'");
  await set(0);
  await settled(page);
  await set(0, 0);
  await until(page, 'greyRoom.room.mouse.y < 540');
  await set(0);
  await settled(page);
});
