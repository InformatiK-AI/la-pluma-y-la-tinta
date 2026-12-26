import { expect, test } from 'vitest';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  type Difficulty,
  helpScale,
  MOVEMENT,
  PUDDLE,
  TIMING,
} from './contract';

const MODES = Object.keys(DIFFICULTIES) as Difficulty[];
const REACTION_MS = 350;

test('play proposes the normal mode', () => {
  expect(DEFAULT_DIFFICULTY).toBe('normal');
});

test('only the easy mode helps, from the third attempt and without growing', () => {
  expect([1, 2, 3, 10].map((n) => helpScale(n, 'easy'))).toEqual([
    1, 1, 1.2, 1.2,
  ]);
  expect(helpScale(10, 'normal')).toBe(1);
  expect(helpScale(10, 'hard')).toBe(1);
});

test('every attack respects the minimum warning and opening', () => {
  for (const mode of MODES) {
    for (const attack of DIFFICULTIES[mode].attacks) {
      expect(attack.telegraphMs).toBeGreaterThanOrEqual(TIMING.telegraphMs);
      expect(attack.openingMs).toBeGreaterThanOrEqual(TIMING.openingMs);
    }
  }
});

test('slam, ink drop and wave can be escaped in every mode', () => {
  // Worst cases in docs/diseno.md, after a 350 ms reaction.
  const run = MOVEMENT.runSpeed;
  const slow = run * PUDDLE.speedFactor;
  const startUpMs = (speed: number) =>
    (speed / MOVEMENT.acceleration / 2) * 1000;
  // Slam: from the far right of the room to just outside its reach.
  const slamMs = REACTION_MS + startUpMs(run) + (136 / run) * 1000;
  // Ink drop: from the wall to the edge of the shadow, slowed all the way.
  const dropMs = REACTION_MS + startUpMs(slow) + (PUDDLE.width / slow) * 1000;

  for (const mode of MODES) {
    const [slam, drop, wave] = DIFFICULTIES[mode].attacks;
    expect(slamMs).toBeLessThanOrEqual(slam.telegraphMs);
    expect(dropMs).toBeLessThanOrEqual(drop.telegraphMs + drop.attackMs);
    // The wave is jumped: pressing by the end of the warning is enough.
    expect(REACTION_MS).toBeLessThanOrEqual(wave.telegraphMs);
  }
});

test('required jumps in the level stay within 70 % of the reach', () => {
  // Same fixed-step integration as Arcade Physics at 60 Hz.
  const step = 1 / 60;
  let speed = -MOVEMENT.jumpSpeed;
  let y = 0;
  let height = 0;
  let airtime = 0;
  do {
    speed += MOVEMENT.gravity * step;
    y += speed * step;
    height = Math.max(height, -y);
    airtime += step;
  } while (y < -1e-6);

  // Tallest step and widest gap in docs/diseno.md.
  expect(90).toBeLessThanOrEqual(height * 0.7);
  expect(140).toBeLessThanOrEqual(airtime * MOVEMENT.runSpeed * 0.7);
});
