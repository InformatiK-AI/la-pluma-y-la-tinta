// Texts of docs/diseno.md, section 6, all of them, and the names of the
// controls that go inside them.
import type { Controls, Device } from './actions';

export const TEXTS = {
  tip_move: 'Muévete con {left} y {right}',
  tip_jump: 'Salta con {jump}',
  tip_absorb: 'La tinta frena. Absórbela con {absorb}',
  tip_hit: 'Golpea la mancha con {hit}',
  tip_charged: 'Con tinta en la pluma, el golpe rompe el doble',
  checkpoint: 'Algo respira al fondo de la sala.',
  tip_boss: 'Espera a que se canse y golpea.',
  help: 'El monstruo pierde fuerza: ahora ataca un poco más lento.',
  title: 'La pluma y la tinta',
  menu_play: 'Jugar',
  menu_options: 'Opciones',
  menu_resume: 'Continuar',
  menu_quit: 'Salir al título',
  menu_back: 'Volver',
  diff_title: 'Elige la dificultad',
  diff_easy: 'Fácil',
  diff_easy_text: 'Para disfrutar sin apuro.',
  diff_normal: 'Normal',
  diff_normal_text: 'Tendrás que aprender los ataques.',
  diff_hard: 'Difícil',
  diff_hard_text: 'Cada error pesa.',
  pause_title: 'Pausa',
  opt_controls_keyboard: 'Controles de teclado',
  opt_controls_gamepad: 'Controles de mando',
  opt_left: 'Ir a la izquierda',
  opt_right: 'Ir a la derecha',
  opt_jump: 'Saltar',
  opt_hit: 'Golpear',
  opt_absorb: 'Absorber',
  opt_music: 'Música',
  opt_sfx: 'Efectos',
  opt_reset: 'Restablecer',
  opt_press_key: 'Presiona una tecla (Esc para cancelar)',
  opt_press_button: 'Presiona un botón (Esc para cancelar)',
  defeat_title: 'La tinta te venció',
  defeat_retry: 'Volver a intentar',
  defeat_change: 'Cambiar dificultad',
  win_title: 'La tinta se aquieta',
  win_text: 'La biblioteca vuelve a respirar.',
  win_again: 'Jugar de nuevo',
  win_menu: 'Volver al título',
} as const;
export type TextId = keyof typeof TEXTS;

const NAMES: Record<string, string> = {
  'key:ArrowLeft': '←',
  'key:ArrowRight': '→',
  'key:ArrowUp': '↑',
  'key:ArrowDown': '↓',
  'key:Space': 'Espacio',
  'key:Enter': 'Intro',
  'key:Backspace': 'Retroceso',
  'key:Delete': 'Suprimir',
  'key:ShiftLeft': 'Mayús izquierda',
  'key:ShiftRight': 'Mayús derecha',
  'key:CapsLock': 'Bloq Mayús',
  'key:NumpadEnter': 'Intro numérico',
  'key:Comma': 'coma',
  'key:Period': 'punto',
  'pad:axis0-': 'palanca ←',
  'pad:axis0+': 'palanca →',
  'pad:button0': 'el botón de abajo (A o cruz)',
  'pad:button1': 'el botón derecho (B o círculo)',
  'pad:button2': 'el botón izquierdo (X o cuadrado)',
  'pad:button3': 'el botón de arriba (Y o triángulo)',
  'pad:button4': 'el botón superior izquierdo (LB o L1)',
  'pad:button5': 'el botón superior derecho (RB o R1)',
  'pad:button6': 'el gatillo izquierdo (LT o L2)',
  'pad:button7': 'el gatillo derecho (RT o R2)',
  'pad:button8': 'Select',
  'pad:button9': 'Start',
  'pad:button10': 'la palanca izquierda',
  'pad:button11': 'la palanca derecha',
  'pad:button12': 'cruceta ↑',
  'pad:button13': 'cruceta ↓',
  'pad:button14': 'cruceta ←',
  'pad:button15': 'cruceta →',
  'pad:axis1-': 'palanca ↑',
  'pad:axis1+': 'palanca ↓',
  'pad:axis2-': 'palanca derecha ←',
  'pad:axis2+': 'palanca derecha →',
  'pad:axis3-': 'palanca derecha ↑',
  'pad:axis3+': 'palanca derecha ↓',
};

const nameOf = (control: string): string =>
  NAMES[control] ??
  control
    .replace(/^key:(?:Key|Digit)?/, '')
    .replace(/^Numpad(.)/, 'Numérico $1')
    .replace(/^pad:button/, 'botón ')
    .replace(/^pad:axis/, 'eje ');

/** Everything assigned to an action on a device, for the options. */
export function controlList(
  controls: readonly string[],
  device: Device,
): string {
  const list = controls
    .filter((control) => control.startsWith(`${device}:`))
    .map((control) => nameOf(control).replace(/^(el|la) /, ''))
    .join(' o ');
  return list.charAt(0).toUpperCase() + list.slice(1);
}

/** The keys of an action, or its first control on the gamepad. */
export function controlName(controls: readonly string[], device: Device) {
  const names = controls
    .filter((control) => control.startsWith(`${device}:`))
    .map(nameOf);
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
