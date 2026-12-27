// The mouse as docs/diseno.md, section 1, describes it. Positions are pixels,
// speeds px/s and times ms. (x, y) is the point between the feet.
import {
  DAMAGE,
  INVULNERABILITY_MS,
  MOUSE_ANIMATION_MS,
  MOVEMENT,
  PUDDLE,
  STRIKE_MS,
  TIMING,
} from './contract';

/** The rules always advance in steps of this length. */
export const STEP_MS = 1000 / 60;
const STEP_S = STEP_MS / 1000;
// Steps are not whole milliseconds, so sums need some slack.
const EPSILON = 1e-6;

const HURT_LOCK_MS = 250;
const PUSH = { x: 240, y: 240 } as const;
const ABSORB_REACH = 48;
/** How far each swing reaches from the mouse, looking right. */
const STRIKE_ZONES = {
  golpe: { near: 16, far: 112, top: -104, bottom: -8 },
  golpe_cargado: { near: 16, far: 144, top: -120, bottom: 0 },
} as const;
const STRIKE_DAMAGE = {
  golpe: DAMAGE.hit,
  golpe_cargado: DAMAGE.chargedHit,
} as const;

export interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Puddles always lie on the ground, so they only have a width. */
export type Puddle = Pick<Rect, 'left' | 'right'>;

export interface Place {
  solids: readonly Rect[];
  puddles: readonly Puddle[];
}

export interface MouseInput {
  move: -1 | 0 | 1;
  /** True only in the step in which the control is pressed. */
  jump: boolean;
  hit: boolean;
  absorb: boolean;
}

export const NO_INPUT: MouseInput = {
  move: 0,
  jump: false,
  hit: false,
  absorb: false,
};

export type MouseAnimation = keyof typeof MOUSE_ANIMATION_MS;
type Swing = keyof typeof STRIKE_MS;
type MouseAction = Swing | 'absorber' | 'herido' | 'derrota';

export interface Mouse {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  grounded: boolean;
  /** Time since it last stood on something. Infinity after a jump. */
  airMs: number;
  /** Time left for a remembered jump. Negative when there is none. */
  jumpBufferMs: number;
  action: MouseAction | null;
  actionMs: number;
  /** What the current swing already hit. */
  struck: string[];
  health: number;
  charged: boolean;
  invulnerableMs: number;
  animation: MouseAnimation;
  /** Time inside the animation. It runs slower in a puddle. */
  animationMs: number;
}

export function createMouse(x: number, y: number, health: number): Mouse {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: true,
    airMs: 0,
    jumpBufferMs: -1,
    action: null,
    actionMs: 0,
    struck: [],
    health,
    charged: false,
    invulnerableMs: 0,
    animation: 'quieto',
    animationMs: 0,
  };
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export const mouseBody = ({ x, y }: Mouse): Rect => ({
  left: x - MOVEMENT.bodyWidth / 2,
  right: x + MOVEMENT.bodyWidth / 2,
  top: y - MOVEMENT.bodyHeight,
  bottom: y,
});

/** Moves the mouse one step. Returns the puddle it finished absorbing. */
export function stepMouse(
  mouse: Mouse,
  input: MouseInput,
  place: Place,
): { absorbed: Puddle | null } {
  const absorbed = advanceTimers(mouse, place);
  const inControl = hasControl(mouse);
  const move = inControl ? input.move : 0;
  if (inControl) {
    startJump(mouse, input);
    if (mouse.action === null) startAction(mouse, input, place);
  }
  accelerate(mouse, move, inControl, place);
  const blocked = moveAndCollide(mouse, place.solids);
  mouse.airMs = mouse.grounded ? 0 : mouse.airMs + STEP_MS;
  animate(mouse, move !== 0 && !blocked, place);
  return { absorbed };
}

/** Takes one health point, unless it is invulnerable. */
export function hurtMouse(mouse: Mouse, sourceX: number): boolean {
  if (mouse.action === 'derrota' || mouse.invulnerableMs > EPSILON) {
    return false;
  }
  mouse.health -= 1;
  mouse.jumpBufferMs = -1;
  if (mouse.health <= 0) {
    start(mouse, 'derrota');
    mouse.vx = 0;
  } else {
    start(mouse, 'herido');
    mouse.invulnerableMs = INVULNERABILITY_MS;
    const away = Math.sign(mouse.x - sourceX) || -mouse.facing;
    mouse.vx = away * PUSH.x;
    mouse.vy = -PUSH.y;
    mouse.grounded = false;
    mouse.airMs = Number.POSITIVE_INFINITY;
  }
  mouse.animation = mouse.action ?? mouse.animation;
  mouse.animationMs = 0;
  return true;
}

export function isStriking({ action, actionMs }: Mouse): boolean {
  if (!isSwing(action)) return false;
  const { from, to } = STRIKE_MS[action];
  return actionMs >= from - EPSILON && actionMs < to - EPSILON;
}

/** The area of the current swing, or null when there is none. */
export function strikeZone({ x, y, facing, action }: Mouse): Rect | null {
  if (!isSwing(action)) return null;
  const { near, far, top, bottom } = STRIKE_ZONES[action];
  const ends = [x + facing * near, x + facing * far];
  return {
    left: Math.min(...ends),
    right: Math.max(...ends),
    top: y + top,
    bottom: y + bottom,
  };
}

/** Damage that the swing deals now to a target: each one is hit only once. */
export function strike(mouse: Mouse, target: string, box: Rect): number {
  const zone = strikeZone(mouse);
  if (!zone || !isSwing(mouse.action) || !isStriking(mouse)) return 0;
  if (mouse.struck.includes(target) || !overlaps(zone, box)) return 0;
  mouse.struck.push(target);
  return STRIKE_DAMAGE[mouse.action];
}

