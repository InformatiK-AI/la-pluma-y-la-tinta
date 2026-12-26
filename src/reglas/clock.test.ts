import { expect, test } from 'vitest';
import { StepClock } from './clock';
import { STEP_MS } from './mouse';

const total = (frameMs: number, frames: number) => {
  const clock = new StepClock(STEP_MS);
  let steps = 0;
  for (let i = 0; i < frames; i++) steps += clock.advance(frameMs, false);
  return steps;
};

test('the game runs at the same pace on every screen', () => {
  expect(total(1000 / 60, 600)).toBeCloseTo(600, -1);
  expect(total(1000 / 144, 1440)).toBeCloseTo(600, -1);
  expect(total(1000 / 30, 300)).toBeCloseTo(600, -1);
});

test('a frame with a press always moves the game, and pays it back', () => {
  const clock = new StepClock(STEP_MS);
  let steps = 0;
  for (let i = 0; i < 2400; i++) {
    const urgent = i % 10 === 0;
    const now = clock.advance(1000 / 240, urgent);
    if (urgent) expect(now).toBeGreaterThanOrEqual(1);
    steps += now;
  }
  expect(steps).toBeGreaterThan(598);
  expect(steps).toBeLessThan(603);
});

test('it says how far the drawing is between two steps', () => {
  const clock = new StepClock(STEP_MS);
  for (let i = 0; i < 50; i++) {
    clock.advance(7, i % 7 === 0);
    expect(clock.blend).toBeGreaterThanOrEqual(0);
    expect(clock.blend).toBeLessThanOrEqual(1);
  }
});

test('a long pause does not make the game jump ahead', () => {
  const clock = new StepClock(STEP_MS);
  expect(clock.advance(5000, false)).toBeLessThanOrEqual(6);
  expect(clock.advance(STEP_MS, false)).toBeLessThanOrEqual(2);
});
