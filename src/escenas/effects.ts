// The effects over the drawings: which ones are on, who turns them off and the
// keys that compare them. Each view asks here on every frame, so nothing has to
// be created again when one changes. None of them touches the rules.
import Phaser from 'phaser';
import { Quality } from '../reglas/quality';

/**
 * `step` is its number in the comparison. `until` is the last quality that has
 * it, and what needs `gl` does not exist without WebGL.
 */
const EFFECTS = {
  materials: { step: 2, until: 1, gl: true },
  reflections: { step: 3, until: 0, gl: true },
  bloom: { step: 4, until: 1, gl: true },
  fog: { step: 5, until: 0, gl: true },
  grade: { step: 6, until: 1, gl: true },
  rain: { step: 6, until: 2, gl: false },
  roughness: { step: 7, until: 1, gl: true },
  occlusion: { step: 8, until: 1, gl: true },
  sky: { step: 9, until: 2, gl: false },
  shadows: { step: 10, until: 1, gl: true },
  translucency: { step: 11, until: 1, gl: true },
  particles: { step: 12, until: 1, gl: true },
  motion: { step: 13, until: 0, gl: true },
} as const;
export type Effect = keyof typeof EFFECTS;

/** The first one is in the drawings themselves and cannot be turned off. */
const NAMES = [
  'Geometría detallada',
  'Materiales',
  'Reflejos',
  'Resplandor',
  'Niebla y haces',
  'Color y lluvia',
  'Zonas mojadas',
  'Rincones oscuros',
  'Luz del cielo',
  'Sombras suaves',
  'Papel y tela con luz',
  'Humo, vapor y gotas',
  'Desenfoque al moverse',
] as const;
/** Key of each one: those of the game are never used. */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'E', 'R'];

declare global {
  /** Set by herramientas/archivo.mjs in the page that compares. */
  var compareEffects: boolean | undefined;
}

const hidden = new Set<number>();
let game: Phaser.Game | undefined;
let level = 0;

/** True when a view has to draw this effect in this frame. */
export function effectOn(effect: Effect): boolean {
  const { step, until, gl } = EFFECTS[effect];
  if (hidden.has(step) || level > until) return false;
  return !gl || game?.renderer?.type === Phaser.WEBGL;
}

/**
 * ?comparar=1 gives a key to each effect, and then the quality is fixed. Else a
 * slow computer loses the effects that cost most. ?calidad=0, 1 or 2 fixes it.
 */
export function watchEffects(created: Phaser.Game, query: URLSearchParams) {
  game = created;
  const fixed = query.get('calidad');
  if (fixed !== null) level = Number(fixed) || 0;
  if (query.get('comparar') === '1' || globalThis.compareEffects) {
    compare();
    return;
  }
  if (fixed !== null) return;
  const quality = new Quality();
  let last: number | null = null;
  // Its own frame loop: Phaser smooths the times that it gives.
  const onFrame = (now: number) => {
    requestAnimationFrame(onFrame);
    if (last !== null && quality.frame(now - last)) level = quality.level;
    last = now;
  };
  requestAnimationFrame(onFrame);
}

function compare(): void {
  const panel = document.createElement('div');
  panel.id = 'comparar';
  panel.setAttribute('role', 'status');
  Object.assign(panel.style, {
    position: 'fixed',
    left: '0',
    bottom: '0',
    padding: '3px 10px',
    background: '#1b1712e0',
    color: '#f3efe6',
    font: '15px/1.3 "EB Garamond", serif',
    whiteSpace: 'pre-line',
    pointerEvents: 'none',
  });
  document.body.append(panel);
  const show = (note = '') => {
    const lines = NAMES.map((name, i) => {
      const state = i === 0 ? 'fijo' : hidden.has(i + 1) ? 'no' : 'sí';
      return `${KEYS[i]} ${name}: ${state}`;
    });
    panel.textContent = [...lines, note].join('  ·  ').replace(/[·\s]+$/, '');
  };
  show();
  window.addEventListener('keydown', ({ code, repeat }) => {
    const pressed = /^(?:Digit|Numpad|Key)(.)$/.exec(code)?.[1];
    const step = KEYS.indexOf(pressed ?? '') + 1;
    if (!step || repeat) return;
    if (step === 1) {
      show('El paso 1 está en los dibujos: no se apaga.');
      return;
    }
    if (!hidden.delete(step)) hidden.add(step);
    show();
  });
}
