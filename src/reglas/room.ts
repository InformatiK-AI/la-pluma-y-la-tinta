// The grey room of docs/diseno.md, section 7, where the controls are judged.
import { MOUSE_ANIMATION_MS, PUDDLE } from './contract';
import {
  createMouse,
  hurtMouse,
  type Mouse,
  type MouseInput,
  mouseBody,
  overlaps,
  type Puddle,
  type Rect,
  STEP_MS,
  stepMouse,
  strike,
} from './mouse';

const WIDTH = 1280;
const GROUND = 600;
const GAP = { left: 832, right: 972, bottom: 690 } as const;
const DEPTH = 720;
const START_X = 160;
const PUDDLE_BACK_MS = 3000;
const BLOCK_BACK_MS = 2000;
const EPSILON = 1e-6;

export const ROOM_HEALTH = 5;
export const BLOCK_HEALTH = 6;

export const STEP_BLOCK: Rect = {
  left: 320,
  right: 448,
  top: 510,
  bottom: GROUND,
};
export const FLOORS: readonly Rect[] = [
  { left: 0, right: GAP.left, top: GROUND, bottom: DEPTH },
  { left: GAP.left, right: GAP.right, top: GAP.bottom, bottom: DEPTH },
  { left: GAP.right, right: WIDTH, top: GROUND, bottom: DEPTH },
];
export const PUDDLE_AREA: Puddle = { left: 560, right: 560 + PUDDLE.width };
export const BLOCK: Rect = { left: 1088, right: 1184, top: 360, bottom: 600 };

const WALLS: readonly Rect[] = [
  { left: -200, right: 0, top: -2000, bottom: DEPTH },
  { left: WIDTH, right: WIDTH + 200, top: -2000, bottom: DEPTH },
];

export interface RoomInput extends MouseInput {
  /** Test key of this room: takes one health point. */
  hurt?: boolean;
}

export interface Room {
  /** Replaced by a new one when the mouse comes back after a defeat. */
  mouse: Mouse;
  puddle: { ready: boolean; awayMs: number };
  block: { health: number; brokenMs: number; sinceHitMs: number };
}

export function createRoom(): Room {
  return {
    mouse: createMouse(START_X, GROUND, ROOM_HEALTH),
    puddle: { ready: true, awayMs: 0 },
    block: {
      health: BLOCK_HEALTH,
      brokenMs: 0,
      sinceHitMs: Number.POSITIVE_INFINITY,
    },
  };
}

export const damageMouse = (room: Room, sourceX: number): boolean =>
  hurtMouse(room.mouse, sourceX);

/** Advances the whole room one step of STEP_MS. */
export function stepRoom(room: Room, input: RoomInput): void {
  stepPuddle(room);
  stepBlock(room);
  const { mouse, puddle, block } = room;
  const { absorbed } = stepMouse(mouse, input, {
    solids: [
      ...WALLS,
      ...FLOORS,
      STEP_BLOCK,
      ...(block.health > 0 ? [BLOCK] : []),
    ],
    puddles: puddle.ready ? [PUDDLE_AREA] : [],
  });
  if (absorbed) {
    puddle.ready = false;
    puddle.awayMs = 0;
  }
  strikeBlock(room);
  // The test damage comes from the front, so it pushes back.
  if (input.hurt) damageMouse(room, mouse.x + mouse.facing);
  if (
    mouse.action === 'derrota' &&
    mouse.actionMs >= MOUSE_ANIMATION_MS.derrota - EPSILON
  ) {
    room.mouse = createMouse(START_X, GROUND, ROOM_HEALTH);
  }
}

function stepPuddle({ puddle }: Room): void {
  if (puddle.ready) return;
  puddle.awayMs += STEP_MS;
  puddle.ready = puddle.awayMs >= PUDDLE_BACK_MS - EPSILON;
}

function stepBlock({ block, mouse }: Room): void {
  block.sinceHitMs += STEP_MS;
  if (block.health > 0) return;
  block.brokenMs += STEP_MS;
  const free = !overlaps(mouseBody(mouse), BLOCK);
  if (block.brokenMs >= BLOCK_BACK_MS - EPSILON && free) {
    block.health = BLOCK_HEALTH;
  }
}

function strikeBlock({ block, mouse }: Room): void {
  if (block.health <= 0) return;
  const damage = strike(mouse, 'block', BLOCK);
  if (damage === 0) return;
  block.health = Math.max(0, block.health - damage);
  block.brokenMs = 0;
  block.sinceHitMs = 0;
  if (mouse.action === 'golpe_cargado') mouse.charged = false;
}
