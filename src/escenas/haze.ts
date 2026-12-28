// Textures that the browser draws once, so that they weigh nothing: light, mist,
// cobwebs and stains. They work the same with WebGL and with Canvas.
import type Phaser from 'phaser';
import { SKY } from './sky';

type Context = CanvasRenderingContext2D;

/** The three parts of a colour, from 0 to 255. */
export const partsOf = (colour: number) =>
  [colour >> 16, (colour >> 8) & 255, colour & 255] as const;

/** Colours of the light. Pale amber: the gold and the red belong to the mouse. */
export const LIGHT = {
  warm: '255, 196, 130',
  cold: '178, 208, 200',
  bone: '226, 236, 204',
  blue: '78, 132, 190',
  teal: '142, 214, 198',
  red: '214, 44, 54',
  sky: partsOf(SKY.horizon).join(', '),
} as const;
export type Tone = keyof typeof LIGHT;

/** Diameter of the textures of light. */
export const LIGHT_SIZE = 128;
export const FOG = { width: 512, height: 128 } as const;
/** The map of light has a quarter of the size of the screen. */
export const MAP = { width: 320, height: 180, scale: 4 } as const;
export const COBWEBS = Array.from({ length: 7 }, (_, i) => `cobweb-${i}`);
export const COBWEB_SIZE = { width: 250, height: 220 } as const;
export const COBWEB_SPAN = 'cobweb-span';
export const COBWEB_SPAN_WIDTH = 356;

/** Fixed value from 0 to 1 for a number, always the same. */
export const some = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Soft noise from 0 to 1 that repeats every `span` cells to the right. */
export function noise(
  x: number,
  y: number,
  span: number,
  seed: number,
): number {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - left), ease(y - top)];
  const at = (i: number, j: number) =>
    some((i % span) * 17.3 + j * 131.7 + seed * 57.1);
  const upper = at(left, top) * (1 - u) + at(left + 1, top) * u;
  const lower = at(left, top + 1) * (1 - u) + at(left + 1, top + 1) * u;
  return upper * (1 - v) + lower * v;
}

function clouds(x: number, y: number, span: number, seed: number): number {
  let sum = 0;
  for (let octave = 0; octave < 4; octave++) {
    const size = 2 ** octave;
    sum += noise(x * size, y * size, span * size, seed + octave) / size;
  }
  return sum / 1.875;
}

