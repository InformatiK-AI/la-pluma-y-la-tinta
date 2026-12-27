import { expect, test } from 'vitest';
import { ARENA_X } from './arena';
import { DIFFICULTIES, type Difficulty } from './contract';
import type { GameEvent } from './events';
import { createFight, type Fight, hazardsOf, isWon } from './fight';
import { createLevel, GATE_X, type Level, stepLevel } from './level';
import { type MouseInput, NO_INPUT, STEP_MS } from './mouse';

const MODES = Object.keys(DIFFICULTIES) as Difficulty[];
type Room = { level: Level; fight: Fight; heard: [number, GameEvent][] };

/** The closed room, with the mouse at a local x that nothing can hurt. */
function enter(difficulty: Difficulty = 'easy', x = 400, attempt = 1): Room {
  const level = createLevel(difficulty, attempt);
  level.mouse.x = GATE_X;
  stepLevel(level, NO_INPUT);
  level.mouse.x = ARENA_X + x;
  if (!level.fight) throw new Error('The fight has not started');
  return { level, fight: level.fight, heard: [] };
}
const press = (room: Room, input: Partial<MouseInput> = {}) => {
  stepLevel(room.level, { ...NO_INPUT, ...input });
  for (const event of room.level.events) {
    room.heard.push([room.fight.totalMs, event]);
  }
};
/** Without damage to the mouse, to watch only the monster. */
const watch = (room: Room, ms: number, input: Partial<MouseInput> = {}) => {
  for (let i = 0; i < Math.round(ms / STEP_MS); i++) {
    room.level.mouse.invulnerableMs = 1000;
    press(room, input);
  }
};
const until = (room: Room, done: (fight: Fight) => boolean, safe = true) => {
  for (let i = 0; i < 60 * 30; i++) {
    if (done(room.fight)) return;
    if (safe) room.level.mouse.invulnerableMs = 1000;
    press(room);
  }
  throw new Error('It never happened');
};
const bossHeard = ({ heard }: Room) =>
  heard.filter(([, name]) => name.startsWith('boss_'));
const warningsIn = (room: Room) =>
  bossHeard(room)
    .map(([, name]) => name)
    .filter((name) => /warn|tired|phase/.test(name))
    .map((name) => name.replace('boss_', '').replace('warn_', ''));
const local = (x: number) => x - ARENA_X;
const middles = ({ fight }: Room) =>
  fight.puddles.map(({ left, right }) => local((left + right) / 2));

test('phase 1 lasts what the contract says in every mode', () => {
  for (const mode of MODES) {
    const { idleMs, attacks } = DIFFICULTIES[mode];
    const room = enter(mode);
    watch(room, 25_000);
    let time = 1500;
    const expected: [number, string][] = [];
    for (const [i, attack] of [...attacks, attacks[0]].entries()) {
      time += idleMs;
      expected.push([time, `boss_warn_${(i % 3) + 1}`]);
      time += attack.telegraphMs + attack.attackMs;
      expected.push([time, 'boss_tired']);
      time += attack.openingMs;
    }
    const seen = bossHeard(room)
      .filter(([, name]) => /warn|tired/.test(name))
      .slice(0, expected.length);
    expect(seen.map(([, name]) => name)).toEqual(expected.map(([, n]) => n));
    for (const [i, [at]] of seen.entries()) {
      expect(Math.abs(at - expected[i][0])).toBeLessThan(STEP_MS * 2);
    }
  }
});

test('help makes warnings and pauses 20 % longer, only in the easy mode', () => {
  const lengths = (room: Room) => {
    until(room, ({ state }) => state === 'telegraph');
    const warning = room.fight.durationMs;
    until(room, ({ state }) => state === 'tired');
    return [warning, room.fight.durationMs].map(Math.round);
  };
  expect(lengths(enter('easy', 400, 3))).toEqual([1320, 2160]);
  expect(lengths(enter('easy', 400, 2))).toEqual([1100, 1800]);
  expect(lengths(enter('normal', 400, 9))).toEqual([950, 1300]);
});

