// Texts of docs/diseno.md, section 6, that the level uses, and the names of the
// controls that go inside them.
import type { Controls, Device } from './actions';

export const TEXTS = {
  tip_move: 'Muévete con {left} y {right}',
  tip_jump: 'Salta con {jump}',
  tip_absorb: 'La tinta frena. Absórbela con {absorb}',
  tip_hit: 'Golpea la mancha con {hit}',
  tip_charged: 'Con tinta en la pluma, el golpe rompe el doble',
  checkpoint: 'Algo respira al fondo de la sala.',
  // Only until the fight exists (F2-05).
  end_title: 'Llegaste a la sala final',
  end_restart: 'Vuelve a empezar con {restart}',
} as const;
export type TextId = keyof typeof TEXTS;

const NAMES: Record<string, string> = {
  'key:ArrowLeft': '←',
  'key:ArrowRight': '→',
  'key:ArrowUp': '↑',
  'key:ArrowDown': '↓',
  'key:Space': 'Espacio',
  'pad:axis0-': 'palanca ←',
  'pad:axis0+': 'palanca →',
  'pad:button0': 'el botón de abajo (A o cruz)',
  'pad:button1': 'el botón derecho (B o círculo)',
  'pad:button2': 'el botón izquierdo (X o cuadrado)',
  'pad:button9': 'Start',
};

/** The keys of an action, or its first control on the gamepad. */
export function controlName(controls: readonly string[], device: Device) {
  const names = controls
    .filter((control) => control.startsWith(`${device}:`))
    .map(
      (control) => NAMES[control] ?? control.replace(/^\w+:(?:Key|Digit)?/, ''),
    );
  const [first = '', ...others] = names;
  // One is enough on the gamepad: its names are long.
  if (device === 'pad' || others.length === 0) return first;
  return `${first} (${others.join(', ')})`;
}

/** Puts the assigned controls in the places marked with braces. */
export const textFor = <A extends string>(
  id: TextId,
  controls: Controls<A>,
  device: Device,
): string =>
  TEXTS[id].replace(/\{(\w+)\}/g, (_, action: A) =>
    controlName(controls[action], device),
  );
