// Grey shapes shared by the test room and the level, until the art of F2.
import Phaser from 'phaser';
import type { Puddle, Rect } from '../reglas/mouse';

export const INK = '#1b1712';
export const STONE = 0x8d8a84;
export const STONE_LIGHT = 0xf3efe6;
export const STONE_DARK = 0x5f5c57;
export const PUDDLE_INK = 0x2f5d8a;
export const PUDDLE_LIGHT = 0xa9cdec;
const HIT_FEEDBACK_MS = 160;

type Graphics = Phaser.GameObjects.Graphics;

/** What can be stepped on has a light edge. */
export function drawStone(
  graphics: Graphics,
  { left, right, top, bottom }: Rect,
): void {
  graphics.fillStyle(STONE).fillRect(left, top, right - left, bottom - top);
  graphics.fillStyle(STONE_LIGHT).fillRect(left, top, right - left, 4);
}

export function drawPuddle(
  graphics: Graphics,
  { left, right }: Puddle,
  ground: number,
  ready: boolean,
  timeMs: number,
): void {
  const middle = (left + right) / 2;
  const width = right - left;
  if (!ready) {
    graphics.lineStyle(2, PUDDLE_INK, 0.35);
    graphics.strokeEllipse(middle, ground + 3, width, 10);
    return;
  }
  graphics.fillStyle(PUDDLE_INK).fillEllipse(middle, ground + 3, width, 16);
  // The light moves, so the ink can be told apart without its colour.
  graphics.fillStyle(PUDDLE_LIGHT);
  for (const [i, share] of [0.2, 0.5, 0.78].entries()) {
    const wave = Math.sin(timeMs / 420 + i * 2);
    const length = 26 + 10 * Math.cos(timeMs / 510 + i);
    const x = left + share * width + 10 * wave;
    graphics.fillEllipse(x, ground + 1 + (i % 2) * 4, length, 3);
  }
}

/** Something that breaks with hits: shakes and cracks. */
export function drawBreakable(
  graphics: Graphics,
  { left, right, top, bottom }: Rect,
  state: { health: number; sinceHitMs: number; cracks: number },
  colour = STONE,
): void {
  const { health, sinceHitMs, cracks } = state;
  const width = right - left;
  graphics.clear();
  graphics.x = 0;
  if (health <= 0) {
    graphics.lineStyle(2, STONE_DARK, 0.4);
    graphics.strokeRect(left, top, width, bottom - top);
    return;
  }
  const shock = Math.max(0, 1 - sinceHitMs / HIT_FEEDBACK_MS);
  // Before the first hit the time is infinite, which has no cosine.
  if (shock > 0) graphics.x = shock * 6 * Math.cos(sinceHitMs / 12);
  graphics.fillStyle(colour).fillRect(left, top, width, bottom - top);
  graphics.fillStyle(STONE_LIGHT).fillRect(left, top, width, 4);
  const crackColour = colour === STONE ? STONE_DARK : STONE_LIGHT;
  if (cracks >= 1) crack(graphics, crackColour, left + 30, top, 1);
  if (cracks >= 2) crack(graphics, crackColour, right - 34, bottom - 14, -1);
  if (shock > 0) {
    graphics.fillStyle(STONE_LIGHT, 0.6 * shock);
    graphics.fillRect(left, top, width, bottom - top);
  }
}

function crack(
  graphics: Graphics,
  colour: number,
  x: number,
  y: number,
  down: number,
): void {
  const turns = [14, -18, 22, -12, 16, -20, 10];
  graphics.lineStyle(5, colour).beginPath().moveTo(x, y);
  let [cx, cy] = [x, y];
  for (const turn of turns) {
    cx += turn * down;
    cy += 28 * down;
    graphics.lineTo(cx, cy);
  }
  graphics.strokePath();
}

export function writeText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: '"EB Garamond", serif',
    fontSize: `${size}px`,
    color: INK,
    resolution: scene.scale.width > window.innerWidth ? 1 : 2,
  });
}

/** Read by the tests and herramientas/captura.mjs after the first frame. */
export function signalReady(scene: Phaser.Scene): void {
  scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
    document.documentElement.dataset.renderer =
      scene.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
  });
}