test('phase 2 waits for a new cycle and alternates two pairs', () => {
  const room = enter('normal');
  until(room, ({ state }) => state === 'telegraph');
  room.fight.health = 14;
  watch(room, 16_000);
  expect(warningsIn(room).slice(0, 11)).toEqual([
    ...['1', 'tired', 'phase_2'],
    ...['2', '1', 'tired', '1', '3', 'tired', '2', '1'],
  ]);
});

test('the slam only reaches the mouse near the monster, for 200 ms', () => {
  for (const [x, health] of [
    [735, 5],
    [737, 4],
    [872, 4],
  ]) {
    const room = enter('easy', x);
    until(room, ({ state }) => state === 'tired', false);
    expect(room.level.mouse.health, `x = ${x}`).toBe(health);
  }
  const room = enter('easy', 400);
  until(room, ({ state }) => state === 'attack');
  let steps = 0;
  while (hazardsOf(room.fight).length > 0) {
    press(room);
    steps++;
  }
  expect(steps * STEP_MS).toBeCloseTo(200);
});

test('the drop falls where the mouse was when the warning began', () => {
  const room = enter('easy', 400);
  until(room, ({ target }) => target !== null);
  expect(local(room.fight.target ?? 0)).toBe(400);
  room.level.mouse.x = ARENA_X + 270;
  until(room, ({ splash }) => splash !== null, false);
  expect(local(room.fight.splash?.x ?? 0)).toBe(400);
  // Standing just outside the shadow is safe.
  watch(room, 200);
  expect(room.level.mouse.health).toBe(5);
  const hit = enter('easy', 400);
  until(hit, ({ splash }) => splash !== null, false);
  expect(hit.level.mouse.health).toBe(4);
  expect(hazardsOf(hit.fight)[0].box).toMatchObject({ top: 440, bottom: 600 });
});

test('the target stays in the room and its puddle away from the monster', () => {
  for (const [x, target, puddle] of [
    [24, 96, 96],
    [300, 300, 300],
    [872, 872, 640],
  ]) {
    const room = enter('easy', x);
    until(room, (fight) => fight.target !== null);
    room.fight.puddles = [];
    expect(local(room.fight.target ?? 0)).toBe(target);
    until(room, ({ state }) => state === 'tired');
    expect(middles(room)).toEqual([puddle]);
  }
});

test('the wave crosses the whole room and has to be jumped', () => {
  const still = enter('easy', 300);
  until(still, ({ wave }) => wave !== null, false);
  expect(local(still.fight.wave ?? 0)).toBe(896);
  const born = still.fight.totalMs;
  const { health } = still.level.mouse;
  until(still, ({ wave }) => wave === null, false);
  expect(still.level.mouse.health).toBe(health - 1);
  expect(still.fight.totalMs - born).toBeCloseTo((960 / 420) * 1000, -2);

  const jumper = enter('easy', 300);
  until(jumper, ({ wave }) => wave !== null);
  while ((jumper.fight.wave ?? 0) - jumper.level.mouse.x > 90) press(jumper);
  jumper.level.mouse.invulnerableMs = 0;
  const before = jumper.level.mouse.health;
  press(jumper, { jump: true });
  until(jumper, ({ wave }) => wave === null, false);
  expect(jumper.level.mouse.health).toBe(before);
});

test('there are two puddles at most, and the oldest one goes', () => {
  const room = enter('easy', 200);
  watch(room, 1500 + 800 + 1400 + 1800 + 800 + 1700);
  expect(middles(room)).toEqual([640, 200]);
  room.level.mouse.x = ARENA_X + 300;
  until(room, ({ turn, state }) => turn === 4 && state === 'tired');
  expect(middles(room)).toEqual([200, 640]);
});

