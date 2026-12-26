import { expect, test } from 'vitest';
import { NO_INPUT, STEP_MS } from './mouse';
import {
  BLOCK,
  createRoom,
  damageMouse,
  PUDDLE_AREA,
  type Room,
  type RoomInput,
  stepRoom,
} from './room';

const run = (room: Room, ms: number, input: Partial<RoomInput> = {}) => {
  for (let i = 0; i < Math.round(ms / STEP_MS); i++) {
    stepRoom(room, { ...NO_INPUT, ...input });
  }
};
const hit = (room: Room) => {
  stepRoom(room, { ...NO_INPUT, hit: true });
  run(room, 720);
};
const besideBlock = () => {
  const room = createRoom();
  room.mouse.x = BLOCK.left - 50;
  return room;
};

test('a normal hit takes 1 and a charged one takes 2, once per swing', () => {
  const room = besideBlock();
  hit(room);
  expect(room.block.health).toBe(5);
  room.mouse.charged = true;
  hit(room);
  expect(room.block.health).toBe(3);
  expect(room.mouse.charged).toBe(false);
});

test('a charged swing that misses keeps the charge', () => {
  const room = createRoom();
  room.mouse.charged = true;
  hit(room);
  expect(room.mouse.charged).toBe(true);
});

test('the block breaks, lets the mouse through and returns after 2000 ms', () => {
  const room = besideBlock();
  for (let i = 0; i < 6; i++) hit(room);
  expect(room.block.health).toBe(0);
  run(room, 1000, { move: 1 });
  expect(room.mouse.x).toBeGreaterThan(BLOCK.right);
  run(room, 1000);
  expect(room.block.health).toBe(6);
});

test('the block waits until the mouse leaves its place', () => {
  const room = besideBlock();
  for (let i = 0; i < 6; i++) hit(room);
  room.mouse.x = (BLOCK.left + BLOCK.right) / 2;
  run(room, 4000);
  expect(room.block.health).toBe(0);
  run(room, 600, { move: -1 });
  expect(room.block.health).toBe(6);
});

test('an absorbed puddle returns after 3000 ms', () => {
  const room = createRoom();
  room.mouse.x = PUDDLE_AREA.left;
  stepRoom(room, { ...NO_INPUT, absorb: true });
  run(room, 617);
  expect(room.mouse.charged).toBe(true);
  expect(room.puddle.ready).toBe(false);
  run(room, 2900);
  expect(room.puddle.ready).toBe(false);
  run(room, 150);
  expect(room.puddle.ready).toBe(true);
});

test('defeat lasts 1200 ms and the mouse returns whole, without charge', () => {
  const room = createRoom();
  room.mouse.x = 300;
  room.mouse.charged = true;
  for (let i = 0; i < 5; i++) {
    stepRoom(room, { ...NO_INPUT, hurt: true });
    if (i < 4) run(room, 1250);
  }
  expect(room.mouse.animation).toBe('derrota');
  run(room, 1180);
  expect(room.mouse.animation).toBe('derrota');
  run(room, 2 * STEP_MS);
  expect(room.mouse).toMatchObject({
    x: 160,
    health: 5,
    charged: false,
    animation: 'quieto',
  });
});

test('the longest gap can be crossed and left', () => {
  const room = createRoom();
  room.mouse.x = 800;
  run(room, 60, { move: 1 });
  stepRoom(room, { ...NO_INPUT, move: 1, jump: true });
  run(room, 800, { move: 1 });
  expect(room.mouse.x).toBeGreaterThan(972);
  expect(room.mouse.y).toBe(600);

  const fallen = createRoom();
  fallen.mouse.x = 900;
  run(fallen, 1000);
  expect(fallen.mouse.y).toBe(690);
  stepRoom(fallen, { ...NO_INPUT, move: 1, jump: true });
  run(fallen, 800, { move: 1 });
  expect(fallen.mouse.y).toBe(600);
});

test('damage from outside uses the same rules as the test key', () => {
  const room = createRoom();
  damageMouse(room, 0);
  expect(room.mouse.vx).toBe(240);
});
