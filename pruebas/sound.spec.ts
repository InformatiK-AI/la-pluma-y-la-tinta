// What is heard, with real keys: which sounds begin, what the page really sends
// to the speakers and when there is silence. As in fight.spec.ts, to save time
// the tests put the mouse near each place.
import type { Page } from '@playwright/test';
import type {} from '../src/escenas/SoundScene';
import { expect, inMenu, openGame, play, test } from './support';

const until = (page: Page, condition: string, timeout = 30_000) =>
  page.waitForFunction(
    `((l, m, f, s, log) => ${condition})(greyLevel.level, greyLevel.level.mouse, greyLevel.level.fight, gameSound.state(), gameSound.log)`,
    undefined,
    { polling: 'raf', timeout },
  );
const state = (page: Page) => page.evaluate(() => gameSound?.state());
const log = (page: Page) => page.evaluate(() => [...(gameSound?.log ?? [])]);
const clearLog = (page: Page) =>
  page.evaluate(() => {
    if (gameSound) gameSound.log.length = 0;
  });
const put = (page: Page, x: number) =>
  page.evaluate((to) => {
    if (greyLevel) greyLevel.level.mouse.x = to;
  }, x);

/** Highest sample that leaves the page during some time. */
const peak = (page: Page, ms = 300) =>
  page.evaluate(async (length) => {
    const { ears } = globalThis as unknown as { ears: AnalyserNode };
    const samples = new Float32Array(ears.fftSize);
    let highest = 0;
    const end = performance.now() + length;
    while (performance.now() < end) {
      ears.getFloatTimeDomainData(samples);
      for (const sample of samples) {
        highest = Math.max(highest, Math.abs(sample));
      }
      await new Promise(requestAnimationFrame);
    }
    return highest;
  }, ms);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (
      this: AudioNode,
      ...args: unknown[]
    ) {
      if (args[0] instanceof AudioDestinationNode) {
        const ears = this.context.createAnalyser();
        ears.fftSize = 8192;
        Object.assign(globalThis, { ears });
        Reflect.apply(connect, this, [ears]);
      }
      return Reflect.apply(connect, this, args);
    } as typeof connect;
  });
});

test('title and level: one song that goes on, steps, pause and volumes', async ({
  page,
}) => {
  await openGame(page);
  const { keyboard } = page;
  await keyboard.press('ArrowDown');
  await until(page, "s.music === 'music_explore' && s.bedVolume > 0");
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
  // The sound of the first key is dropped if the browser takes long to allow
  // audio, so it is the second one that has to be heard.
  await keyboard.press('ArrowUp');
  await until(page, "log.includes('ui_move')");
  await play(page);
  expect(await log(page)).toContain('ui_confirm');
  expect((await state(page))?.music).toBe('music_explore');

  await clearLog(page);
  await keyboard.down('KeyD');
  await until(page, "log.filter((id) => id === 'mouse_step').length >= 3");
  await keyboard.press('Space');
  await until(page, "log.includes('mouse_land')");
  expect(await log(page)).toContain('mouse_jump');
  await keyboard.up('KeyD');

  // The pause is silent, apart from the menu.
  await keyboard.press('Escape');
  await inMenu(page, "m?.page === 'pause'");
  await until(page, 's.paused && s.music === null && s.effects.length === 0');
  await page.waitForTimeout(300);
  expect(await peak(page, 600)).toBe(0);
  // The click is short: listen from before the key, or a slow frame hides it.
  const click = peak(page, 2000);
  await keyboard.press('ArrowDown');
  expect(await click).toBeGreaterThan(0);
  await keyboard.press('Enter');
  await inMenu(page, "m?.page === 'options'");
  // Up from the first row: back, reset, effects, music.
  for (const item of ['menu_back', 'opt_reset', 'opt_sfx', 'opt_music']) {
    await keyboard.press('ArrowUp');
    await inMenu(page, `m?.item === '${item}'`);
  }
  for (let i = 0; i < 7; i++) {
    await keyboard.press('ArrowLeft');
    await page.waitForTimeout(80);
  }
  await keyboard.press('Escape');
  await inMenu(page, "m?.page === 'pause'");
  await keyboard.press('Escape');
  await until(page, "!s.paused && s.music === 'music_explore'");
  await until(page, 's.musicVolume === 0 && s.bedVolume > 0');
});

test('ink, blots and the quiet room, where the music fades', async ({
  page,
}) => {
  await openGame(page);
  await play(page);
  const { keyboard } = page;
  await until(page, "s.music === 'music_explore'");

  await put(page, 3560);
  await keyboard.down('KeyD');
  await until(page, 'm.x > 3650');
  await keyboard.up('KeyD');
  expect(await log(page)).toContain('puddle_enter');
  // A jump cancels the absorption and its sound.
  await keyboard.press('KeyK');
  await until(page, "s.effects.includes('absorb_start')");
  await keyboard.press('Space');
  await until(page, "!s.effects.includes('absorb_start')", 2000);
  expect(await log(page)).not.toContain('absorb_done');
  await until(page, 'm.grounded && m.vx === 0');
  await keyboard.press('KeyK');
  await until(page, "log.includes('absorb_done')");

  await put(page, 6690);
  await keyboard.press('KeyJ');
  await until(page, "log.includes('blot_hit')");
  expect(await log(page)).toContain('mouse_swing_charged');
  await page.evaluate(() => {
    if (greyLevel) greyLevel.level.blots.big.health = 1;
  });
  await until(page, 'm.action === null');
  await keyboard.press('KeyJ');
  await until(page, "log.includes('blot_break')");
  expect(await log(page)).toContain('mouse_swing');

  const full = (await state(page))?.musicVolume ?? 0;
  await put(page, 7650);
  await keyboard.down('KeyD');
  await until(page, 'l.healthShown');
  await until(page, `s.musicVolume < ${full * 0.7}`);
  await until(page, 's.music === null');
  // The room keeps the sound of the place.
  expect((await state(page))?.bedVolume).toBeGreaterThan(0);
  await until(page, "log.includes('checkpoint')");
  await keyboard.up('KeyD');
});

