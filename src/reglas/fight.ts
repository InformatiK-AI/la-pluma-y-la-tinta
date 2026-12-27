// The fight of docs/diseno.md, section 3: what the monster does, what hurts and
// when it can be hurt. Positions are world pixels and times ms.
import { ARENA_X, GROUND, MONSTER_BOX, MONSTER_X } from './arena';
import {
  DIFFICULTIES,
  type Difficulty,
  helpScale,
  PUDDLE,
  STRIKE_MS,
} from './contract';
import type { GameEvent } from './events';
import {
  hurtMouse,
  isStriking,
  type Mouse,
  mouseBody,
  overlaps,
  type Puddle,
  type Rect,
  STEP_MS,
  strike,
} from './mouse';

const STEP_S = STEP_MS / 1000;
const EPSILON = 1e-6;

/** In the order of `attacks` in the contract. */
export const ATTACKS = ['slam', 'drop', 'wave'] as const;
export type AttackName = (typeof ATTACKS)[number];
/** From phase 2 on, two attacks share one pause. The two pairs take turns. */
const PAIRS: readonly (readonly AttackName[])[] = [
  ['drop', 'slam'],
  ['slam', 'wave'],
];
const WARNINGS = {
  slam: 'boss_warn_1',
  drop: 'boss_warn_2',
  wave: 'boss_warn_3',
} as const;

const ENTRANCE_MS = 1500;
export const DEFEAT_MS = 2000;
/** When the drop leaves the mouth and when the wave is born. */
export const LAUNCH_MS = 100;
const SLAM_ACTIVE_MS = 200;
const SLAM_ZONE: Rect = {
  left: ARENA_X + 760,
  right: ARENA_X + 896,
  top: 400,
  bottom: GROUND,
};
export const SPLASH = { width: 192, top: 440, activeMs: 150 } as const;
export const WAVE = { width: 64, height: 56, speed: 420 } as const;
const TARGET = { min: ARENA_X + 96, max: ARENA_X + 872 } as const;
/** No puddle is ever centred further, where the mouse stands to hit. */
const PUDDLE_MAX_X = ARENA_X + 640;
export const MAX_PUDDLES = 2;
export const FIGHT_TEXT_MS = 3000;

export type MonsterState =
  'entrance' | 'idle' | 'gap' | 'telegraph' | 'attack' | 'tired' | 'defeat';

export interface Fight {
  readonly difficulty: Difficulty;
  readonly attempt: number;
  health: number;
  phase: 1 | 2;
  state: MonsterState;
  stateMs: number;
  /** How long the current state lasts. */
  durationMs: number;
  /** The one being warned or done, or the last one. */
  attack: AttackName;
  /** Attacks left before the next pause. */
  next: AttackName[];
  /** Cycles since the phase began. */
  turn: number;
  puddles: Puddle[];
  /** Middle of the shadow, from the warning until the drop falls. */
  target: number | null;
  splash: { x: number; ms: number } | null;
  /** Left edge of the wave. */
  wave: number | null;
  /** The current swing began to deal damage during a pause, so it counts. */
  swingCounts: boolean;
  sinceHurtMs: number;
  /** Since the room was closed. */
  totalMs: number;
}

export const createFight = (
  difficulty: Difficulty,
  attempt: number,
): Fight => ({
  difficulty,
  attempt,
  health: DIFFICULTIES[difficulty].monsterHealth,
  phase: 1,
  state: 'entrance',
  stateMs: 0,
  durationMs: ENTRANCE_MS,
  attack: 'slam',
  next: [],
  turn: 0,
  puddles: [],
  target: null,
  splash: null,
  wave: null,
  swingCounts: false,
  sinceHurtMs: Number.POSITIVE_INFINITY,
  totalMs: 0,
});

/** The defeat of the monster has been seen whole. */
export const isWon = ({ state, stateMs }: Fight): boolean =>
  state === 'defeat' && stateMs >= DEFEAT_MS - EPSILON;

/** Everything that hurts right now, and from where it pushes. */
export function hazardsOf(fight: Fight): { box: Rect; sourceX: number }[] {
  const { state, stateMs, attack, splash, wave } = fight;
  const hazards = [];
  if (
    state === 'attack' &&
    attack === 'slam' &&
    stateMs < SLAM_ACTIVE_MS - EPSILON
  ) {
    hazards.push({ box: SLAM_ZONE, sourceX: MONSTER_X });
  }
  if (splash && splash.ms < SPLASH.activeMs - EPSILON) {
    const { left, right } = around(splash.x, SPLASH.width);
    const box = { left, right, top: SPLASH.top, bottom: GROUND };
    hazards.push({ box, sourceX: splash.x });
  }
  if (wave !== null) {
    const box = {
      left: wave,
      right: wave + WAVE.width,
      top: GROUND - WAVE.height,
      bottom: GROUND,
    };
    hazards.push({ box, sourceX: wave + WAVE.width / 2 });
  }
  return hazards;
}

/** Advances the fight one step, after the mouse has moved. */
export function stepFight(fight: Fight, mouse: Mouse): GameEvent[] {
  const events: GameEvent[] = [];
  fight.totalMs += STEP_MS;
  fight.sinceHurtMs += STEP_MS;
  moveHazards(fight);
  advanceMonster(fight, mouse, events);
  strikeMonster(fight, mouse, events);
  for (const { box, sourceX } of hazardsOf(fight)) {
    if (!overlaps(mouseBody(mouse), box) || !hurtMouse(mouse, sourceX)) {
      continue;
    }
    events.push(mouse.health > 0 ? 'mouse_hurt' : 'mouse_defeat');
  }
  return events;
}

