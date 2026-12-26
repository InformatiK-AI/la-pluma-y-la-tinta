// Shared numbers from docs/contrato.md. Change them there first.
export const SCREEN = { width: 1280, height: 720 } as const;

export const HEALTH = { mouse: 5, monster: 16 } as const;

export const DAMAGE = { hit: 1, chargedHit: 2 } as const;

export const TIMING = {
  telegraphMs: 700,
  openingMs: 1200,
  coyoteMs: 100,
  jumpBufferMs: 120,
} as const;

const HELP_FROM_ATTEMPT = 3;
const HELP_SCALE = 1.2;

/** Stretches the monster's warnings and openings from the third attempt on. */
export function helpScale(attempt: number): number {
  return attempt >= HELP_FROM_ATTEMPT ? HELP_SCALE : 1;
}
