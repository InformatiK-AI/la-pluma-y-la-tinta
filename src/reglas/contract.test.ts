import { expect, test } from 'vitest';
import { helpScale } from './contract';

test('the first two attempts run at normal speed', () => {
  expect([1, 2].map(helpScale)).toEqual([1, 1]);
});

test('help starts at the third attempt and does not grow', () => {
  expect([3, 4, 10].map(helpScale)).toEqual([1.2, 1.2, 1.2]);
});
