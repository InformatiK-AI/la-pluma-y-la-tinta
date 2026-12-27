// What the player can change in the options, and how it is saved as text.
import { type Action, type Controls, DEFAULT_CONTROLS } from './actions';
import { DEFAULT_VOLUMES } from './sounds';

export const MAX_VOLUME = 10;
export type Channel = 'music' | 'sfx';

export interface Settings {
  controls: Controls;
  /** From 0 to MAX_VOLUME. */
  volumes: Record<Channel, number>;
}

export const DEFAULT_SETTINGS: Settings = {
  controls: DEFAULT_CONTROLS,
  volumes: DEFAULT_VOLUMES,
};

export const ACTIONS = Object.keys(DEFAULT_CONTROLS) as Action[];

/** Escape and Start always open the pause, and the rest are of the browser. */
const RESERVED =
  /^key:(Escape|Tab|ContextMenu|Unidentified|Meta.*|F\d+|)$|^pad:button(9|16)$/;
const VALID = /^(key:\w+|pad:(button\d+|axis\d+[+-]))$/;

export const canAssign = (control: string): boolean =>
  VALID.test(control) && !RESERVED.test(control);

const deviceOf = (control: string): string => control.split(':')[0];

/**
 * Gives a control to an action, in place of those that it had on the same
 * device. If another action was using it, that one keeps the old ones.
 */
export function assign(
  controls: Controls,
  action: Action,
  control: string,
): Controls {
  if (!canAssign(control)) return controls;
  const same = (other: string) => deviceOf(other) === deviceOf(control);
  const old = controls[action].filter(same);
  const next: Record<Action, readonly string[]> = { ...controls };
  for (const other of ACTIONS) {
    if (other === action) continue;
    next[other] = controls[other].flatMap((c) => (c === control ? old : [c]));
  }
  next[action] = [...controls[action].filter((c) => !same(c)), control];
  return next;
}

export const setVolume = (value: number): number =>
  Math.max(0, Math.min(MAX_VOLUME, Math.round(value)));

/** Reads saved settings. Anything strange in them goes back to the default. */
export function parseSettings(text: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    saved = JSON.parse(text ?? '{}') ?? {};
  } catch {
    // Damaged text counts as nothing saved.
  }
  const controls = saved.controls as Controls;
  const volumes = (saved.volumes ?? {}) as Partial<Record<Channel, unknown>>;
  const volume = (channel: Channel) => {
    const value = volumes[channel];
    return typeof value === 'number' && Number.isFinite(value)
      ? setVolume(value)
      : DEFAULT_SETTINGS.volumes[channel];
  };
  return {
    controls: areControls(controls) ? controls : DEFAULT_CONTROLS,
    volumes: { music: volume('music'), sfx: volume('sfx') },
  };
}

/** Each action has something on both devices and nothing is used twice. */
function areControls(value: unknown): value is Controls {
  if (typeof value !== 'object' || value === null) return false;
  const table = value as Partial<Record<Action, unknown>>;
  const all: string[] = [];
  for (const action of ACTIONS) {
    const list = table[action];
    if (!Array.isArray(list)) return false;
    if (!list.every((c) => typeof c === 'string' && canAssign(c))) return false;
    if (!['key', 'pad'].every((d) => list.some((c) => deviceOf(c) === d))) {
      return false;
    }
    all.push(...list);
  }
  return new Set(all).size === all.length;
}
