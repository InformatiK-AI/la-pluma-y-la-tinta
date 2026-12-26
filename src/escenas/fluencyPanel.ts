import Phaser from 'phaser';
import {
  Fluency,
  type FluencyResult,
  SMOOTH_FRAME_MS,
  SMOOTH_GOAL,
} from '../reglas/fluency';
import { JOURNEY } from './LevelScene';

const REFRESH_MS = 500;

/**
 * ?medir=1: measures every frame and shows the result over the game. It is a
 * page element and not a Phaser text, to weigh as little as possible.
 */
export function showFluency(game: Phaser.Game): void {
  const panel = document.createElement('div');
  panel.id = 'fluidez';
  panel.setAttribute('role', 'status');
  Object.assign(panel.style, {
    position: 'fixed',
    right: '12px',
    bottom: '12px',
    padding: '8px 14px',
    background: '#1b1712',
    color: '#f3efe6',
    border: '2px solid #f3efe6',
    font: '18px/1.35 "EB Garamond", serif',
    whiteSpace: 'pre-line',
    pointerEvents: 'none',
  });
  document.body.append(panel);

  let fluency = new Fluency();
  let finished = false;
  let shownAt = Number.NEGATIVE_INFINITY;
  const show = () => {
    panel.textContent = describe(fluency.result, finished, game);
  };
  // Its own frame loop: Phaser smooths the times that it gives to the Scenes.
  const onFrame = (now: number) => {
    requestAnimationFrame(onFrame);
    if (finished) return;
    fluency.frame(now);
    if (now - shownAt < REFRESH_MS) return;
    shownAt = now;
    show();
  };
  requestAnimationFrame(onFrame);
  document.addEventListener('visibilitychange', () => fluency.skip());
  game.events.on(JOURNEY.finished, () => {
    finished = true;
    show();
  });
  game.events.on(JOURNEY.restarted, () => {
    fluency = new Fluency();
    finished = false;
  });
}

function describe(
  result: FluencyResult,
  finished: boolean,
  { renderer }: Phaser.Game,
): string {
  if (result.measuredMs === 0) return 'Fluidez: empezando a medir';
  const number = (value: number, digits = 0) =>
    value.toLocaleString('es', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  const verdict =
    result.passed === null
      ? 'faltan datos'
      : result.passed
        ? 'cumple la meta'
        : 'no cumple la meta';
  // Rounded down, so that 94,96 % is never shown as the goal.
  const smooth = Math.floor(result.smooth * 1000) / 10;
  return [
    finished
      ? `Fluidez, resultado del recorrido: ${verdict}`
      : `Fluidez, midiendo: ${verdict}`,
    `${number(smooth, 1)} % de los cuadros en ${SMOOTH_FRAME_MS} ms o menos (meta: ${number(SMOOTH_GOAL * 100)} %)`,
    `${number(result.framesPerSecond)} cuadros por segundo · el más lento: ${number(result.worstMs)} ms · ${number(result.measuredMs / 1000)} s medidos · ${renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas'}`,
  ].join('\n');
}
