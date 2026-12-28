// The whole level of docs/diseno.md, section 2: from the entrance to the final
// room. The fight inside that room is in fight.ts.
import { ARENA_X, GROUND, MONSTER_BOX } from './arena';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  type Difficulty,
  helpScale,
  MOUSE_ANIMATION_MS,
  PUDDLE,
  SCREEN,
} from './contract';
import { type GameEvent, mouseEvents, remember } from './events';
import {
  createFight,
  FIGHT_TEXT_MS,
  type Fight,
  isWon,
  stepFight,
} from './fight';
import {
  createMouse,
  isWading,
  type Mouse,
  type MouseInput,
  type Puddle,
  type Rect,
  STEP_MS,
  stepMouse,
  strike,
} from './mouse';

export { ARENA_X, GROUND, MONSTER_BOX };

const EPSILON = 1e-6;
const DEPTH = SCREEN.height;
/** Above any jump. */
const SKY = -2000;

export const LEVEL_WIDTH = 10240;
export const START_X = 160;
/** Fourth stretch: here the health is shown for the first time. */
export const QUIET_X = 7680;
export const CHECKPOINT_X = 8320;
export const GATE_X = 9040;
export const PUDDLE_BACK_MS = 3000;
export const CHECKPOINT_TEXT_MS = 4000;

const GAP_BOTTOM = 690;
const GAPS = [
  { left: 1440, right: 1552 },
  { left: 2700, right: 2840 },
  { left: 7360, right: 7480 },
] as const;

const block = (left: number, right: number, top = 510): Rect => ({
  left,
  right,
  top,
  bottom: GROUND,
});
export const BLOCKS: readonly Rect[] = [
  block(800, 1056),
  block(1900, 2092),
  block(2092, 2284, 420),
  block(2284, 2476),
  block(5024, 5280),
  block(5920, 6176),
  block(7040, 7232),
];

/** The ground between the gaps and the bottom of each gap. */
export const FLOORS: readonly Rect[] = [
  ...[0, ...GAPS.map(({ right }) => right)].map((left, i) => ({
    left,
    right: GAPS[i]?.left ?? LEVEL_WIDTH,
    top: GROUND,
    bottom: DEPTH,
  })),
  ...GAPS.map((gap) => ({ ...gap, top: GAP_BOTTOM, bottom: DEPTH })),
];

export const PUDDLES: readonly Puddle[] = [3600, 4640, 5376, 6408].map(
  (left) => ({ left, right: left + PUDDLE.width }),
);

export type BlotName = 'thin' | 'big';
/** `cracksAt` is the health at which each new stage of cracks appears. */
export const BLOTS: Record<
  BlotName,
  { box: Rect; health: number; cracksAt: readonly number[] }
> = {
  thin: {
    box: { left: 4160, right: 4256, top: 240, bottom: GROUND },
    health: 2,
    cracksAt: [1],
  },
  big: {
    box: { left: 6720, right: 6848, top: 200, bottom: GROUND },
    health: 6,
    cracksAt: [4, 2],
  },
};
const BLOT_NAMES = Object.keys(BLOTS) as BlotName[];

/** Closes the final room behind the mouse. */
export const GATE: Rect = {
  left: ARENA_X - 48,
  right: ARENA_X,
  top: SKY,
  bottom: GROUND,
};
const WALLS: readonly Rect[] = [
  { left: -200, right: 0, top: SKY, bottom: DEPTH },
  { left: LEVEL_WIDTH, right: LEVEL_WIDTH + 200, top: SKY, bottom: DEPTH },
];

/** Shown while the mouse is inside, until the player does what it says. */
export const TIPS = [
  { id: 'tip_move', from: START_X, to: 600 },
  { id: 'tip_jump', from: 640, to: 1056 },
  { id: 'tip_absorb', from: 3600, to: 3792 },
  { id: 'tip_hit', from: 3968, to: 4160 },
  { id: 'tip_charged', from: 6408, to: 6720 },
] as const;
export type TipId = (typeof TIPS)[number]['id'];

export interface Blot {
  health: number;
  sinceHitMs: number;
}

export interface Level {
  difficulty: Difficulty;
  /** One more than the defeats since the last victory, whatever the mode. */
  attempt: number;
  /** Null until the final room is closed. */
  fight: Fight | null;
  /** What happened in the last step. */
  events: GameEvent[];
  /** Replaced by a new one when the mouse comes back after a defeat. */
  mouse: Mouse;
  /** Time each puddle has been away, or null while it is there. */
  puddles: (number | null)[];
  blots: Record<BlotName, Blot>;
  tip: TipId | null;
  tipsDone: TipId[];
  healthShown: boolean;
  /** Time since the inkwell was lit, or null while it is off. */
  checkpointMs: number | null;
  /** The mouse is in the final room and the way back is closed. */
  arenaClosed: boolean;
}

const newMouse = (x: number, difficulty: Difficulty): Mouse =>
  createMouse(x, GROUND, DIFFICULTIES[difficulty].mouseHealth);

const newBlot = (name: BlotName): Blot => ({
  health: BLOTS[name].health,
  sinceHitMs: Number.POSITIVE_INFINITY,
});

export function createLevel(
  difficulty = DEFAULT_DIFFICULTY,
  attempt = 1,
): Level {
  return {
    difficulty,
    attempt,
    fight: null,
    events: [],
    mouse: newMouse(START_X, difficulty),
    puddles: PUDDLES.map(() => null),
    blots: { thin: newBlot('thin'), big: newBlot('big') },
    tip: 'tip_move',
    tipsDone: [],
    healthShown: false,
    checkpointMs: null,
    arenaClosed: false,
  };
}

