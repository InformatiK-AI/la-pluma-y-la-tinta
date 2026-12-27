/**
 * The only place where keys and buttons become actions. Every physical control
 * is a text such as `key:KeyJ` or `pad:button2`, so changing the controls means
 * passing another table.
 */
export type Action = 'left' | 'right' | 'jump' | 'hit' | 'absorb';
export type Controls<A extends string = Action> = Record<A, readonly string[]>;

/** `code` is a KeyboardEvent code: the place of the key, not its letter. */
export const key = (code: string): string => `key:${code}`;

export const padControls = {
  button: (index: number): string => `pad:button${index}`,
  axis: (index: number, direction: -1 | 1): string =>
    `pad:axis${index}${direction < 0 ? '-' : '+'}`,
};

/** Table of docs/contrato.md, with the standard gamepad numbers. */
export const DEFAULT_CONTROLS: Controls = {
  left: [
    key('ArrowLeft'),
    key('KeyA'),
    padControls.axis(0, -1),
    padControls.button(14),
  ],
  right: [
    key('ArrowRight'),
    key('KeyD'),
    padControls.axis(0, 1),
    padControls.button(15),
  ],
  jump: [key('Space'), padControls.button(0)],
  hit: [key('KeyJ'), padControls.button(2)],
  absorb: [key('KeyK'), padControls.button(1)],
};

/** The part of the browser's Gamepad that the game reads. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

export interface ActionState<A extends string = Action> {
  /** Actions pressed since the last read. */
  pressed: Set<A>;
  /** Every control pressed since the last read, with an action or not. */
  controls: ReadonlySet<string>;
  move: -1 | 0 | 1;
}

export type Device = 'key' | 'pad';

const STICK_THRESHOLD = 0.4;

export class ActionReader<A extends string = Action> {
  private readonly keys = new Set<string>();
  private pads = new Set<string>();
  private fresh = new Set<string>();
  /** When each control was last pressed, to know which direction wins. */
  private readonly order = new Map<string, number>();
  private count = 0;
  /** What the player touched last, to name the right control on screen. */
  device: Device = 'key';

  constructor(private readonly controls: Controls<A | Action>) {}

  /** A key that repeats was already held, so it moves but is not a press. */
  down(control: string, repeated = false): void {
    if (this.keys.has(control)) return;
    this.keys.add(control);
    this.press(control);
    if (repeated) this.fresh.delete(control);
  }

  up(control: string): void {
    this.keys.delete(control);
  }

  /** Without focus the page never hears that the keys were released. */
  releaseKeys(): void {
    this.keys.clear();
    this.fresh.clear();
  }

  /** Call once per frame. */
  read(pads: readonly (PadLike | null)[]): ActionState<A | Action> {
    const now = new Set(pads.flatMap((pad) => (pad ? pressedIn(pad) : [])));
    for (const control of now) if (!this.pads.has(control)) this.press(control);
    this.pads = now;

    const { fresh } = this;
    this.fresh = new Set();
    const pressed = new Set<A | Action>();
    for (const action of Object.keys(this.controls) as (A | Action)[]) {
      if (this.controls[action].some((control) => fresh.has(control))) {
        pressed.add(action);
      }
    }
    const left = this.lastPress('left', fresh);
    const right = this.lastPress('right', fresh);
    return {
      pressed,
      controls: fresh,
      move: left === right ? 0 : left > right ? -1 : 1,
    };
  }

  private press(control: string): void {
    this.fresh.add(control);
    this.device = control.startsWith('pad:') ? 'pad' : 'key';
    this.order.set(control, ++this.count);
  }

  /** 0 when nothing holds the action. */
  private lastPress(action: Action, fresh: Set<string>): number {
    const times = this.controls[action]
      .filter((c) => this.keys.has(c) || this.pads.has(c) || fresh.has(c))
      .map((c) => this.order.get(c) ?? 0);
    return Math.max(0, ...times);
  }
}

function pressedIn({ axes, buttons }: PadLike): string[] {
  const found = buttons.flatMap(({ pressed }, i) =>
    pressed ? [padControls.button(i)] : [],
  );
  axes.forEach((value, i) => {
    if (Math.abs(value) >= STICK_THRESHOLD) {
      found.push(padControls.axis(i, value < 0 ? -1 : 1));
    }
  });
  return found;
}