export function createHaze(scene: Phaser.Scene): void {
  if (scene.textures.exists('fog-a')) return;
  const make = (
    key: string,
    width: number,
    height: number,
    draw: (context: Context) => void,
  ) => {
    const canvas = scene.textures.createCanvas(key, width, height);
    if (!canvas) return;
    draw(canvas.context);
    canvas.refresh();
  };
  const paint = (
    key: string,
    width: number,
    height: number,
    pixel: (x: number, y: number) => readonly [number, number, number, number],
  ) =>
    make(key, width, height, (context) => {
      const image = context.createImageData(width, height);
      for (let i = 0; i < width * height; i++) {
        image.data.set(pixel(i % width, Math.floor(i / width)), i * 4);
      }
      context.putImageData(image, 0, 0);
    });

  for (const [tone, colour] of Object.entries(LIGHT)) {
    make(`light-${tone}`, LIGHT_SIZE, LIGHT_SIZE, (context) => {
      const half = LIGHT_SIZE / 2;
      const light = context.createRadialGradient(
        half,
        half,
        0,
        half,
        half,
        half,
      );
      for (let i = 0; i <= 10; i++) {
        const r = i / 10;
        // Strong near the flame and with a long, soft end.
        const power = (1 - r * r) ** 2 * (0.42 + 0.58 / (1 + 14 * r * r));
        light.addColorStop(r, `rgba(${colour}, ${power.toFixed(3)})`);
      }
      context.fillStyle = light;
      context.fillRect(0, 0, LIGHT_SIZE, LIGHT_SIZE);
    });
  }
  // What is left where no light arrives: dark roof, and a glow over the water.
  for (const [key, colour] of [
    ['dark-warm', [104, 100, 88]],
    ['dark-cold', [82, 96, 98]],
    // As grey as the others: strong blue is only for the ink.
    ['dark-sky', partsOf(SKY.zenith).map((part) => 62 + 0.42 * part)],
  ] as const) {
    paint(key, MAP.width, MAP.height, (x, y) => {
      const [u, v] = [x / MAP.width - 0.5, (y * MAP.scale) / 720];
      const water = Math.exp(-(((v - 0.8) / 0.17) ** 2));
      const level = (0.42 + 0.3 * v + 0.62 * water) * (1 - 1.1 * u * u);
      const [r, g, b] = colour;
      return [r * level, g * level, b * level, 255];
    });
  }
  for (const [key, seed] of [
    ['fog-a', 3],
    ['fog-b', 8],
  ] as const) {
    paint(key, FOG.width, FOG.height, (x, y) => {
      const v = y / FOG.height;
      const thick = clouds((x / FOG.width) * 5, v * 2.6, 5, seed);
      const wisps = Math.max(0, Math.min(1, (thick - 0.33) * 2.5));
      const inside = Math.sin(Math.PI * v) ** 1.3;
      return [208, 199, 180, 255 * wisps * inside];
    });
  }
  paint('stain', 128, 128, (x, y) => {
    const [u, v] = [x / 64 - 1, y / 64 - 1];
    const shape = clouds(x / 24, y / 24, 99, 21);
    const edge = 1 - Math.hypot(u, v);
    const wet = Math.max(0, Math.min(1, (edge + shape * 1.1 - 0.7) * 2.2));
    // Drier in the middle, with the dark ring that water leaves.
    const ring = 0.5 + 0.5 * Math.max(0, 1 - Math.abs(wet - 0.55) * 3);
    return [21, 20, 13, 210 * wet * ring];
  });
  // The shade that is left where two things touch.
  paint('contact', 64, 64, (x, y) => {
    const far = Math.hypot(x / 31.5 - 1, y / 31.5 - 1);
    return [8, 9, 7, 255 * Math.max(0, 1 - far) ** 1.4];
  });
  make('mould', 160, 160, mould);
  make('runs', 256, 96, runs);
  make('silt', 256, 26, silt);
  for (const [i, key] of COBWEBS.entries()) {
    make(key, COBWEB_SIZE.width, COBWEB_SIZE.height, (context) =>
      cobweb(context, i * 53 + 5),
    );
  }
  make(COBWEB_SPAN, 360, 130, hangingWeb);
  make('dust', 256, 30, dustHeap);
  make('mote', 16, 16, (context) => {
    const light = context.createRadialGradient(8, 8, 0, 8, 8, 8);
    light.addColorStop(0, 'rgba(255, 244, 214, 1)');
    light.addColorStop(0.35, 'rgba(255, 232, 190, .75)');
    light.addColorStop(1, 'rgba(255, 226, 180, 0)');
    context.fillStyle = light;
    context.fillRect(0, 0, 16, 16);
  });
  for (const [key, colour] of [
    ['spark-warm', '255, 214, 160'],
    ['spark-red', '255, 122, 78'],
  ] as const) {
    make(key, 16, 16, (context) => {
      const light = context.createRadialGradient(8, 8, 0, 8, 8, 8);
      light.addColorStop(0, `rgba(${colour}, 1)`);
      light.addColorStop(0.3, `rgba(${colour}, .8)`);
      light.addColorStop(1, `rgba(${colour}, 0)`);
      context.fillStyle = light;
      context.fillRect(0, 0, 16, 16);
    });
  }
  paint('smoke', 48, 96, (x, y) => {
    const bend = 7 * Math.sin(y / 13) + 10 * (noise(y / 20, 3, 99, 41) - 0.5);
    const away = Math.abs(x - 24 - bend) / (4 + 9 * (1 - y / 96));
    const thick = Math.max(0, 1 - away) * Math.sin((Math.PI * y) / 96);
    return [
      150,
      146,
      134,
      255 * thick * (0.4 + 0.6 * clouds(x / 9, y / 9, 99, 43)),
    ];
  });
  // Broken light on the water under a flame.
  for (const tone of ['warm', 'teal'] as const) {
    make(`glint-${tone}`, 128, 40, (context) => {
      for (let i = 0; i < 26; i++) {
        const y = 2 + 36 * some(i + 5);
        const long = (12 + 60 * some(i + 35)) * (1 - 0.4 * (y / 40));
        const x = 64 + (some(i + 65) - 0.5) * (100 - long);
        const shine = context.createLinearGradient(
          x - long / 2,
          0,
          x + long / 2,
          0,
        );
        shine.addColorStop(0, `rgba(${LIGHT[tone]}, 0)`);
        shine.addColorStop(0.5, `rgba(${LIGHT[tone]}, .75)`);
        shine.addColorStop(1, `rgba(${LIGHT[tone]}, 0)`);
        context.fillStyle = shine;
        context.fillRect(x - long / 2, y, long, 1 + 1.4 * some(i + 95));
      }
    });
  }
}

