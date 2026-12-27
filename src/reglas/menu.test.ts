import { expect, test } from 'vitest';
import { nextItem, PAGES } from './menu';

test('the selection goes through every row and around', () => {
  for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
    const [[first]] = PAGES[page];
    let item = first;
    const seen = PAGES[page].map(() => {
      item = nextItem(page, item, 'down');
      return item;
    });
    expect(new Set(seen).size).toBe(PAGES[page].length);
    expect(item).toBe(first);
    expect(nextItem(page, first, 'up')).toBe(PAGES[page].at(-1)?.[0]);
  }
});

test('the two columns of controls', () => {
  expect(nextItem('options', 'key:jump', 'right')).toBe('pad:jump');
  expect(nextItem('options', 'pad:jump', 'right')).toBe('pad:jump');
  expect(nextItem('options', 'pad:jump', 'down')).toBe('pad:hit');
  expect(nextItem('options', 'pad:absorb', 'down')).toBe('opt_music');
});
