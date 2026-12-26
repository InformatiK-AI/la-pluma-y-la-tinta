import { expect, test } from 'vitest';
import {
  helpScale,
  MONSTER_ATTACKS,
  MOVEMENT,
  PUDDLE,
  TIMING,
} from './contract';

test('the first two attempts run at normal speed', () => {
  expect([1, 2].map(helpScale)).toEqual([1, 1]);
});

test('help starts at the third attempt and does not grow', () => {
  expect([3, 4, 10].map(helpScale)).toEqual([1.2, 1.2, 1.2]);
});

test('every attack respects the minimum warning and opening', () => {
  for (const attack of MONSTER_ATTACKS) {
    expect(attack.telegraphMs).toBeGreaterThanOrEqual(TIMING.telegraphMs);
    expect(attack.openingMs).toBeGreaterThanOrEqual(TIMING.openingMs);
  }
});

test('the ink drop can be escaped on foot through a puddle', () => {
  // Worst case in docs/diseno.md: from the wall to the edge of the shadow,
  // slowed all the way, after a 350 ms reaction.
  const speed = MOVEMENT.runSpeed * PUDDLE.speedFactor;
  const startUpMs = (speed / MOVEMENT.acceleration / 2) * 1000;
  const escapeMs = 350 + startUpMs + (PUDDLE.width / speed) * 1000;
  const drop = MONSTER_ATTACKS[1];
  expect(escapeMs).toBeLessThanOrEqual(drop.telegraphMs + drop.attackMs);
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
