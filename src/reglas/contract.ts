// Shared numbers from docs/contrato.md. Change them there first.
export const SCREEN = { width: 1280, height: 720 } as const;

export const DAMAGE = { hit: 1, chargedHit: 2 } as const;

export const TIMING = {
  telegraphMs: 700,
  openingMs: 1200,
  coyoteMs: 100,
  jumpBufferMs: 120,
} as const;

/** Mouse physics, in px, px/s and px/s². */
export const MOVEMENT = {
  bodyWidth: 48,
  bodyHeight: 96,
  runSpeed: 300,
  acceleration: 2400,
  gravity: 1800,
  jumpSpeed: 720,
  maxFallSpeed: 900,
} as const;

/** Length of each mouse animation. Keys are the animation names. */
export const MOUSE_ANIMATION_MS = {
  quieto: 1600,
  correr: 500,
  saltar: 400,
  caer: 400,
  golpe: 450,
  golpe_cargado: 700,
  absorber: 600,
  herido: 400,
  derrota: 1200,
} as const;

/** Part of each swing that deals damage, counted from its start. */
export const STRIKE_MS = {
  golpe: { from: 100, to: 200 },
  golpe_cargado: { from: 250, to: 400 },
} as const;

export const INVULNERABILITY_MS = 1200;

export const PUDDLE = { width: 192, speedFactor: 0.5 } as const;

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Mode preselected when the player presses play. */
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

/** Modes that get the help from the third attempt on. */
export const HELP_MODES: readonly Difficulty[] = ['easy'];

/**
 * Fight numbers that change with the mode. `attacks` are in order: slam, ink
 * drop, wave. `phase2At` is the monster health that starts the attack pairs.
 */
export const DIFFICULTIES = {
  easy: {
    mouseHealth: 5,
    monsterHealth: 16,
    phase2At: 8,
    idleMs: 800,
    comboGapMs: 400,
    attacks: [
      { telegraphMs: 1100, attackMs: 300, openingMs: 1800 },
      { telegraphMs: 1200, attackMs: 500, openingMs: 1800 },
      { telegraphMs: 1100, attackMs: 300, openingMs: 2200 },
    ],
  },
  normal: {
    mouseHealth: 4,
    monsterHealth: 28,
    phase2At: 14,
    idleMs: 500,
    comboGapMs: 300,
    attacks: [
      { telegraphMs: 950, attackMs: 300, openingMs: 1300 },
      { telegraphMs: 1200, attackMs: 500, openingMs: 1300 },
      { telegraphMs: 850, attackMs: 300, openingMs: 1500 },
    ],
  },
  hard: {
    mouseHealth: 3,
    monsterHealth: 36,
    phase2At: 24,
    idleMs: 300,
    comboGapMs: 200,
    attacks: [
      { telegraphMs: 900, attackMs: 300, openingMs: 1200 },
      { telegraphMs: 1200, attackMs: 500, openingMs: 1200 },
      { telegraphMs: 750, attackMs: 300, openingMs: 1200 },
    ],
  },
} as const;

const HELP_FROM_ATTEMPT = 3;
const HELP_SCALE = 1.2;

/** Stretches the monster's warnings and openings for late attempts. */
export function helpScale(attempt: number, difficulty: Difficulty): number {
  const helped = HELP_MODES.includes(difficulty);
  return helped && attempt >= HELP_FROM_ATTEMPT ? HELP_SCALE : 1;
}