const SILK = 'rgba(214, 214, 196, ';

/**
 * Old web from the corner at the top left. No two sectors are the same: the
 * threads miss their mark, whole parts have fallen and the rest hangs loose.
 */
function cobweb(context: Context, seed: number): void {
  const { width, height } = COBWEB_SIZE;
  const dice = (n: number) => some(seed + n * 1.7);
  const rays = 5 + Math.floor(4 * dice(1));
  // It does not reach the two edges, and some leave a wide gap between threads.
  const from = 0.05 + 0.3 * dice(2);
  const to = Math.PI / 2 - 0.04 - 0.3 * dice(3);
  const gaps = Array.from({ length: rays - 1 }, (_, i) => 0.35 + dice(i + 10));
  const all = gaps.reduce((sum, gap) => sum + gap, 0);
  let next = from;
  const threads = Array.from({ length: rays }, (_, i) => {
    if (i > 0) next += ((to - from) * gaps[i - 1]) / all;
    const turn = next;
    const long = (0.42 + 0.56 * dice(i + 20)) * Math.min(width, height);
    const bend = 26 * (dice(i + 30) - 0.35);
    return (share: number): readonly [number, number] => {
      const r = long * share;
      const sag = bend * Math.sin(Math.PI * share) + 7 * share * share;
      return [r * Math.cos(turn) + 2, r * Math.sin(turn) + sag + 2];
    };
  });
  context.lineCap = 'round';
  const line = (
    [ax, ay]: readonly [number, number],
    [bx, by]: readonly [number, number],
    sag: number,
    wide: number,
    alpha: number,
  ) => {
    context.strokeStyle = `${SILK}${alpha.toFixed(2)})`;
    context.lineWidth = wide;
    context.beginPath();
    context.moveTo(ax, ay);
    context.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
    context.stroke();
  };
  for (const [i, thread] of threads.entries()) {
    // Thick by the corner and as thin as a hair at the end.
    for (let k = 0; k < 14; k++) {
      const share = k / 14;
      line(thread(share), thread(share + 1 / 14), 0, 2 - 1.3 * share, 0.85);
    }
    if (dice(i + 40) < 0.4) line(thread(0), thread(0.7), 9, 0.7, 0.4);
  }
  for (let i = 0; i < rays - 1; i++) {
    // How much is left of this part: from almost nothing to all of it.
    const rest = 0.25 + 0.75 * dice(i + 50);
    let share = 0.1 + 0.08 * dice(i + 60);
    for (let k = 0; share < 0.95; k++) {
      const n = 70 + i * 23 + k;
      share += 0.055 + 0.085 * dice(n);
      if (dice(n + 300) > rest) continue;
      const a = threads[i](Math.min(1, share));
      const b = threads[i + 1](
        Math.min(1, share * (0.86 + 0.28 * dice(n + 400))),
      );
      const wide = 0.7 + 0.9 * dice(n + 500);
      const alpha = 0.35 + 0.4 * dice(n + 600);
      if (dice(n + 700) < 0.2) {
        // Torn: it hangs from one side.
        const [x, y] = dice(n + 800) < 0.5 ? a : b;
        const drop = 8 + 24 * dice(n + 900);
        line([x, y], [x + 5 * dice(n + 950), y + drop], 0, wide, alpha);
        continue;
      }
      // Loose threads sag down instead of bending towards the corner.
      line(a, b, 2 + 11 * dice(n + 1000) * share, wide, alpha);
    }
  }
  // Dust caught in the thickest part, in lumps with no edge.
  for (let i = 0; i < 34; i++) {
    const thread = threads[Math.floor(rays * dice(i + 1100))];
    const [x, y] = thread(0.9 * dice(i + 1200) ** 1.5);
    const r = 1 + 2.6 * dice(i + 1300) ** 2;
    context.fillStyle = `${SILK}${(0.3 + 0.35 * dice(i + 1400)).toFixed(2)})`;
    context.beginPath();
    context.ellipse(x, y + r / 2, r * 0.8, r * 1.3, 0, 0, 7);
    context.fill();
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = threads[Math.floor(rays * dice(i + 1500))](
      0.4 + 0.5 * dice(i + 1600),
    );
    const drop = Math.min(height - y - 6, 14 + 44 * dice(i + 1700));
    line([x, y], [x + 7 * (dice(i + 1800) - 0.5), y + drop], 0, 1.1, 0.55);
  }
}