test('the fight: its music, warnings, retry, title and victory', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openGame(page);
  await play(page);
  const { keyboard } = page;
  const enter = async () => {
    await put(page, 8900);
    await keyboard.down('KeyD');
    await until(page, 'l.arenaClosed');
    await keyboard.up('KeyD');
  };
  await enter();
  await until(page, "s.music === 'music_boss'");
  expect(await log(page)).toEqual(
    expect.arrayContaining(['arena_close', 'boss_appear']),
  );
  // Lower under the roar and the warnings, and whole again after them.
  const full = 0.9 * 0.65 * 0.7;
  await until(page, `Math.abs(s.musicVolume - ${full * 0.75}) < 0.001`);
  await until(page, "log.includes('boss_warn_1')");
  await until(page, "log.includes('boss_slam')");
  await until(page, `Math.abs(s.musicVolume - ${full}) < 0.001`);
  await until(page, "log.includes('boss_tired')");
  await until(page, "log.includes('boss_warn_2')");
  await until(page, "log.includes('boss_drop_launch')");
  await until(page, "log.includes('boss_drop_land')");
  await until(page, "log.includes('boss_wave') || m.action === 'derrota'");
  expect(await log(page)).toContain('mouse_hurt');

  // A defeat stops the music, and nothing of the fight follows the mouse.
  await page.evaluate(() => {
    if (greyLevel) greyLevel.level.mouse.health = 1;
  });
  await inMenu(page, "m?.page === 'defeat'");
  expect(await log(page)).toContain('mouse_defeat');
  await until(page, 's.music === null');
  await keyboard.press('Enter');
  await inMenu(page, 'm === null');
  await until(
    page,
    "s.effects.every((id) => id.startsWith('ui_') || id.startsWith('ambient_'))",
    1000,
  );
  expect((await state(page))?.music).toBeNull();

  // Leaving in the middle of the roar: only the title is heard.
  await enter();
  await until(
    page,
    "s.music === 'music_boss' && s.effects.includes('boss_appear')",
  );
  await keyboard.press('Escape');
  await inMenu(page, "m?.page === 'pause'");
  await keyboard.press('ArrowUp');
  await inMenu(page, "m?.item === 'menu_quit'");
  await keyboard.press('Enter');
  await inMenu(page, "m?.page === 'title'");
  await until(page, "s.music === 'music_explore' && !s.paused");
  expect((await state(page))?.effects).not.toContain('boss_appear');

  await play(page, 'easy');
  await clearLog(page);
  await enter();
  await page.evaluate(() => {
    if (greyLevel?.level.fight) greyLevel.level.fight.health = 9;
  });
  // Hits too early, and then in the pause until the monster falls.
  await keyboard.down('KeyD');
  await until(page, 'm.x > 8960 + 860');
  await keyboard.up('KeyD');
  await until(page, "f.state === 'telegraph'");
  await keyboard.press('KeyJ');
  await until(page, "log.includes('boss_block')");
  for (const [left, heard] of [
    [9, 'boss_hurt'],
    [1, 'boss_defeat'],
  ] as const) {
    await until(page, "f.state === 'tired' && m.action === null");
    await page.evaluate((health) => {
      if (!greyLevel?.level.fight) return;
      greyLevel.level.fight.health = health;
      greyLevel.level.mouse.health = 5;
      greyLevel.level.mouse.x = 8960 + 860;
    }, left);
    await keyboard.down('KeyD');
    await keyboard.press('KeyJ');
    await until(page, `log.includes('${heard}')`);
    await keyboard.up('KeyD');
    if (left > 1) await until(page, "log.includes('boss_phase_2')");
  }
  await until(page, 's.music === null');
  await inMenu(page, "m?.page === 'win'");
  await until(page, "log.includes('victory')");
  await keyboard.press('Enter');
  await inMenu(page, 'm === null');
  await until(
    page,
    "s.music === 'music_explore' && !s.effects.includes('victory')",
  );
});

test('a hidden page is silent at once and comes back in the pause', async ({
  page,
}) => {
  await openGame(page);
  await play(page);
  await until(page, "s.music === 'music_explore'");
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => value,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      return gameSound?.state();
    }, hidden);
  expect(await setHidden(true)).toMatchObject({ paused: true, music: null });
  await setHidden(false);
  await inMenu(page, "m?.page === 'pause'");
  await page.waitForTimeout(300);
  expect(await state(page)).toMatchObject({ paused: true, music: null });
  await page.keyboard.press('Escape');
  await until(page, "s.music === 'music_explore'");
});

test('the sound of the fight is not in the first load', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  const has = (name: string) => asked.some((url) => url.includes(name));
  await openGame(page);
  await page.waitForLoadState('networkidle');
  expect(has('musica-explorar')).toBe(true);
  expect(has('musica-pelea')).toBe(false);
  await play(page);
  await expect.poll(() => has('musica-pelea')).toBe(true);
  await expect.poll(() => has('victoria')).toBe(true);
});
