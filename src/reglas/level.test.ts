import { expect, test } from 'vitest';
import { DEFEAT_MS } from './fight';
import {
  ARENA_X,
  BLOCKS,
  BLOTS,
  CHECKPOINT_X,
  cracksOf,
  createLevel,
  FLOORS,
  fightTextOf,
  followX,
  GATE_X,
  GROUND,
  isDefeated,
  LEVEL_WIDTH,
  type Level,
  MONSTER_BOX,
  musicOf,
  nextJourney,
  PUDDLES,
  QUIET_X,
  retryLevel,
  solidsOf,
  stepLevel,
} from './level';
import {
  hurtMouse,
  type MouseInput,
  mouseBody,
  NO_INPUT,
  overlaps,
  STEP_MS,
} from './mouse';

const press = (level: Level, input: Partial<MouseInput> = {}) =>
  stepLevel(level, { ...NO_INPUT, ...input });
const run = (level: Level, ms: number, input: Partial<MouseInput> = {}) => {
  for (let i = 0; i < Math.round(ms / STEP_MS); i++) press(level, input);
};
const at = (x: number) => {
  const level = createLevel();
  level.mouse.x = x;
  press(level);
  return level;
};
const hit = (level: Level) => {
  press(level, { hit: true });
  run(level, 720);
};

/**
 * A player that only knows to go right, jump what is in front and hit what does
 * not let it through. If it always arrives, nobody can get stuck.
 */
function walk(level: Level, { absorb = false, jumpGaps = true } = {}) {
  const { mouse } = level;
  const solids = solidsOf(level);
  const ahead = { ...mouseBody(mouse) };
  ahead.right += 12;
  const wall = solids.find((solid) => overlaps(ahead, solid));
  const blot = Object.values(BLOTS).find(({ box }) => box === wall);
  if (blot) return press(level, { move: 1, hit: mouse.action === null });
  const wantsInk = mouse.action === 'absorber' || !mouse.charged;
  const inside = PUDDLES.some(
    ({ left }, i) => level.puddles[i] === null && Math.abs(mouse.x - left) < 48,
  );
  if (absorb && wantsInk && inside) return press(level, { absorb: true });
  const foot = { left: mouse.x, right: mouse.x + 20, top: 0, bottom: 601 };
  const gap = mouse.y === GROUND && !solids.some((s) => overlaps(foot, s));
  const jump = mouse.grounded && (wall !== undefined || (gap && jumpGaps));
  press(level, { move: 1, jump });
}
/** Returns the time it takes to arrive, in ms. */
function finish(level: Level, options?: Parameters<typeof walk>[1]): number {
  for (let ms = 0; ms < 120_000; ms += STEP_MS) {
    if (level.arenaClosed) return ms;
    walk(level, options);
  }
  throw new Error(`Stuck at x = ${level.mouse.x}, y = ${level.mouse.y}`);
}