const isSwing = (action: MouseAction | null): action is Swing =>
  action !== null && action in STRIKE_MS;

const hasControl = ({ action, actionMs }: Mouse): boolean =>
  action !== 'derrota' &&
  !(action === 'herido' && actionMs < HURT_LOCK_MS - EPSILON);

function start(mouse: Mouse, action: MouseAction): void {
  mouse.action = action;
  mouse.actionMs = 0;
  mouse.struck = [];
}

function advanceTimers(mouse: Mouse, { puddles }: Place): Puddle | null {
  mouse.invulnerableMs = Math.max(0, mouse.invulnerableMs - STEP_MS);
  mouse.jumpBufferMs = Math.max(-1, mouse.jumpBufferMs - STEP_MS);
  mouse.actionMs += STEP_MS;
  const { action } = mouse;
  // Defeat never ends by itself: whoever runs the fight decides what follows.
  if (action === null || action === 'derrota') return null;
  if (mouse.actionMs < MOUSE_ANIMATION_MS[action] - EPSILON) return null;
  mouse.action = null;
  if (action !== 'absorber') return null;
  const puddle = puddleAt(mouse.x, puddles, ABSORB_REACH);
  if (puddle) mouse.charged = true;
  return puddle;
}

function startJump(mouse: Mouse, input: MouseInput): void {
  if (input.jump) mouse.jumpBufferMs = TIMING.jumpBufferMs;
  const hasGround = mouse.grounded || mouse.airMs <= TIMING.coyoteMs + EPSILON;
  // A charged swing cannot be cancelled while it deals damage.
  const committed = mouse.action === 'golpe_cargado' && isStriking(mouse);
  if (mouse.jumpBufferMs < 0 || !hasGround || committed) return;
  mouse.vy = -MOVEMENT.jumpSpeed;
  mouse.grounded = false;
  mouse.airMs = Number.POSITIVE_INFINITY;
  mouse.jumpBufferMs = -1;
  if (mouse.action !== 'herido') mouse.action = null;
}

function startAction(mouse: Mouse, input: MouseInput, place: Place): void {
  if (input.move !== 0) mouse.facing = input.move;
  if (input.hit) {
    start(mouse, mouse.charged ? 'golpe_cargado' : 'golpe');
  } else if (
    input.absorb &&
    mouse.grounded &&
    puddleAt(mouse.x, place.puddles, ABSORB_REACH)
  ) {
    start(mouse, 'absorber');
  }
}

function accelerate(
  mouse: Mouse,
  move: number,
  inControl: boolean,
  place: Place,
): void {
  if (mouse.action === 'absorber') {
    mouse.vx = 0;
  } else if (inControl) {
    const slow = isWading(mouse, place) ? PUDDLE.speedFactor : 1;
    const target = move * MOVEMENT.runSpeed * slow;
    const change = MOVEMENT.acceleration * STEP_S;
    const gap = target - mouse.vx;
    mouse.vx += Math.max(-change, Math.min(change, gap));
  }
  mouse.vy = Math.min(
    mouse.vy + MOVEMENT.gravity * STEP_S,
    MOVEMENT.maxFallSpeed,
  );
}

/** Returns true when something stopped it from the side. */
function moveAndCollide(mouse: Mouse, solids: readonly Rect[]): boolean {
  const { bodyWidth, bodyHeight } = MOVEMENT;
  let blocked = false;
  mouse.x += mouse.vx * STEP_S;
  for (const solid of solids) {
    if (!overlaps(mouseBody(mouse), solid)) continue;
    mouse.x =
      mouse.vx > 0 ? solid.left - bodyWidth / 2 : solid.right + bodyWidth / 2;
    mouse.vx = 0;
    blocked = true;
  }
  mouse.y += mouse.vy * STEP_S;
  mouse.grounded = false;
  for (const solid of solids) {
    // Touching the ground while falling already counts as standing on it.
    const body = mouseBody(mouse);
    if (mouse.vy >= 0) body.bottom += EPSILON;
    if (!overlaps(body, solid)) continue;
    if (mouse.vy >= 0) {
      mouse.y = solid.top;
      mouse.grounded = true;
    } else {
      mouse.y = solid.bottom + bodyHeight;
    }
    mouse.vy = 0;
  }
  return blocked;
}

function animate(mouse: Mouse, running: boolean, place: Place): void {
  const before = mouse.animation;
  if (mouse.action) mouse.animation = mouse.action;
  else if (!mouse.grounded) mouse.animation = mouse.vy < 0 ? 'saltar' : 'caer';
  else mouse.animation = running ? 'correr' : 'quieto';

  if (mouse.action) {
    mouse.animationMs = mouse.actionMs;
  } else if (mouse.animation !== before) {
    mouse.animationMs = 0;
  } else {
    // The feet follow the slower pace of a puddle.
    const slow = mouse.animation === 'correr' && isWading(mouse, place);
    mouse.animationMs += STEP_MS * (slow ? PUDDLE.speedFactor : 1);
  }
}

/** On the ground and inside a puddle, which slows it. */
export const isWading = (
  { grounded, x }: Mouse,
  { puddles }: Pick<Place, 'puddles'>,
): boolean => grounded && puddleAt(x, puddles, 0) !== null;

/** The closest puddle within reach. */
function puddleAt(
  x: number,
  puddles: readonly Puddle[],
  reach: number,
): Puddle | null {
  const distance = ({ left, right }: Puddle) => Math.max(left - x, x - right);
  const near = puddles
    .filter((puddle) => distance(puddle) <= reach)
    .sort((a, b) => distance(a) - distance(b));
  return near[0] ?? null;
}
