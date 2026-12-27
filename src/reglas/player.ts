// An artificial player that measures the difficulty (docs/propuesta.md, section
// 8). It sees the fight late, fails some of its actions and only uses the same
// controls as a person. The game never loads this file.
import { ARENA_X, MONSTER_BOX } from './arena';
import type { AttackName, MonsterState } from './fight';
import type { Level } from './level';
import { type MouseInput, NO_INPUT, STEP_MS } from './mouse';

export interface Skill {
  reactionMs: number;
  /** Share of the dodges and hits that go wrong, from 0 to 1. */
  mistakes: number;
  /** Charges the quill when there is time. */
  absorbs: boolean;
}

/** Player that decides the goal of the easy mode. */
export const TYPICAL: Skill = {
  reactionMs: 350,
  mistakes: 0.2,
  absorbs: false,
};

const FULL_SPEED = 300;
/** Local places: far from the slam, and where each hit reaches. */
const WAIT_X = 700;
const SAFE_X = 690;
const HIT_X = 800;
const SHADOW_MARGIN = 12;
/** The wave is jumped when it is this close, in time. */
const JUMP_AHEAD_MS = 250;
/** Time that a failed hit is lost. */
const MISS_MS = 450;

interface Glimpse {
  state: MonsterState;
  attack: AttackName;
  /** Changes with every new state, to tell two equal ones apart. */
  id: number;
  target: number | null;
}

export class ArtificialPlayer {
  private seen: Glimpse[] = [];
  private id = 0;
  private lastState: MonsterState | null = null;
  /** Decision for the attack being seen. */
  private readonly fails = new Map<number, boolean>();
  private waveFailed: boolean | null = null;
  private lostMs = 0;
  private readonly delay: number;

  constructor(
    private readonly skill: Skill,
    private readonly random: () => number,
  ) {
    this.delay = Math.round(skill.reactionMs / STEP_MS);
  }

  /** What it presses in this step. */
  press(level: Level): MouseInput {
    const { fight, mouse } = level;
    if (!fight) return { ...NO_INPUT, move: 1 };
    if (fight.state !== this.lastState) this.id++;
    this.lastState = fight.state;
    const { state, attack, target } = fight;
    this.seen.push({ state, attack, target, id: this.id });
    if (this.seen.length > this.delay + 1) this.seen.shift();
    const [now] = this.seen;
    this.lostMs = Math.max(0, this.lostMs - STEP_MS);

    const x = mouse.x - ARENA_X;
    if (this.jumpsWave(fight.wave, mouse.x)) {
      return { ...NO_INPUT, jump: true, move: toward(x, WAIT_X) };
    }
    const danger = now.state === 'telegraph' || now.state === 'attack';
    if (danger && !this.failed(now.id - (now.state === 'attack' ? 1 : 0))) {
      if (now.attack === 'slam') {
        const absorb = now.state === 'telegraph' && this.absorb(level, x);
        return absorb || { ...NO_INPUT, move: toward(x, SAFE_X) };
      }
      if (now.attack === 'drop' && now.target !== null) {
        return { ...NO_INPUT, move: leaveShadow(x, now.target - ARENA_X) };
      }
    }
    if (danger) return NO_INPUT;
    if (now.state === 'tired') return this.attackMonster(level, x);
    return { ...NO_INPUT, move: toward(x, WAIT_X) };
  }

  /** Each warning is failed or not only once. */
  private failed(id: number): boolean {
    const known = this.fails.get(id);
    if (known !== undefined) return known;
    const fails = this.random() < this.skill.mistakes;
    this.fails.set(id, fails);
    return fails;
  }

  private jumpsWave(wave: number | null, x: number): boolean {
    if (wave === null) {
      this.waveFailed = null;
      return false;
    }
    this.waveFailed ??= this.random() < this.skill.mistakes;
    const awayMs = ((wave - 24 - x) / 420) * 1000;
    return !this.waveFailed && awayMs > 0 && awayMs <= JUMP_AHEAD_MS;
  }

  private attackMonster({ mouse }: Level, x: number): MouseInput {
    if (x < HIT_X - 8) return { ...NO_INPUT, move: 1 };
    const looksAway = mouse.facing < 0 && mouse.x < MONSTER_BOX.left;
    if (looksAway) return { ...NO_INPUT, move: 1 };
    if (mouse.action !== null || this.lostMs > 0) return NO_INPUT;
    if (this.random() < this.skill.mistakes) {
      this.lostMs = MISS_MS;
      return NO_INPUT;
    }
    return { ...NO_INPUT, hit: true };
  }

  /** The warning of the slam is the only long moment without danger. */
  private absorb({ fight, mouse }: Level, x: number): MouseInput | null {
    if (!this.skill.absorbs || mouse.charged || x > SAFE_X + 40) return null;
    if (!fight || fight.wave !== null) return null;
    if (mouse.action === 'absorber') return NO_INPUT;
    const near = fight.puddles.some(
      ({ left, right }) => mouse.x > left - 40 && mouse.x < right + 40,
    );
    return near ? { ...NO_INPUT, absorb: true } : null;
  }
}

const toward = (x: number, goal: number): -1 | 0 | 1 => {
  // It stops in time, as a person who lets the key go.
  const slack = FULL_SPEED / 30;
  if (Math.abs(goal - x) <= slack) return 0;
  return goal > x ? 1 : -1;
};

/** Leaves by the closest side that has room. */
function leaveShadow(x: number, target: number): -1 | 0 | 1 {
  const reach = 96 + 24 + SHADOW_MARGIN;
  if (Math.abs(x - target) > reach) return 0;
  const left = target - reach > 24;
  const right = target + reach < 872;
  if (left && right) return x < target ? -1 : 1;
  return left ? -1 : 1;
}
