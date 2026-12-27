// Places of the final room, in world pixels. docs/diseno.md, section 2 (T5).
import type { Rect } from './mouse';

export const GROUND = 600;
export const ARENA_X = 8960;
/** The point between the feet of the monster, which never moves. */
export const MONSTER_X = ARENA_X + 1016;
export const MONSTER_BOX: Rect = {
  left: ARENA_X + 896,
  right: ARENA_X + 1136,
  top: 280,
  bottom: GROUND,
};
