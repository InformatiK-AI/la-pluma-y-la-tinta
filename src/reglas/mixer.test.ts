import { expect, test } from 'vitest';
import { createMix, type Mix, type Song, stepMix } from './mixer';
import { AMBIENCE, isFightSound, MUSIC_DUCK, SOUND_IDS } from './sounds';

/** Runs in frames, as the game does. */
function run(mix: Mix, ms: number, wanted: Song | null, warning = false): Mix {
  const FRAME = 10;
  for (let t = 0; t < ms; t += FRAME) stepMix(mix, wanted, warning, FRAME);
  return mix;
}

test('the exploration music fades in 1500 ms and then there is silence', () => {
  const mix = createMix('music_explore');
  run(mix, 750, null);
  expect(mix.song).toBe('music_explore');
  expect(mix.fade).toBeCloseTo(0.5);
  run(mix, 740, null);
  expect(mix.song).toBe('music_explore');
  run(mix, 10, null);
  expect(mix.song).toBeNull();
});

test('the fight music starts whole and stops soon after the defeat', () => {
  const mix = run(createMix(null), 10, 'music_boss');
  expect(mix).toMatchObject({ song: 'music_boss', fade: 1 });
  run(mix, 400, null);
  expect(mix.song).toBeNull();
});

test('two songs never sound together', () => {
  const mix = createMix('music_explore');
  run(mix, 1490, 'music_boss');
  expect(mix.song).toBe('music_explore');
  run(mix, 10, 'music_boss');
  expect(mix).toMatchObject({ song: 'music_boss', fade: 1 });
});

test('a song that is wanted again before it ends comes back', () => {
  const mix = run(createMix('music_explore'), 700, null);
  run(mix, 1500, 'music_explore');
  expect(mix).toMatchObject({ song: 'music_explore', fade: 1 });
});

test('a warning lowers the music fast and lets it return', () => {
  const mix = createMix('music_boss');
  run(mix, MUSIC_DUCK.attackMs, 'music_boss', true);
  expect(mix.duck).toBeCloseTo(MUSIC_DUCK.level);
  run(mix, MUSIC_DUCK.releaseMs, 'music_boss');
  expect(mix.duck).toBeCloseTo(1);
});

test('the bed is lower only while the fight music plays', () => {
  const mix = run(createMix('music_explore'), 100, 'music_explore');
  expect(mix.bed).toBe(1);
  run(run(mix, 1500, null), 2000, 'music_boss');
  expect(mix.bed).toBeCloseTo(AMBIENCE.bossBedLevel);
  run(mix, 2000, null);
  expect(mix.bed).toBe(1);
});

test('only what is heard in the final room can be loaded later', () => {
  const late = SOUND_IDS.filter(isFightSound);
  expect(late).toContain('music_boss');
  expect(late).toContain('arena_close');
  expect(late).toContain('victory');
  for (const id of ['music_explore', 'ui_move', 'blot_hit', 'checkpoint']) {
    expect(late).not.toContain(id);
  }
});
