import { expect, test } from 'vitest';
import { MOUSE_ANIMATION_MS, MOVEMENT, STRIKE_MS, TIMING } from './contract';
import {
  createMouse,
  hurtMouse,
  isStriking,
  type Mouse,
  type MouseInput,
  NO_INPUT,
  type Place,
  STEP_MS,
  stepMouse,
  strikeZone,
} from './mouse';

const GROUND = 600;
const FLOOR: Place = {
  solids: [{ left: -5000, right: 5000, top: GROUND, bottom: 800 }],
  puddles: [],
};
const PUDDLE = { left: 100, right: 292 };
const WET: Place = { ...FLOOR, puddles: [PUDDLE] };
const LEDGE: Place = {
  solids: [
    { left: -5000, right: 0, top: GROUND, bottom: 800 },
    { left: -5000, right: 5000, top: 1200, bottom: 1300 },
  ],
  puddles: [],
};

const run = (
  mouse: Mouse,
  place: Place,
  ms: number,
  input: Partial<MouseInput> = {},
) => {
  for (let i = 0; i < Math.round(ms / STEP_MS); i++) {
    stepMouse(mouse, { ...NO_INPUT, ...input }, place);
  }
};
const press = (mouse: Mouse, place: Place, input: Partial<MouseInput>) =>
  stepMouse(mouse, { ...NO_INPUT, ...input }, place);

/** Steps until the condition holds and returns the elapsed time. */
const timeUntil = (
  mouse: Mouse,
  place: Place,
  done: () => boolean,
  input: Partial<MouseInput> = {},
) => {
  let ms = 0;
  while (!done()) {
    press(mouse, place, input);
    ms += STEP_MS;
    if (ms > 10_000) throw new Error('It never happened');
  }
  return ms;
};

test('the jump rises at least 129 px and covers at least 200 px', () => {
  const mouse = createMouse(0, GROUND, 5);
  run(mouse, FLOOR, 300, { move: 1 });
  const from = mouse.x;
  let top = GROUND;
  press(mouse, FLOOR, { move: 1, jump: true });
  while (!mouse.grounded) {
    top = Math.min(top, mouse.y);
    press(mouse, FLOOR, { move: 1 });
  }
  expect(GROUND - top).toBeGreaterThanOrEqual(129);
  expect(GROUND - top).toBeCloseTo(138, 0);
  expect(mouse.x - from).toBeGreaterThanOrEqual(200);
  expect(mouse.x - from).toBeCloseTo(235, 0);
});

test('every action answers in the step of the press', () => {
  const start = () => createMouse(100, GROUND, 5);
  const jump = start();
  press(jump, WET, { jump: true });
  expect(jump.y).toBeLessThan(GROUND);
  expect(jump.animation).toBe('saltar');

  const walk = start();
  press(walk, WET, { move: -1 });
  expect(walk.x).toBeLessThan(100);
  expect(walk.facing).toBe(-1);
  expect(walk.animation).toBe('correr');

  const hit = start();
  press(hit, WET, { hit: true });
  expect(hit.animation).toBe('golpe');

  const absorb = start();
  press(absorb, WET, { absorb: true });
  expect(absorb.animation).toBe('absorber');
});

test('it reaches full speed and stops in 125 ms', () => {
  const mouse = createMouse(0, GROUND, 5);
  run(mouse, FLOOR, 133, { move: 1 });
  expect(mouse.vx).toBe(MOVEMENT.runSpeed);
  run(mouse, FLOOR, 133);
  expect(mouse.vx).toBe(0);
});

test('falling speed has a limit', () => {
  const mouse = createMouse(0, -4000, 5);
  run(mouse, FLOOR, 1000);
  expect(mouse.vy).toBe(MOVEMENT.maxFallSpeed);
});

test('a jump still works 100 ms after leaving the edge, not later', () => {
  const leave = () => {
    const mouse = createMouse(-10, GROUND, 5);
    timeUntil(mouse, LEDGE, () => !mouse.grounded, { move: 1 });
    return mouse;
  };
  const inTime = leave();
  run(inTime, LEDGE, TIMING.coyoteMs - 2 * STEP_MS);
  press(inTime, LEDGE, { jump: true });
  expect(inTime.vy).toBeLessThan(0);

  const late = leave();
  run(late, LEDGE, TIMING.coyoteMs);
  press(late, LEDGE, { jump: true });
  expect(late.vy).toBeGreaterThan(0);
});

