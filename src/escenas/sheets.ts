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
/** Room over the sheet for its cord, and the nail that holds it. */
const CORD = 58;
export const NAIL = 9;

export function createSheets({ textures }: Phaser.Scene): void {
  for (const [seed, key] of SHEETS.entries()) {
    if (textures.exists(key)) continue;
    const { width, height } = SIZE[key];
    const [w, h] = [width * SHEET_DETAIL, height * SHEET_DETAIL];
    const canvas = textures.createCanvas(key, w, h + CORD);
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
      // Long threads in the cloth, and pulp in the paper.
      const fibre = noise(x / (cloth ? 3 : 2.2), y / (cloth ? 60 : 5), 999, 9);
      const fold = cloth
        ? 0.74 + 0.26 * Math.sin(u * 21 + 2.5 * noise(v * 3, u * 2, 99, 4))
        : 1 - 0.35 * Math.max(0, 1 - Math.abs(v - 0.5) * 26);
      const thin = (0.5 + 0.34 * cloud + 0.16 * fibre) * fold;
      const ink = 1 - (0.86 * data[p * 4 + 3]) / 255;
      const colour = cloth ? [196, 184, 160] : [226, 212, 180];
      for (let i = 0; i < 3; i++) data[p * 4 + i] = colour[i] * thin * ink;
      data[p * 4 + 3] = 255 * whole(u, v, cloth, seed);
    }
    context.clearRect(0, 0, w, h);
    context.putImageData(image, 0, CORD);
    hold(context, w, cloth);
    canvas.refresh();
  }
}

/** A cord from a nail to both corners, and a stick along the cloth. */
function hold(
  context: CanvasRenderingContext2D,
  w: number,
  cloth: boolean,
): void {
  const [left, right] = cloth ? [0.02, 0.98] : [0.1, 0.9];
  const stroke = (colour: string, wide: number, points: number[][]) => {
    context.strokeStyle = colour;
    context.lineWidth = wide;
    context.lineCap = 'round';
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.stroke();
  };
  const cord = [
    [w * left, CORD + 6],
    [w / 2, NAIL],
    [w * right, CORD + 6],
  ];
  stroke('#1b1712', 6, cord);
  stroke('#b5a88c', 3, cord);
  if (cloth) {
    const stick = [
      [5, CORD + 7],
      [w - 5, CORD + 7],
    ];
    stroke('#1b1712', 11, stick);
    stroke('#8d8068', 6, stick);
  } else {
    // A knot in each corner.
    for (const share of [left, right]) {
      context.fillStyle = '#1b1712';
      context.beginPath();
      context.arc(w * share, CORD + 7, 5, 0, 7);
      context.fill();
    }
  }
  context.fillStyle = '#1b1712';
  context.beginPath();
  context.arc(w / 2, NAIL, 8, 0, 7);
  context.fill();
  context.fillStyle = '#c9bfa8';
  context.beginPath();
  context.arc(w / 2 - 1, NAIL - 2, 4, 0, 7);
  context.fill();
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
  for (let i = 0; i < (cloth ? 3 : 2); i++) {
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
    // Rooms and corridors with their doors, and a stair.
    context.lineWidth = 3;
    const walls = [
      [0.1, 0.18, 0.34, 0.18, 0.34, 0.42],
      [0.34, 0.54, 0.34, 0.8, 0.1, 0.8, 0.1, 0.18],
      [0.1, 0.56, 0.22, 0.56],
      [0.34, 0.3, 0.6, 0.3, 0.6, 0.5],
      [0.34, 0.68, 0.6, 0.68, 0.6, 0.6],
      [0.46, 0.68, 0.46, 0.84, 0.6, 0.84, 0.6, 0.68],
    ];
    context.beginPath();
    for (const [x, y, ...rest] of walls) {
      context.moveTo(w * x, h * y);
      for (let i = 0; i < rest.length; i += 2) {
        context.lineTo(w * rest[i], h * rest[i + 1]);
      }
    }
    for (let i = 0; i < 6; i++) {
      context.moveTo(w * (0.13 + 0.025 * i), h * 0.64);
      context.lineTo(w * (0.13 + 0.025 * i), h * 0.76);
    }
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