/** Repeatable random numbers from 0 to 1. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

test('the ground covers the level and only the three gaps are lower', () => {
  const ground = [...FLOORS].sort((a, b) => a.left - b.left);
  expect(ground[0].left).toBe(0);
  expect(ground.at(-1)?.right).toBe(LEVEL_WIDTH);
  for (const [i, floor] of ground.slice(1).entries()) {
    expect(floor.left).toBe(ground[i].right);
  }
  const low = ground.filter(({ top }) => top > GROUND);
  expect(low.map(({ left, right }) => right - left)).toEqual([112, 140, 120]);
  expect(low.every(({ top }) => top === 690)).toBe(true);
});

test('no obstacle asks for more than the longest jump of the design', () => {
  for (const { left, top } of BLOCKS) {
    const before = BLOCKS.find(({ right }) => right === left);
    expect((before?.top ?? GROUND) - top).toBeLessThanOrEqual(90);
  }
});

test('the level can be finished with normal hits only', () => {
  const level = createLevel();
  finish(level);
  expect(level.blots.thin.health).toBe(0);
  expect(level.blots.big.health).toBe(0);
});

test('the level can be finished absorbing ink, and falling into every gap', () => {
  finish(createLevel(), { absorb: true });
  finish(createLevel(), { jumpGaps: false });
});

test('there is no place to get stuck: every spot leads to the end', () => {
  for (let x = 24; x < ARENA_X; x += 16) {
    const level = createLevel();
    level.mouse.x = x;
    const under = [...FLOORS, ...BLOCKS]
      .filter(({ left, right }) => x + 24 > left && x - 24 < right)
      .map(({ top }) => top);
    level.mouse.y = Math.min(...under);
    const inBlot = Object.values(BLOTS).some(({ box }) =>
      overlaps(mouseBody(level.mouse), box),
    );
    if (!inBlot) finish(level);
  }
});

test('after any mess the way to the end is still open', () => {
  const visited = new Set<number>();
  for (let seed = 1; seed <= 150; seed++) {
    const random = randomFrom(seed * 7919);
    const level = createLevel();
    // Different starts, so that the mess happens in the whole level.
    level.mouse.x = [160, 1300, 2600, 3500, 4100, 4500, 6300, 7300][seed % 8];
    if (level.mouse.x > 4256) level.blots.thin.health = 0;
    let input = NO_INPUT;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 12 === 0) {
        input = {
          ...NO_INPUT,
          move: ([-1, 0, 1, 1] as const)[(random() * 4) | 0],
        };
      }
      press(level, {
        ...input,
        jump: random() < 0.04,
        hit: random() < 0.03,
        absorb: random() < 0.02,
      });
      visited.add(Math.floor(level.mouse.x / 640));
      const body = mouseBody(level.mouse);
      if (solidsOf(level).some((solid) => overlaps(body, solid))) {
        throw new Error(`Inside a solid at x = ${level.mouse.x}`);
      }
    }
    finish(level);
  }
  // The mess itself has to cover the level, or this proves nothing.
  expect(visited.size).toBe(LEVEL_WIDTH / 640);
  // 150 games of 40 s: a shared runner can need more than the default 5 s.
}, 30_000);

test('blots cannot be jumped, and break with the hits of the design', () => {
  for (const [name, hits, charged] of [
    ['thin', 2, 1],
    ['big', 6, 3],
  ] as const) {
    const start = () => at(BLOTS[name].box.left - 40);
    const jumper = start();
    for (let i = 0; i < 300; i++) press(jumper, { move: 1, jump: true });
    expect(jumper.mouse.x).toBe(BLOTS[name].box.left - 24);

    const normal = start();
    for (let i = 1; i <= hits; i++) {
      hit(normal);
      expect(normal.blots[name].health).toBe(hits - i);
    }
    const strong = start();
    for (let i = 1; i <= charged; i++) {
      strong.mouse.charged = true;
      hit(strong);
      expect(strong.mouse.charged).toBe(false);
      expect(strong.blots[name].health).toBe(hits - 2 * i);
    }
  }
});

test('each charged hit opens a whole stage of cracks in the big blot', () => {
  expect([6, 5, 4, 3, 2, 1].map((n) => cracksOf('big', n))).toEqual([
    0, 0, 1, 1, 2, 2,
  ]);
  expect([2, 1].map((n) => cracksOf('thin', n))).toEqual([0, 1]);
});

test('each puddle slows, charges and returns after 3000 ms', () => {
  for (const [i, { left }] of PUDDLES.entries()) {
    const level = at(left + 20);
    run(level, 300, { move: 1 });
    expect(level.mouse.vx).toBe(150);
    press(level, { absorb: true });
    run(level, 617);
    expect(level.mouse.charged).toBe(true);
    expect(level.puddles.map((away) => away === null)).toEqual(
      PUDDLES.map((_, j) => j !== i),
    );
    run(level, 2900);
    expect(level.puddles[i]).not.toBeNull();
    run(level, 150);
    expect(level.puddles[i]).toBeNull();
  }
});

test('tips appear in their place and leave when done', () => {
  const level = createLevel();
  run(level, 5000);
  expect(level.tip).toBe('tip_move');
  press(level, { move: 1 });
  expect(level.tip).toBeNull();

  level.mouse.x = 660;
  press(level);
  expect(level.tip).toBe('tip_jump');
  press(level, { jump: true });
  expect(level.tip).toBeNull();

  level.mouse.x = 3700;
  run(level, 800);
  expect(level.tip).toBe('tip_absorb');
  press(level, { absorb: true });
  run(level, 300);
  expect(level.tip).toBe('tip_absorb');
  run(level, 320);
  expect(level.tip).toBeNull();

  level.mouse.x = 4120;
  press(level);
  expect(level.tip).toBe('tip_hit');
  hit(level);
  expect(level.tip).toBeNull();

  level.mouse.x = 6680;
  press(level);
  hit(level);
  expect(level.tip).toBe('tip_charged');
  level.mouse.charged = true;
  hit(level);
  expect(level.tip).toBeNull();
});

test('a tip that was not followed returns with the mouse', () => {
  const level = at(660);
  expect(level.tip).toBe('tip_jump');
  level.mouse.x = 1100;
  press(level);
  expect(level.tip).toBeNull();
  level.mouse.x = 700;
  press(level);
  expect(level.tip).toBe('tip_jump');
});

test('health, inkwell and final room start at their place', () => {
  const level = at(QUIET_X - 10);
  expect(level.healthShown).toBe(false);
  level.mouse.x = CHECKPOINT_X - 10;
  press(level);
  expect(level.healthShown).toBe(true);
  expect(level.checkpointMs).toBeNull();
  level.mouse.x = GATE_X - 1;
  press(level);
  expect(level.checkpointMs).not.toBeNull();
  expect(level.arenaClosed).toBe(false);
  run(level, 100, { move: 1 });
  expect(level.arenaClosed).toBe(true);
});

test('in the final room the mouse moves from x = 24 to x = 872', () => {
  const level = at(GATE_X);
  run(level, 3000, { move: -1 });
  expect(level.mouse.x - ARENA_X).toBe(24);
  for (let i = 0; i < 400; i++) press(level, { move: 1, jump: true });
  expect(level.mouse.x - ARENA_X).toBe(872);
  expect(MONSTER_BOX.left - ARENA_X).toBe(896);
});

test('after a defeat it returns to the inkwell, whole, and can go in again', () => {
  const level = at(GATE_X);
  level.mouse.charged = true;
  while (level.mouse.health > 0) {
    hurtMouse(level.mouse, MONSTER_BOX.left);
    level.mouse.invulnerableMs = 0;
  }
  run(level, 1180);
  expect(isDefeated(level)).toBe(false);
  run(level, 40);
  expect(isDefeated(level)).toBe(true);
  retryLevel(level);
  expect(level.mouse).toMatchObject({
    x: CHECKPOINT_X,
    health: 4,
    charged: false,
  });
  expect(level).toMatchObject({ arenaClosed: false, fight: null, attempt: 2 });
  finish(level);
  expect(level.fight?.attempt).toBe(2);
});

test('another mode can be chosen after a defeat, and attempts add up', () => {
  const level = createLevel('normal');
  expect(level.mouse.health).toBe(4);
  retryLevel(level, 'hard');
  expect(level).toMatchObject({ difficulty: 'hard', attempt: 2 });
  expect(level.mouse.health).toBe(3);
  retryLevel(level, 'easy');
  finish(level);
  // Two defeats in other modes already bring the help.
  expect(fightTextOf(level)).toBe('help');
});

test('the attempts survive leaving, and start again after a victory', () => {
  expect(nextJourney(undefined, 'hard')).toMatchObject({
    ...{ difficulty: 'hard', attempt: 1 },
  });
  const lost = createLevel('easy');
  retryLevel(lost);
  retryLevel(lost);
  expect(nextJourney(lost, 'normal').attempt).toBe(3);

  // Leaving in the middle of the fight neither adds nor forgets.
  lost.mouse.x = GATE_X;
  press(lost);
  expect(nextJourney(lost, 'easy').attempt).toBe(3);

  // The victory counts when the fall of the monster has been seen whole.
  if (!lost.fight) throw new Error('The fight did not start');
  lost.fight.state = 'defeat';
  lost.fight.stateMs = 0;
  run(lost, DEFEAT_MS - 50);
  expect(nextJourney(lost, 'easy').attempt).toBe(3);
  run(lost, 100);
  const again = nextJourney(lost, 'hard');
  expect(again).toMatchObject({ difficulty: 'hard', attempt: 1, fight: null });
  expect(again.mouse.health).toBe(3);
});

test('the text of the first fight lasts 3000 ms', () => {
  const level = at(GATE_X);
  expect(fightTextOf(level)).toBe('tip_boss');
  run(level, 2950);
  expect(fightTextOf(level)).toBe('tip_boss');
  run(level, 100);
  expect(fightTextOf(level)).toBeNull();
  const later = createLevel('normal', 2);
  later.mouse.x = GATE_X;
  press(later);
  expect(fightTextOf(later)).toBeNull();
});

test('each step tells what happened, once', () => {
  const level = createLevel();
  const heard: Record<string, number> = {};
  for (let i = 0; i < 60 * 120 && !level.arenaClosed; i++) {
    walk(level, { absorb: true });
    for (const event of level.events) heard[event] = (heard[event] ?? 0) + 1;
  }
  // Two of the four puddles are absorbed from their edge, without going in.
  expect(heard).toMatchObject({
    ...{ blot_break: 2, checkpoint: 1, arena_close: 1, boss_appear: 1 },
    ...{ absorb_start: heard.absorb_done, puddle_enter: 2 },
  });
  // Walking off an edge also ends in a landing.
  expect(heard.mouse_land).toBeGreaterThan(heard.mouse_jump);
  expect(heard.mouse_step).toBeGreaterThan(40);
  expect(heard.mouse_swing_charged).toBeGreaterThan(1);
});

test('the music stops in the quiet room and returns with the monster', () => {
  const level = at(QUIET_X - 10);
  expect(musicOf(level)).toBe('music_explore');
  level.mouse.x = QUIET_X;
  press(level);
  expect(musicOf(level)).toBeNull();
  level.mouse.x = GATE_X;
  press(level);
  expect(musicOf(level)).toBe('music_boss');
  retryLevel(level);
  expect(musicOf(level)).toBeNull();
});

test('the screen follows the mouse without leaving the level', () => {
  expect(followX(160)).toBe(0);
  expect(followX(5000)).toBe(4360);
  expect(followX(LEVEL_WIDTH)).toBe(ARENA_X);
});
