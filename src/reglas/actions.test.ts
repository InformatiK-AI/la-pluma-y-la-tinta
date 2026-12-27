import { expect, test } from 'vitest';
import {
  ActionReader,
  DEFAULT_CONTROLS,
  key,
  type PadLike,
  padControls,
} from './actions';

const pad = (buttons: number[] = [], x = 0): PadLike => ({
  axes: [x, 0],
  buttons: Array.from({ length: 17 }, (_, i) => ({
    pressed: buttons.includes(i),
  })),
});
const reader = () => new ActionReader(DEFAULT_CONTROLS);

test('each keyboard key of the contract reaches its action', () => {
  for (const [code, action] of [
    ['Space', 'jump'],
    ['KeyJ', 'hit'],
    ['KeyK', 'absorb'],
  ] as const) {
    const actions = reader();
    actions.down(key(code));
    const { pressed } = actions.read([]);
    expect([...pressed]).toEqual([action]);
  }
  for (const [code, move] of [
    ['ArrowLeft', -1],
    ['KeyA', -1],
    ['ArrowRight', 1],
    ['KeyD', 1],
  ] as const) {
    const actions = reader();
    actions.down(key(code));
    expect(actions.read([]).move).toBe(move);
  }
});

test('each gamepad control of the contract reaches its action', () => {
  for (const [button, action] of [
    [0, 'jump'],
    [2, 'hit'],
    [1, 'absorb'],
  ] as const) {
    expect([...reader().read([pad([button])]).pressed]).toEqual([action]);
  }
  expect(reader().read([pad([14])]).move).toBe(-1);
  expect(reader().read([pad([15])]).move).toBe(1);
  expect(reader().read([pad([], -0.8)]).move).toBe(-1);
  expect(reader().read([pad([], 0.8)]).move).toBe(1);
  expect(reader().read([pad([], 0.2)]).move).toBe(0);
});

test('a press counts once while it is held', () => {
  const actions = reader();
  actions.down(key('Space'));
  expect(actions.read([]).pressed.has('jump')).toBe(true);
  // The keyboard repeats the event while the key is held.
  actions.down(key('Space'));
  expect(actions.read([]).pressed.has('jump')).toBe(false);
  expect(actions.read([pad([2])]).pressed.has('hit')).toBe(true);
  expect(actions.read([pad([2])]).pressed.has('hit')).toBe(false);
  actions.read([pad()]);
  expect(actions.read([pad([2])]).pressed.has('hit')).toBe(true);
});

test('a tap shorter than a frame is not lost', () => {
  const actions = reader();
  actions.down(key('Space'));
  actions.up(key('Space'));
  expect(actions.read([]).pressed.has('jump')).toBe(true);
  expect(actions.read([]).pressed.has('jump')).toBe(false);
});

test('with both directions held, the last one wins', () => {
  const actions = reader();
  actions.down(key('KeyD'));
  expect(actions.read([]).move).toBe(1);
  actions.down(key('KeyA'));
  expect(actions.read([]).move).toBe(-1);
  actions.up(key('KeyA'));
  expect(actions.read([]).move).toBe(1);
});

test('losing the focus or the gamepad releases everything', () => {
  const actions = reader();
  actions.down(key('KeyD'));
  actions.releaseKeys();
  expect(actions.read([]).move).toBe(0);
  expect(actions.read([pad([15])]).move).toBe(1);
  expect(actions.read([null]).move).toBe(0);
});

test('other controls can be given to an action', () => {
  const actions = new ActionReader({
    ...DEFAULT_CONTROLS,
    jump: [key('KeyW'), padControls.button(3)],
  });
  actions.down(key('Space'));
  expect(actions.read([]).pressed.size).toBe(0);
  actions.down(key('KeyW'));
  expect(actions.read([]).pressed.has('jump')).toBe(true);
  expect(actions.read([pad([3])]).pressed.has('jump')).toBe(true);
});

test('a key held since before only moves', () => {
  const actions = reader();
  actions.down(key('Space'), true);
  actions.down(key('KeyD'), true);
  const { pressed, move } = actions.read([]);
  expect(pressed.size).toBe(0);
  expect(move).toBe(1);
});

test('controls without an action are heard too, to assign them', () => {
  const actions = reader();
  actions.down(key('KeyQ'));
  expect([...actions.read([pad([5])]).controls].sort()).toEqual([
    'key:KeyQ',
    'pad:button5',
  ]);
  expect(actions.read([pad([5])]).controls.size).toBe(0);
});