test('there is no double jump', () => {
  const mouse = createMouse(0, GROUND, 5);
  press(mouse, FLOOR, { jump: true });
  const { vy } = mouse;
  press(mouse, FLOOR, { jump: true });
  expect(mouse.vy).toBeGreaterThan(vy);
});

test('a jump pressed 120 ms before landing is remembered, not earlier', () => {
  const land = (early: number) => {
    const mouse = createMouse(0, GROUND, 5);
    press(mouse, FLOOR, { jump: true });
    const air = timeUntil(mouse, FLOOR, () => mouse.grounded);
    const again = createMouse(0, GROUND, 5);
    press(again, FLOOR, { jump: true });
    run(again, FLOOR, air - early - STEP_MS);
    press(again, FLOOR, { jump: true });
    run(again, FLOOR, early + 2 * STEP_MS);
    return again.grounded;
  };
  expect(land(TIMING.jumpBufferMs - STEP_MS)).toBe(false);
  expect(land(TIMING.jumpBufferMs + 2 * STEP_MS)).toBe(true);
});

test('solid blocks stop it from the side and hold it from above', () => {
  const place: Place = {
    solids: [...FLOOR.solids, { left: 100, right: 200, top: 510, bottom: 600 }],
    puddles: [],
  };
  const mouse = createMouse(0, GROUND, 5);
  run(mouse, place, 1000, { move: 1 });
  expect(mouse.x).toBe(100 - MOVEMENT.bodyWidth / 2);
  expect(mouse.animation).toBe('quieto');
  press(mouse, place, { move: 1, jump: true });
  timeUntil(mouse, place, () => mouse.grounded, { move: 1 });
  expect(mouse.y).toBe(510);
});

test('a puddle halves the speed on the ground, not in the air', () => {
  const mouse = createMouse(120, GROUND, 5);
  run(mouse, WET, 300, { move: 1 });
  expect(mouse.vx).toBe(150);
  press(mouse, WET, { move: 1, jump: true });
  run(mouse, WET, 200, { move: 1 });
  expect(mouse.vx).toBe(300);
});

test('running in a puddle plays at half the pace', () => {
  const dry = createMouse(0, GROUND, 5);
  const wet = createMouse(120, GROUND, 5);
  for (const [mouse, place] of [
    [dry, FLOOR],
    [wet, WET],
  ] as const) {
    run(mouse, place, 200, { move: 1 });
  }
  expect(wet.animationMs).toBeCloseTo(dry.animationMs / 2);
});

test('actions last what the contract says', () => {
  const length = (mouse: Mouse, name: string, input: Partial<MouseInput>) => {
    press(mouse, WET, input);
    expect(mouse.animation).toBe(name);
    return timeUntil(mouse, WET, () => mouse.animation !== name);
  };
  const near = createMouse(120, GROUND, 5);
  expect(length(near, 'golpe', { hit: true })).toBeCloseTo(
    MOUSE_ANIMATION_MS.golpe,
  );
  expect(length(near, 'absorber', { absorb: true })).toBeCloseTo(
    MOUSE_ANIMATION_MS.absorber,
  );
  near.charged = true;
  expect(length(near, 'golpe_cargado', { hit: true })).toBeCloseTo(
    MOUSE_ANIMATION_MS.golpe_cargado,
  );
});

test('each swing deals damage only in its window', () => {
  for (const name of ['golpe', 'golpe_cargado'] as const) {
    const mouse = createMouse(0, GROUND, 5);
    mouse.charged = name === 'golpe_cargado';
    press(mouse, FLOOR, { hit: true });
    const from = timeUntil(mouse, FLOOR, () => isStriking(mouse));
    const length = timeUntil(mouse, FLOOR, () => !isStriking(mouse));
    expect(from).toBeCloseTo(STRIKE_MS[name].from);
    expect(from + length).toBeCloseTo(STRIKE_MS[name].to, -1);
  }
});

test('the strike zone follows the design and mirrors', () => {
  const mouse = createMouse(500, GROUND, 5);
  mouse.action = 'golpe';
  expect(strikeZone(mouse)).toEqual({
    left: 516,
    right: 612,
    top: 496,
    bottom: 592,
  });
  mouse.action = 'golpe_cargado';
  mouse.facing = -1;
  expect(strikeZone(mouse)).toEqual({
    left: 356,
    right: 484,
    top: 480,
    bottom: 600,
  });
});

test('it can walk during a swing without turning', () => {
  const mouse = createMouse(0, GROUND, 5);
  press(mouse, FLOOR, { hit: true });
  run(mouse, FLOOR, 200, { move: -1 });
  expect(mouse.vx).toBe(-300);
  expect(mouse.facing).toBe(1);
  expect(mouse.animation).toBe('golpe');
});

