// What happens in each step, with the names of docs/diseno.md, section 5. The
// rules only report it: sounds and screen effects are decided by who listens.
import { isStriking, type Mouse } from './mouse';

export type GameEvent =
  | 'mouse_step'
  | 'mouse_jump'
  | 'mouse_land'
  | 'mouse_swing'
  | 'mouse_swing_charged'
  | 'mouse_hurt'
  | 'mouse_defeat'
  | 'puddle_enter'
  | 'absorb_start'
  | 'absorb_done'
  | 'blot_hit'
  | 'blot_break'
  | 'checkpoint'
  | 'arena_close'
  | 'boss_appear'
  | 'boss_warn_1'
  | 'boss_warn_2'
  | 'boss_warn_3'
  | 'boss_slam'
  | 'boss_drop_launch'
  | 'boss_drop_land'
  | 'boss_wave'
  | 'boss_tired'
  | 'boss_hurt'
  | 'boss_block'
  | 'boss_phase_2'
  | 'boss_defeat'
  | 'victory';

/** Sounds of the menus, which have no rules behind. */
export type MenuEvent = 'ui_move' | 'ui_confirm' | 'ui_back';

const FOOTSTEP_MS = 250;
const EPSILON = 1e-6;

/** What has to be remembered of the mouse to know what changed in a step. */
export const remember = (mouse: Mouse, wading: boolean) => ({
  wading,
  striking: isStriking(mouse),
  grounded: mouse.grounded,
  jumping: mouse.airMs === Number.POSITIVE_INFINITY,
  absorbing: mouse.action === 'absorber',
  footsteps: footsteps(mouse),
});

export function mouseEvents(
  before: ReturnType<typeof remember>,
  mouse: Mouse,
  wading: boolean,
): GameEvent[] {
  const now = remember(mouse, wading);
  const events: GameEvent[] = [];
  if (now.jumping && !before.jumping) events.push('mouse_jump');
  if (now.grounded && !before.grounded) events.push('mouse_land');
  if (now.striking && !before.striking) {
    const charged = mouse.action === 'golpe_cargado';
    events.push(charged ? 'mouse_swing_charged' : 'mouse_swing');
  }
  if (now.wading && !before.wading) events.push('puddle_enter');
  if (now.absorbing && !before.absorbing) events.push('absorb_start');
  if (now.footsteps > before.footsteps) events.push('mouse_step');
  return events;
}

/** Steps given since it began to run: two in each cycle of the animation. */
const footsteps = ({ animation, animationMs }: Mouse): number =>
  animation === 'correr'
    ? Math.floor((animationMs + EPSILON) / FOOTSTEP_MS)
    : 0;
