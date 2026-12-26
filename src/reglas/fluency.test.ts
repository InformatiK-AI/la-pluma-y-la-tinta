import { expect, test } from 'vitest';
import { Fluency } from './fluency';

/** Plays frames of the given lengths after the warm-up. */
const measure = (lengths: number[]) => {
  const fluency = new Fluency();
  let now = 0;
  fluency.frame(now);
  for (const length of [...Array(100).fill(10), ...lengths]) {
    now += length;
    fluency.frame(now);
  }
  return { fluency, now };
};
const frames = (count: number, slowEvery: number) =>
  Array.from({ length: count }, (_, i) => (i % slowEvery === 0 ? 33.4 : 16.7));

test('95 % of the frames in 20 ms or less passes', () => {
  const { result } = measure(frames(1000, 20)).fluency;
  expect(result.smooth).toBe(0.95);
  expect(result.passed).toBe(true);
  expect(result.worstMs).toBeCloseTo(33.4);
  expect(measure(frames(1000, 19)).fluency.result.passed).toBe(false);
});

test('it does not judge before ten seconds', () => {
  expect(new Fluency().result.passed).toBeNull();
  expect(measure(frames(500, 20)).fluency.result.passed).toBeNull();
});

test('loading and a hidden tab do not count as slow frames', () => {
  const loading = new Fluency();
  loading.frame(0);
  loading.frame(900);
  expect(loading.result.measuredMs).toBe(0);

  const { fluency, now } = measure(frames(1000, 1000));
  fluency.skip();
  fluency.frame(now + 60_000);
  fluency.frame(now + 60_016);
  expect(fluency.result.worstMs).toBeCloseTo(33.4);
});