test('absorbing a puddle of the fight takes it away and charges the quill', () => {
  const room = enter('easy', 640);
  watch(room, 1500 + 800 + 1400 + 50);
  expect(middles(room)).toEqual([640]);
  press(room, { absorb: true });
  watch(room, 620);
  expect(room.level.mouse.charged).toBe(true);
  expect(room.fight.puddles).toEqual([]);
  expect(room.heard.map(([, name]) => name)).toContain('absorb_done');
});

test('hits only count while it is tired, and a rebound keeps the charge', () => {
  const room = enter('easy', 800);
  room.level.mouse.charged = true;
  press(room, { hit: true });
  watch(room, 720);
  expect(room.fight.health).toBe(16);
  expect(room.level.mouse.charged).toBe(true);
  expect(room.heard.at(-1)?.[1]).toBe('boss_block');

  until(room, ({ state }) => state === 'tired');
  press(room, { hit: true });
  watch(room, 720);
  expect(room.fight.health).toBe(14);
  expect(room.level.mouse.charged).toBe(false);
  press(room, { hit: true });
  watch(room, 470);
  expect(room.fight.health).toBe(13);
});

test('a hit counts when its damage begins inside the pause', () => {
  // The normal hit deals damage from 100 ms on: six steps after the press.
  for (const [left, damage] of [
    [9, 1],
    [4, 0],
  ]) {
    const room = enter('easy', 800);
    until(room, ({ state }) => state === 'tired');
    const ms = room.fight.durationMs - left * STEP_MS;
    until(room, ({ stateMs }) => stateMs >= ms - 1e-6);
    press(room, { hit: true });
    watch(room, 470);
    expect(room.fight.health, `${left} steps left`).toBe(16 - damage);
  }
  // Begun a little before the pause, it rebounds.
  const early = enter('easy', 800);
  until(early, ({ state }) => state === 'attack');
  until(early, ({ stateMs }) => stateMs >= 150);
  press(early, { hit: true });
  watch(early, 300);
  expect(early.fight.state).toBe('tired');
  expect(early.fight.health).toBe(16);
});

test('being hurt does not make the pause longer or shorter', () => {
  const room = enter('easy', 800);
  until(room, ({ state }) => state === 'tired');
  const start = room.fight.totalMs;
  press(room, { hit: true });
  until(room, ({ state }) => state !== 'tired');
  expect(room.fight.health).toBe(15);
  expect(room.fight.totalMs - start).toBeCloseTo(1800, 0);
});

test('at zero everything of the monster disappears and then it is won', () => {
  const room = enter('normal', 800);
  until(room, ({ wave }) => wave !== null);
  until(room, ({ state }) => state === 'tired');
  room.fight.health = 1;
  expect(room.fight.puddles.length).toBeGreaterThan(0);
  press(room, { hit: true });
  watch(room, 150);
  expect(room.fight).toMatchObject({
    ...{ health: 0, state: 'defeat', wave: null, puddles: [] },
  });
  watch(room, 1900);
  expect(isWon(room.fight)).toBe(false);
  watch(room, 300);
  expect(isWon(room.fight)).toBe(true);
  watch(room, 300);
  const ends = room.heard.filter(([, n]) => /victory|defeat/.test(n));
  expect(ends.map(([, name]) => name)).toEqual(['boss_defeat', 'victory']);
});

test('one attack takes one point, and the last one is the defeat', () => {
  const room = enter('hard', 800);
  until(room, () => room.level.mouse.action === 'derrota', false);
  const hurts = room.heard.filter(([, name]) => /^mouse_(hurt|def)/.test(name));
  expect(hurts.map(([, name]) => name)).toEqual([
    'mouse_hurt',
    'mouse_hurt',
    'mouse_defeat',
  ]);
});

test('a new fight always starts whole', () => {
  for (const mode of MODES) {
    expect(createFight(mode, 1).health).toBe(DIFFICULTIES[mode].monsterHealth);
  }
});