test('a jump cancels a swing before it hits; other keys are ignored', () => {
  const mouse = createMouse(120, GROUND, 5);
  press(mouse, WET, { hit: true });
  run(mouse, WET, 50);
  press(mouse, WET, { hit: true, absorb: true });
  expect(mouse.action).toBe('golpe');
  expect(mouse.actionMs).toBeGreaterThan(50);
  press(mouse, WET, { jump: true });
  expect(mouse.action).toBeNull();
  expect(mouse.animation).toBe('saltar');
});

test('a charged swing cannot be cancelled while it hits', () => {
  const swing = (at: number) => {
    const mouse = createMouse(0, GROUND, 5);
    mouse.charged = true;
    press(mouse, FLOOR, { hit: true });
    run(mouse, FLOOR, at);
    press(mouse, FLOOR, { jump: true });
    return mouse;
  };
  const before = swing(100);
  expect(before.grounded).toBe(false);
  expect(before.charged).toBe(true);
  expect(swing(260).grounded).toBe(true);
  expect(swing(420).grounded).toBe(false);
  // Pressed within 120 ms of the end of the hit: it jumps right after it.
  const kept = swing(320);
  expect(kept.grounded).toBe(true);
  run(kept, FLOOR, 100);
  expect(kept.grounded).toBe(false);
});

test('absorbing takes 600 ms next to a puddle and charges the quill', () => {
  const mouse = createMouse(PUDDLE.left - 48, GROUND, 5);
  press(mouse, WET, { absorb: true });
  run(mouse, WET, 500, { move: 1 });
  expect(mouse.x).toBe(PUDDLE.left - 48);
  expect(mouse.charged).toBe(false);
  run(mouse, WET, 84);
  const { absorbed } = press(mouse, WET, {});
  expect(absorbed).toBe(PUDDLE);
  expect(mouse.charged).toBe(true);
});

test('absorbing needs a puddle at 48 px and the ground', () => {
  const far = createMouse(PUDDLE.left - 49, GROUND, 5);
  press(far, WET, { absorb: true });
  expect(far.action).toBeNull();
  const air = createMouse(150, GROUND, 5);
  press(air, WET, { jump: true });
  press(air, WET, { absorb: true });
  expect(air.action).toBeNull();
});

test('jumping or being hurt cancels the absorption', () => {
  for (const cancel of [
    (mouse: Mouse) => press(mouse, WET, { jump: true }),
    (mouse: Mouse) => hurtMouse(mouse, 200),
  ]) {
    const mouse = createMouse(150, GROUND, 5);
    press(mouse, WET, { absorb: true });
    run(mouse, WET, 300);
    cancel(mouse);
    run(mouse, WET, 600);
    expect(mouse.charged).toBe(false);
  }
});

test('damage pushes away, takes control for 250 ms and keeps the charge', () => {
  const mouse = createMouse(0, GROUND, 5);
  mouse.charged = true;
  expect(hurtMouse(mouse, 50)).toBe(true);
  expect(mouse.health).toBe(4);
  expect(mouse.charged).toBe(true);
  expect(mouse.animation).toBe('herido');
  run(mouse, FLOOR, 233, { move: 1, jump: true, hit: true });
  expect(mouse.vx).toBe(-240);
  const rest = timeUntil(mouse, FLOOR, () => mouse.animation !== 'herido', {
    move: 1,
  });
  expect(mouse.vx).toBeGreaterThan(-240);
  expect(233 + rest).toBeCloseTo(MOUSE_ANIMATION_MS.herido, -1);
});

test('after damage it is invulnerable for 1200 ms', () => {
  const mouse = createMouse(0, GROUND, 5);
  hurtMouse(mouse, 50);
  run(mouse, FLOOR, 1180);
  expect(hurtMouse(mouse, 50)).toBe(false);
  run(mouse, FLOOR, 2 * STEP_MS);
  expect(hurtMouse(mouse, 50)).toBe(true);
});

test('without health it falls and nothing else happens', () => {
  const mouse = createMouse(0, GROUND, 1);
  hurtMouse(mouse, 50);
  expect(mouse.animation).toBe('derrota');
  run(mouse, FLOOR, 2000, { move: 1, jump: true, hit: true });
  expect(mouse.animation).toBe('derrota');
  expect(mouse.x).toBe(0);
  expect(hurtMouse(mouse, 50)).toBe(false);
});