function moveHazards(fight: Fight): void {
  if (fight.wave !== null) {
    fight.wave -= WAVE.speed * STEP_S;
    if (fight.wave + WAVE.width <= ARENA_X) fight.wave = null;
  }
  if (fight.splash) {
    fight.splash.ms += STEP_MS;
    if (fight.splash.ms >= SPLASH.activeMs - EPSILON) fight.splash = null;
  }
}

function advanceMonster(fight: Fight, mouse: Mouse, events: GameEvent[]): void {
  const before = fight.stateMs;
  fight.stateMs += STEP_MS;
  const { state, stateMs, attack } = fight;
  const launch = LAUNCH_MS - EPSILON;
  if (state === 'attack' && before < launch && stateMs >= launch) {
    if (attack === 'drop') events.push('boss_drop_launch');
    if (attack === 'wave') {
      events.push('boss_wave');
      fight.wave = MONSTER_BOX.left;
    }
  }
  const end = fight.durationMs - EPSILON;
  if (stateMs < end) return;
  switch (state) {
    case 'entrance':
    case 'tired':
      startCycle(fight, events);
      break;
    case 'idle':
    case 'gap':
      warn(fight, mouse, events);
      break;
    case 'telegraph':
      enter(fight, 'attack', numbersOf(fight).attackMs);
      if (attack === 'slam') events.push('boss_slam');
      break;
    case 'attack':
      finishAttack(fight, events);
      break;
    case 'defeat':
      if (before < end) events.push('victory');
  }
}

function enter(fight: Fight, state: MonsterState, durationMs: number): void {
  fight.state = state;
  fight.stateMs = 0;
  fight.durationMs = durationMs;
}

const numbersOf = ({ difficulty, attack }: Fight) =>
  DIFFICULTIES[difficulty].attacks[ATTACKS.indexOf(attack)];

/** Phase 2 is only checked here, so it never changes an attack in progress. */
function startCycle(fight: Fight, events: GameEvent[]): void {
  const { phase2At, idleMs } = DIFFICULTIES[fight.difficulty];
  if (fight.phase === 1 && fight.health <= phase2At) {
    fight.phase = 2;
    fight.turn = 0;
    events.push('boss_phase_2');
  }
  fight.next =
    fight.phase === 1
      ? [ATTACKS[fight.turn % ATTACKS.length]]
      : [...PAIRS[fight.turn % PAIRS.length]];
  fight.turn++;
  enter(fight, 'idle', idleMs);
}

function warn(fight: Fight, mouse: Mouse, events: GameEvent[]): void {
  fight.attack = fight.next.shift() ?? fight.attack;
  const help = helpScale(fight.attempt, fight.difficulty);
  enter(fight, 'telegraph', numbersOf(fight).telegraphMs * help);
  events.push(WARNINGS[fight.attack]);
  if (fight.attack === 'drop') {
    fight.target = Math.max(TARGET.min, Math.min(TARGET.max, mouse.x));
  }
}

function finishAttack(fight: Fight, events: GameEvent[]): void {
  if (fight.attack === 'slam') addPuddle(fight, PUDDLE_MAX_X);
  if (fight.attack === 'drop' && fight.target !== null) {
    events.push('boss_drop_land');
    fight.splash = { x: fight.target, ms: 0 };
    addPuddle(fight, Math.min(fight.target, PUDDLE_MAX_X));
    fight.target = null;
  }
  if (fight.next.length > 0) {
    enter(fight, 'gap', DIFFICULTIES[fight.difficulty].comboGapMs);
    return;
  }
  const help = helpScale(fight.attempt, fight.difficulty);
  enter(fight, 'tired', numbersOf(fight).openingMs * help);
  events.push('boss_tired');
}

function addPuddle(fight: Fight, x: number): void {
  // The oldest one goes first.
  fight.puddles = [...fight.puddles, around(x, PUDDLE.width)].slice(
    -MAX_PUDDLES,
  );
}

const around = (x: number, width: number): Puddle => ({
  left: x - width / 2,
  right: x + width / 2,
});

function strikeMonster(fight: Fight, mouse: Mouse, events: GameEvent[]): void {
  if (fight.state === 'defeat' || !isStriking(mouse)) return;
  const { action, actionMs } = mouse;
  if (action !== 'golpe' && action !== 'golpe_cargado') return;
  const starts = actionMs - STEP_MS < STRIKE_MS[action].from - EPSILON;
  if (starts) fight.swingCounts = fight.state === 'tired';
  const damage = strike(mouse, 'monster', MONSTER_BOX);
  if (damage === 0) return;
  if (!fight.swingCounts) {
    events.push('boss_block');
    return;
  }
  fight.health = Math.max(0, fight.health - damage);
  if (action === 'golpe_cargado') mouse.charged = false;
  if (fight.health > 0) {
    fight.sinceHurtMs = 0;
    events.push('boss_hurt');
    return;
  }
  events.push('boss_defeat');
  Object.assign(fight, { wave: null, splash: null, target: null, puddles: [] });
  enter(fight, 'defeat', DEFEAT_MS);
}
