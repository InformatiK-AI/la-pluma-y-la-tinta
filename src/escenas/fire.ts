// Living fire that the browser draws once when it starts, so that it weighs
// nothing: twenty-four pictures of each flame, whose end meets their beginning.
import type Phaser from 'phaser';
import { noise, some } from './haze';

/** Pale amber, the cold fire of the silent room and the red of the last one. */
export type Fire = 'warm' | 'teal' | 'red';
type Colour = readonly [number, number, number];

/** From the heart of the flame to the border that goes out. */
const COLOURS: Record<Fire, readonly [Colour, Colour, Colour]> = {
  warm: [
    [255, 250, 234],
    [250, 214, 158],
    [204, 128, 78],
  ],
  teal: [
    [250, 255, 252],
    [156, 226, 212],
    [66, 146, 142],
  ],
  red: [
    [255, 164, 98],
    [190, 34, 52],
    [96, 10, 34],
  ],
};

const FRAMES = 24;
const FRAMES_PER_SECOND = 17;
/** Candles, and what burns in a bowl or in the inkwell. */
const SIZES = {
  small: { width: 44, height: 88, base: 78, tall: 58, wide: 11, seed: 3 },
  large: { width: 84, height: 168, base: 150, tall: 112, wide: 24, seed: 11 },
} as const;
const FLAMES = [
  ['small', 'warm'],
  ['small', 'teal'],
  ['large', 'teal'],
  ['large', 'red'],
] as const;
type Size = keyof typeof SIZES;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const step = (v: number, from: number, to: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Cut of the flame at a height: how deep inside it each point is. */
function cutOf(
  size: Size,
  y: number,
  t: number,
): ((x: number) => number) | null {
  const { width, base, tall, wide, seed } = SIZES[size];
  // The noise repeats after a whole turn, the same as the pictures.
  const rise = (speed: number, scale: number, side: number, own: number) =>
    noise(40 + h * scale - t * speed, 20 + side, speed, seed + own);
  const beat = 2 * Math.PI * t;
  const h = (base - y) / tall / (0.94 + 0.1 * Math.sin(beat));
  if (h < -0.1 || h > 1.3) return null;
  const high = Math.max(0, h);
  const bend =
    high * (rise(4, 2.2, 0, 0) - 0.5) * 1.5 +
    0.34 * high * Math.sin(beat * 2 - h * 5);
  // A round foot, a belly and a long tip.
  const body = 2 * Math.sqrt(h + 0.1) * Math.max(0, 1.12 - h * 0.92) ** 1.35;
  if (body <= 0.01) return null;
  const air = Math.max(0, h - 0.18) * 2.3;
  return (x) => {
    const side = (x - width / 2) / wide - bend;
    const deep = 1 - Math.abs(side) / body;
    if (deep + 0.25 * air <= 0) return 0;
    // The air bites the tip, and pieces of it come off.
    const bite =
      rise(4, 3.4, side * 1.5, 7) * 0.65 + rise(8, 7, side * 3, 9) * 0.35;
    return deep - air * (bite - 0.25);
  };
}

function createFlame(
  scene: Phaser.Scene,
  size: Size,
  tones: readonly Fire[],
): void {
  const { width, height, base, tall } = SIZES[size];
  const sheets = tones.map((tone) => {
    const key = `flame-${size}-${tone}`;
    const canvas = scene.textures.createCanvas(key, width * FRAMES, height);
    return { canvas, colours: COLOURS[tone] };
  });
  for (let frame = 0; frame < FRAMES; frame++) {
    const images = sheets.map(({ canvas }) =>
      canvas?.context.createImageData(width, height),
    );
    for (let y = 0; y < height; y++) {
      const cut = cutOf(size, y, frame / FRAMES);
      if (!cut) continue;
      const h = (base - y) / tall;
      // Clear next to the wick, and weaker where it goes out.
      const foot = 0.45 + 0.55 * step(h, -0.08, 0.14);
      for (let x = 0; x < width; x++) {
        const deep = cut(x);
        if (deep <= 0) continue;
        const heart = step(deep - 0.45 * h, 0.32, 0.66);
        const body = step(deep, 0.08, 0.34);
        const alpha = step(deep, 0, 0.16) * (0.62 + 0.38 * body) * foot;
        const at = (y * width + x) * 4;
        for (const [n, { colours }] of sheets.entries()) {
          const data = images[n]?.data;
          if (!data) continue;
          const [core, middle, border] = colours;
          for (let c = 0; c < 3; c++) {
            const outer = border[c] + (middle[c] - border[c]) * body;
            data[at + c] = outer + (core[c] - outer) * heart;
          }
          data[at + 3] = 255 * alpha;
        }
      }
    }
    for (const [n, { canvas }] of sheets.entries()) {
      const image = images[n];
      if (!canvas || !image) continue;
      canvas.context.putImageData(image, frame * width, 0);
      canvas.add(frame, 0, frame * width, 0, width, height);
    }
  }
  for (const { canvas } of sheets) canvas?.refresh();
}

/** Call it once, before anything burns. */
export function createFire(scene: Phaser.Scene): void {
  if (scene.textures.exists('flame-small-warm')) return;
  for (const size of ['small', 'large'] as const) {
    const tones = FLAMES.filter(([one]) => one === size).map(
      ([, tone]) => tone,
    );
    createFlame(scene, size, tones);
  }
}

/** Slow and quick waves and sudden gusts together never look like a loop. */
export function flicker(seed: number, time: number): number {
  const t = time + seed * 977;
  const cell = Math.floor(t / 90);
  const jump = some(cell) + (some(cell + 1) - some(cell)) * ((t / 90) % 1);
  const gust = Math.max(0, Math.sin(t / 1730) * Math.sin(t / 613) - 0.62);
  return (
    0.98 +
    0.13 * (jump - 0.5) +
    0.05 * Math.sin(t / 263 + seed) +
    0.03 * Math.sin(t / 71) -
    0.55 * gust
  );
}

export function addFlame(
  scene: Phaser.Scene,
  size: Size,
  tone: Fire,
  x: number,
  y: number,
): Phaser.GameObjects.Image {
  const { height, base } = SIZES[size];
  return scene.add
    .image(x, y, `flame-${size}-${tone}`, 0)
    .setOrigin(0.5, base / height);
}

/** Puts the picture of this moment. `strength` is that of its light. */
export function liveFlame(
  flame: Phaser.GameObjects.Image,
  seed: number,
  time: number,
  size: number,
  strength: number,
): void {
  // Each one goes at its own pace, which also changes.
  const pace = FRAMES_PER_SECOND * (0.85 + 0.35 * some(seed));
  const place = (time / 1000) * pace + 2.5 * Math.sin(time / 900 + seed * 5);
  const frame = Math.floor(place + some(seed + 5) * FRAMES) % FRAMES;
  const lick = 0.55 * strength + 0.45 * flicker(seed + 7, time);
  flame
    .setFrame((frame + FRAMES) % FRAMES, false, false)
    .setFlipX(some(seed + 9) < 0.5)
    .setScale(size * (1.2 - 0.2 * lick), size * lick ** 1.8)
    .setRotation(0.05 * Math.sin(time / 430 + seed * 3));
}
