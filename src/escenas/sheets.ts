// Old parchments and torn cloths that hang near the fires. They are thin: the
// light behind goes through them, more where the fibres are open and less where
// there is ink, a fold or a patch.
import type Phaser from 'phaser';
import { noise, some } from './haze';

export const SHEETS = ['sheet-paper', 'sheet-map', 'sheet-cloth'] as const;
export type Sheet = (typeof SHEETS)[number];
/** Its size on the screen, and pixels of the texture for each one of it. */
const SIZE = {
  'sheet-paper': { width: 120, height: 164 },
  'sheet-map': { width: 168, height: 122 },
  'sheet-cloth': { width: 132, height: 236 },
} as const;
export const SHEET_DETAIL = 1.5;

export function createSheets({ textures }: Phaser.Scene): void {
  for (const [seed, key] of SHEETS.entries()) {
    if (textures.exists(key)) continue;
    const { width, height } = SIZE[key];
    const [w, h] = [width * SHEET_DETAIL, height * SHEET_DETAIL];
    const canvas = textures.createCanvas(key, w, h);
    if (!canvas) continue;
    const { context } = canvas;
    const cloth = key === 'sheet-cloth';
    if (!cloth) write(context, w, h, key === 'sheet-map', seed);
    const image = context.getImageData(0, 0, w, h);
    const { data } = image;
    for (let p = 0; p < w * h; p++) {
      const [x, y] = [p % w, Math.floor(p / w)];
      const [u, v] = [x / w, y / h];
      const cloud = noise(x / 34, y / 34, 999, seed + 5);
      // Threads that cross in the cloth, and pulp in the paper.
      const fibre = cloth
        ? 0.5 + 0.25 * Math.sin(x * 2.1) + 0.25 * Math.sin(y * 1.9)
        : noise(x / 2.2, y / 5, 999, seed + 9);
      const fold = cloth
        ? 0.62 + 0.38 * Math.sin(u * 21 + 2.5 * noise(v * 3, u * 2, 99, 4))
        : 1 - 0.35 * Math.max(0, 1 - Math.abs(v - 0.5) * 26);
      const thin = (0.5 + 0.34 * cloud + 0.16 * fibre) * fold;
      const ink = 1 - (0.86 * data[p * 4 + 3]) / 255;
      const colour = cloth ? [206, 178, 138] : [236, 214, 164];
      for (let i = 0; i < 3; i++) data[p * 4 + i] = colour[i] * thin * ink;
      data[p * 4 + 3] = 255 * whole(u, v, cloth, seed);
    }
    context.putImageData(image, 0, 0);
    canvas.refresh();
  }
}

/** 1 inside of the sheet and 0 where it is torn. */
function whole(u: number, v: number, cloth: boolean, seed: number): number {
  const rag = (t: number, side: number) =>
    noise(t * 11, side, 99, seed + 20) * 0.7 +
    noise(t * 37, side, 99, seed + 24) * 0.3;
  const side = 0.055 * rag(v, 1);
  const end = cloth
    ? 0.06 + 0.4 * rag(u, 2) ** 2 + 0.1 * Math.abs(Math.sin(u * 14))
    : 0.02 + 0.07 * rag(u, 2);
  let least = Math.min(
    ...[(u - side) * 60, (1 - side - u) * 60],
    ...[(v - 0.012) * 90, (1 - end - v) * 60],
  );
  for (let i = 0; i < (cloth ? 7 : 2); i++) {
    // What the moths ate.
    const [x, y] = [0.14 + 0.72 * some(seed * 9 + i), 0.2 + 0.6 * some(i + 61)];
    const hole = (0.014 + 0.03 * some(i + 71)) * (1 + 0.5 * rag(u + v, 3));
    least = Math.min(least, (Math.hypot(u - x, (v - y) * 1.5) - hole) * 90);
  }
  return Math.max(0, Math.min(1, least));
}

/** Lines of a text, or a plan of the library with its notes. */
function write(
  context: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: boolean,
  seed: number,
): void {
  context.strokeStyle = '#000';
  context.lineCap = 'round';
  if (plan) {
    context.lineWidth = 3;
    context.strokeRect(w * 0.12, h * 0.16, w * 0.5, h * 0.62);
    context.beginPath();
    context.arc(w * 0.37, h * 0.47, h * 0.2, 0, 7);
    context.moveTo(w * 0.12, h * 0.47);
    context.lineTo(w * 0.62, h * 0.47);
    context.moveTo(w * 0.37, h * 0.16);
    context.lineTo(w * 0.37, h * 0.78);
    context.stroke();
  }
  const [left, right] = plan ? [0.68, 0.9] : [0.14, 0.86];
  for (let i = 0; i < 15; i++) {
    const y = h * (0.12 + 0.05 * i);
    if (!plan && (i === 1 || i === 9)) continue;
    let x = w * left;
    const end = w * (right - 0.16 * some(seed + i * 3));
    for (let k = 0; x < end; k++) {
      const long = 7 + 20 * some(seed + i * 17 + k);
      context.lineWidth = 2 + 1.6 * some(i + k * 5);
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + long / 2, y - 3, Math.min(end, x + long), y);
      context.stroke();
      x += long + 6;
    }
  }
}
