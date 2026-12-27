import { expect, test } from 'vitest';
import { DEFAULT_CONTROLS, key, padControls } from './actions';
import {
  assign,
  canAssign,
  DEFAULT_SETTINGS,
  parseSettings,
  setVolume,
} from './settings';

const { button, axis } = padControls;

test('a new key replaces the ones of that action, not its buttons', () => {
  const { left, right } = assign(DEFAULT_CONTROLS, 'left', key('KeyQ'));
  expect([...left].sort()).toEqual(
    [key('KeyQ'), axis(0, -1), button(14)].sort(),
  );
  expect(right).toEqual(DEFAULT_CONTROLS.right);
});

test('a key in use is swapped', () => {
  const swapped = assign(DEFAULT_CONTROLS, 'jump', key('KeyJ'));
  expect(swapped.jump).toContain(key('KeyJ'));
  expect(swapped.jump).not.toContain(key('Space'));
  expect(swapped.hit).toContain(key('Space'));
  expect(swapped.hit).not.toContain(key('KeyJ'));
  expect(swapped.hit).toContain(button(2));
  // It only takes one of the two keys of the other action.
  const partial = assign(DEFAULT_CONTROLS, 'jump', key('KeyD'));
  expect(partial.right).toEqual(
    expect.arrayContaining([key('ArrowRight'), key('Space')]),
  );
  expect(partial.right).not.toContain(key('KeyD'));
  const pads = assign(DEFAULT_CONTROLS, 'hit', button(0));
  expect(pads.jump).toEqual([key('Space'), button(2)]);
});

test('Escape and Start cannot be assigned', () => {
  for (const control of [key('Escape'), button(9), key('F5'), key(''), 'x']) {
    expect(canAssign(control), control).toBe(false);
    expect(assign(DEFAULT_CONTROLS, 'jump', control)).toBe(DEFAULT_CONTROLS);
  }
  expect(canAssign(key('KeyF'))).toBe(true);
  expect(canAssign(key('Enter'))).toBe(true);
});

test('volumes stay between 0 and 10', () => {
  expect([-1, 0, 7, 11].map(setVolume)).toEqual([0, 0, 7, 10]);
});

test('settings survive being saved, and damaged ones are ignored', () => {
  const changed = {
    controls: assign(DEFAULT_CONTROLS, 'jump', key('KeyW')),
    volumes: { music: 0, sfx: 3 },
  };
  expect(parseSettings(JSON.stringify(changed))).toEqual(changed);
  for (const text of [
    ...[null, '', 'null', '{', '[]', '7'],
    ...['{"controls":{"jump":"x"}}', '{"volumes":{"music":"loud"}}'],
    JSON.stringify({
      controls: { ...DEFAULT_CONTROLS, jump: DEFAULT_CONTROLS.hit },
    }),
  ]) {
    expect(parseSettings(text), String(text)).toEqual(DEFAULT_SETTINGS);
  }
  expect(parseSettings('{"volumes":{"music":99}}').volumes).toEqual({
    ...{ music: 10, sfx: 8 },
  });
});
