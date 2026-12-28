// The light of the photo of the sky inside of the library: what is seen through
// each window, and the colour and the slant of what enters by them.
import type Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { partsOf } from './haze';
import { DEPTHS, PANES } from './libraryMap';
import { SKY } from './sky';

const WALL_WIDTH = 2400;

/** A colour as strong as it can be without changing it. */
function full(colour: number): [number, number, number] {
  const [r, g, b] = partsOf(colour);
  const most = Math.max(r, g, b);
  return [r / most, g / most, b / most];
}
/** Paler than the sky, so that it is never taken for ink. */
export const FROM_ABOVE = full(SKY.zenith).map((part) => 0.45 + 0.5 * part) as [
  number,
  number,
  number,
];
export const FROM_WINDOW = full(SKY.horizon);
/** How much it goes to the left as it falls: away from where the sun is. */
export const SLANT = Math.sign(SKY.sun.side) * 0.7 * SKY.sun.low;

/** The glass of each window, with its part of the sky behind the leads. */
export function addPanes(
  { textures, add }: Phaser.Scene,
  wall: string,
): Phaser.GameObjects.Image[] {
  const source = textures.get(wall).getSourceImage() as HTMLImageElement;
  const scale = SCREEN.height / source.height;
  return PANES.map(({ x, y, wide, high, round }, i) => {
    const key = `sky-pane-${i}`;
    // The arches go higher than their glass with rain.
    const top = round ? y - high : y - high - 48;
    const [w, h] = [2 * wide, y + high - top].map((v) => Math.ceil(v / scale));
    const place = () =>
      add
        .image(x - wide, top, key)
        .setOrigin(0)
        .setScale(scale)
        .setScrollFactor(DEPTHS.wall, 1);
    if (textures.exists(key)) return place();
    const canvas = textures.createCanvas(key, w, h);
    if (!canvas) return place();
    const { context } = canvas;
    const box = [(x - wide) / scale, top / scale, w, h] as const;
    context.drawImage(source, ...box, 0, 0, w, h);
    const glass = context.getImageData(0, 0, w, h);
    const from = ((x - wide) / WALL_WIDTH) * SKY.columns;
    for (let p = 0; p < w * h; p++) {
      const [px, py] = [p % w, Math.floor(p / w)];
      const [u, v] = [(2 * px) / w - 1, (py * scale) / (2 * high)];
      const inside = round
        ? Math.hypot(u, (2 * py) / h - 1) < 0.99
        : Math.abs(u) < Math.sqrt(1 - Math.max(0, 1 - v / 0.34) ** 2);
      const [r, g, b] = glass.data.subarray(p * 4, p * 4 + 3);
      const bright = 0.3 * r + 0.59 * g + 0.11 * b;
      // The leads and the ink stay dark: only the glass takes the sky.
      const least = 74 + 46 * Math.min(1, v);
      const clear = Math.max(0, Math.min(1, (bright - least) / 26));
      const shift = (px / w) * ((2 * wide) / WALL_WIDTH) * SKY.columns;
      const colour = skyAt(from + shift, (py / h) * (SKY.rows - 1));
      glass.data.set(colour, p * 4);
      glass.data[p * 4 + 3] = inside ? 255 * clear : 0;
    }
    context.putImageData(glass, 0, 0);
    canvas.refresh();
    return place();
  });
}

/** Colour between those of the photo, a little paler. */
function skyAt(column: number, row: number): number[] {
  const at = (c: number, r: number) => {
    const column = Math.min(SKY.columns - 1, Math.max(0, c));
    return partsOf(
      SKY.colours[Math.min(SKY.rows - 1, r) * SKY.columns + column],
    );
  };
  const [c, r] = [Math.floor(column - 0.5), Math.floor(row)];
  const [u, v] = [column - 0.5 - c, row - r];
  return [0, 1, 2].map((i) => {
    const upper = at(c, r)[i] * (1 - u) + at(c + 1, r)[i] * u;
    const lower = at(c, r + 1)[i] * (1 - u) + at(c + 1, r + 1)[i] * u;
    return 26 + 0.94 * (upper * (1 - v) + lower * v);
  });
}