/** Colonies of damp: a dark soft patch, full of dots, that runs down. */
function mould(context: Context): void {
  const blur = (x: number, y: number, r: number, alpha: number) => {
    const patch = context.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, `rgba(15, 17, 11, ${alpha})`);
    patch.addColorStop(0.55, `rgba(15, 17, 11, ${alpha * 0.6})`);
    patch.addColorStop(1, 'rgba(15, 17, 11, 0)');
    context.fillStyle = patch;
    context.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const heart = Array.from({ length: 6 }, (_, i) => [
    80 + 72 * (some(i + 3) - 0.5),
    70 + 78 * (some(i + 13) - 0.5),
    20 + 20 * some(i + 23),
  ]);
  for (const [x, y, r] of heart) blur(x, y, r, 0.5);
  for (let i = 0; i < 420; i++) {
    const [x, y, r] = heart[i % heart.length];
    const angle = 6.283 * some(i + 41);
    const far = r * 1.25 * some(i + 501) ** 0.7;
    const size = 0.5 + 2 * some(i + 951) ** 4;
    // Dark in the middle and pale, like dust, where it still grows.
    const pale = far > r * 0.4 && some(i + 1401) < 0.6;
    context.fillStyle = pale
      ? `rgba(146, 152, 118, ${0.25 + 0.3 * some(i + 1851)})`
      : `rgba(12, 14, 9, ${0.5 + 0.4 * some(i + 1851)})`;
    context.beginPath();
    context.arc(
      x + far * Math.cos(angle),
      y + far * Math.sin(angle) + 3 * size,
      size,
      0,
      7,
    );
    context.fill();
  }
}

/** Dirty water that ran down a front and left its crust when it dried. */
function runs(context: Context): void {
  for (let i = 0; i < 26; i++) {
    const x = 8 + 240 * some(i + 5);
    const side = Math.sin((Math.PI * x) / 256);
    const long = 12 + 76 * some(i + 35) ** 1.6 * side;
    const wide = 2 + 7 * some(i + 65) * side;
    const pale = i % 3 === 0;
    const run = context.createLinearGradient(0, 0, 0, long);
    const colour = pale ? '148, 141, 110' : '9, 10, 6';
    run.addColorStop(0, `rgba(${colour}, ${pale ? 0.5 : 0.8})`);
    run.addColorStop(0.7, `rgba(${colour}, ${pale ? 0.34 : 0.6})`);
    run.addColorStop(1, `rgba(${colour}, 0)`);
    context.fillStyle = run;
    context.beginPath();
    context.moveTo(x - wide, 0);
    context.quadraticCurveTo(x - wide * 0.3, long * 0.4, x - 1, long);
    context.lineTo(x + 1, long);
    context.quadraticCurveTo(x + wide * 0.5, long * 0.3, x + wide, 0);
    context.fill();
  }
}

/** Mud, crumbs and wet dust that the water left on the floor. */
function silt(context: Context): void {
  context.fillStyle = 'rgba(38, 35, 25, .96)';
  context.beginPath();
  context.moveTo(0, 26);
  for (let x = 0; x <= 256; x += 3) {
    const side = Math.sin((Math.PI * x) / 256) ** 0.6;
    context.lineTo(x, 26 - 25 * side * clouds(x / 26, 4, 99, 12) ** 1.4);
  }
  context.lineTo(256, 26);
  context.fill();
  for (let i = 0; i < 60; i++) {
    const x = 10 + 236 * some(i + 7);
    const y = 25 - 9 * some(i + 77) * Math.sin((Math.PI * x) / 256);
    const tone = 46 + 60 * some(i + 147);
    context.fillStyle = `rgb(${tone}, ${tone * 0.95}, ${tone * 0.72})`;
    context.beginPath();
    context.ellipse(x, y, 1 + 3 * some(i + 217), 0.8 + 1.3 * some(i), 0, 0, 7);
    context.fill();
  }
}