/** All that can be touched from inside the closed room. */
const ARENA_SOLIDS: readonly Rect[] = [
  ...FLOORS.filter(({ right }) => right === LEVEL_WIDTH),
  GATE,
  MONSTER_BOX,
];

/** Everything that stops the mouse right now. */
export const solidsOf = ({ blots, arenaClosed }: Level): Rect[] => [
  ...WALLS,
  ...FLOORS,
  ...BLOCKS,
  ...BLOT_NAMES.filter((name) => blots[name].health > 0).map(
    (name) => BLOTS[name].box,
  ),
  MONSTER_BOX,
  ...(arenaClosed ? [GATE] : []),
];

/** Stages of cracks that a blot shows: 0 while it is whole. */
export const cracksOf = (name: BlotName, health: number): number =>
  BLOTS[name].cracksAt.filter((limit) => health <= limit).length;

/** Left edge of the screen when it follows the mouse. */
export const followX = (x: number): number =>
  Math.max(0, Math.min(LEVEL_WIDTH - SCREEN.width, x - SCREEN.width / 2));

export function stepLevel(level: Level, input: MouseInput): void {
  level.puddles = level.puddles.map((awayMs) =>
    awayMs === null || awayMs + STEP_MS >= PUDDLE_BACK_MS - EPSILON
      ? null
      : awayMs + STEP_MS,
  );
  const { mouse, fight } = level;
  const place = {
    // The simulated fights run many times faster without the rest.
    solids: fight ? ARENA_SOLIDS : solidsOf(level),
    puddles: fight
      ? fight.puddles
      : PUDDLES.filter((_, i) => level.puddles[i] === null),
  };
  const before = remember(mouse, isWading(mouse, place));
  const { absorbed } = stepMouse(mouse, input, place);
  level.events = mouseEvents(before, mouse, isWading(mouse, place));
  if (absorbed) {
    level.events.push('absorb_done');
    if (fight) fight.puddles = fight.puddles.filter((p) => p !== absorbed);
    else level.puddles[PUDDLES.indexOf(absorbed)] = 0;
  }
  const hit = strikeBlots(level);
  if (fight) level.events.push(...stepFight(fight, mouse));
  stepTips(level, {
    tip_move: input.move !== 0,
    tip_jump: input.jump,
    tip_absorb: absorbed !== null,
    tip_hit: hit !== null,
    tip_charged: hit === 'golpe_cargado',
  });
  stepPlace(level);
}

/** Returns the swing that reached a blot in this step. */
function strikeBlots({ mouse, blots, events }: Level): Mouse['action'] {
  let hit: Mouse['action'] = null;
  for (const name of BLOT_NAMES) {
    const blot = blots[name];
    blot.sinceHitMs += STEP_MS;
    if (blot.health <= 0) continue;
    const damage = strike(mouse, name, BLOTS[name].box);
    if (damage === 0) continue;
    blot.health = Math.max(0, blot.health - damage);
    blot.sinceHitMs = 0;
    events.push(blot.health > 0 ? 'blot_hit' : 'blot_break');
    hit = mouse.action;
    if (hit === 'golpe_cargado') mouse.charged = false;
  }
  return hit;
}

function stepTips(level: Level, did: Record<TipId, boolean>): void {
  const { mouse, tipsDone } = level;
  const here = TIPS.find(({ from, to }) => mouse.x >= from && mouse.x <= to);
  // Doing it before the text appears does not count.
  if (here && level.tip === here.id && did[here.id]) tipsDone.push(here.id);
  level.tip = here && !tipsDone.includes(here.id) ? here.id : null;
}

function stepPlace(level: Level): void {
  const { mouse, events } = level;
  if (level.checkpointMs !== null) {
    level.checkpointMs += STEP_MS;
  } else if (mouse.x >= CHECKPOINT_X) {
    level.checkpointMs = 0;
    events.push('checkpoint');
  }
  if (mouse.x >= QUIET_X) level.healthShown = true;
  if (mouse.x >= GATE_X && !level.arenaClosed) {
    level.arenaClosed = true;
    level.fight = createFight(level.difficulty, level.attempt);
    events.push('arena_close', 'boss_appear');
  }
}

/** The mouse lost and its fall has been seen whole. */
export const isDefeated = ({ mouse }: Level): boolean =>
  mouse.action === 'derrota' &&
  mouse.actionMs >= MOUSE_ANIMATION_MS.derrota - EPSILON;

/** Back to the inkwell after a defeat, perhaps in another mode. */
export function retryLevel(level: Level, difficulty = level.difficulty): void {
  level.difficulty = difficulty;
  level.attempt += 1;
  level.mouse = newMouse(CHECKPOINT_X, difficulty);
  level.arenaClosed = false;
  level.fight = null;
}

/** From the entrance again. Only a victory forgets the defeats before it. */
export function nextJourney(
  last: Level | undefined,
  difficulty: Difficulty,
): Level {
  const won = last?.fight && isWon(last.fight);
  return createLevel(difficulty, won ? 1 : last?.attempt);
}

/** Text at the beginning of the fight, if this attempt has one. */
export function fightTextOf({ fight }: Level): 'help' | 'tip_boss' | null {
  if (!fight || fight.totalMs >= FIGHT_TEXT_MS || fight.state === 'defeat') {
    return null;
  }
  if (helpScale(fight.attempt, fight.difficulty) > 1) return 'help';
  return fight.attempt === 1 ? 'tip_boss' : null;
}

/** The music of docs/diseno.md, section 5. Null is silence. */
export function musicOf(level: Level): 'music_explore' | 'music_boss' | null {
  const { fight, mouse, healthShown } = level;
  if (fight) {
    const over = fight.state === 'defeat' || mouse.action === 'derrota';
    return over ? null : 'music_boss';
  }
  return healthShown ? null : 'music_explore';
}