/** Thin pale contour of a drawing of an atlas, to tell it from the shelves. */
export function createContour(
  scene: Phaser.Scene,
  atlas: string,
  name: string,
): string {
  const key = `${name}-contour`;
  if (scene.textures.exists(key)) return key;
  const frame = scene.textures.getFrame(atlas, name);
  if (!frame) return key;
  const { cutX, cutY, cutWidth: width, cutHeight: height } = frame;
  const canvas = scene.textures.createCanvas(key, width, height);
  if (!canvas) return key;
  const { context } = canvas;
  const image = frame.source.image as CanvasImageSource;
  const put = (dx: number, dy: number) =>
    context.drawImage(
      image,
      ...([cutX, cutY, width, height, dx, dy, width, height] as const),
    );
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    put(2 * Math.cos(angle), 2 * Math.sin(angle));
  }
  context.globalCompositeOperation = 'source-in';
  // Weaker by the floor, where the mist already shows the shape.
  const shine = context.createLinearGradient(0, 0, 0, height);
  shine.addColorStop(0, 'rgba(186, 198, 182, .62)');
  shine.addColorStop(0.65, 'rgba(186, 198, 182, .62)');
  shine.addColorStop(1, 'rgba(186, 198, 182, .2)');
  context.fillStyle = shine;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'destination-out';
  put(0, 0);
  canvas.refresh();
  return key;
}

/** Threads that sag between two high places, torn in most of their length. */
function hangingWeb(context: Context): void {
  context.lineCap = 'round';
  const depths = [0.12, 0.3, 0.37, 0.62, 0.86];
  const y = (i: number, t: number) =>
    4 + 116 * depths[i] * 4 * t * (1 - t) * (1 + 0.35 * (some(i) - 0.5) * t);
  const x = (t: number) => 2 + COBWEB_SPAN_WIDTH * t;
  for (const [i] of depths.entries()) {
    context.strokeStyle = `${SILK}${0.8 - 0.1 * i})`;
    context.lineWidth = 2.2 - 0.28 * i;
    context.beginPath();
    for (let k = 0; k <= 30; k++) context.lineTo(x(k / 30), y(i, k / 30));
    context.stroke();
  }
  // Knots near the ends, and rags in between.
  for (let k = 0; k < 17; k++) {
    const side = some(k + 2) ** 1.7 * 0.46;
    const t = k % 2 ? 0.03 + side : 0.97 - side;
    const first = Math.floor(3 * some(k + 4));
    context.strokeStyle = `${SILK}.45)`;
    context.lineWidth = 0.9 + 0.7 * some(k + 14);
    context.beginPath();
    context.moveTo(x(t), y(first, t));
    const end = t + 0.05 * (some(k + 30) - 0.5);
    context.lineTo(x(end), y(Math.min(4, first + 1 + (k % 2)), end));
    context.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const t = 0.14 + 0.13 * k + 0.05 * some(k + 51);
    const top = y(3 + (k % 2), t);
    const long = Math.min(124 - top, 8 + 26 * some(k + 61));
    if (long < 4) continue;
    context.fillStyle = `${SILK}.4)`;
    context.beginPath();
    context.moveTo(x(t) - 4, top - 1);
    context.quadraticCurveTo(x(t), top + long * 0.5, x(t) + 2, top + long);
    context.quadraticCurveTo(x(t) + 3, top + long * 0.4, x(t) + 7, top - 1);
    context.fill();
  }
}

/** Years of dust over a cornice. */
function dustHeap(context: Context): void {
  for (const [colour, low, seed] of [
    ['rgba(108, 106, 88, .9)', 13, 1],
    ['rgba(158, 154, 130, .85)', 7, 2],
  ] as const) {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, 24);
    for (let x = 0; x <= 256; x += 4) {
      const side = Math.sin((Math.PI * x) / 256) ** 0.4;
      context.lineTo(x, 24 - low * side * clouds(x / 22, seed, 99, seed) * 1.6);
    }
    context.lineTo(256, 24);
    for (let x = 256; x >= 0; x -= 6) {
      const hang = noise(x / 7, 3, 99, seed) ** 3;
      context.lineTo(x, 24 + 6 * hang);
    }
    context.fill();
  }
}
