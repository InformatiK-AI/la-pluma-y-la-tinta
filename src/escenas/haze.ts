// Textures that the browser draws once, so that they weigh nothing: light, mist,
// cobwebs and stains. They work the same with WebGL and with Canvas.
import type Phaser from 'phaser';

type Context = CanvasRenderingContext2D;

/** Colours of the light. Pale amber: the gold and the red belong to the mouse. */
export const LIGHT = {
  warm: '255, 196, 130',
  cold: '178, 208, 200',
  bone: '226, 236, 204',
  blue: '78, 132, 190',
} as const;
export type Tone = keyof typeof LIGHT;

/** Diameter of the textures of light. */
export const LIGHT_SIZE = 128;
export const FOG = { width: 512, height: 128 } as const;
/** The map of light has a quarter of the size of the screen. */
export const MAP = { width: 320, height: 180, scale: 4 } as const;
export const COBWEBS = ['cobweb-a', 'cobweb-b', 'cobweb-c'] as const;
export const COBWEB_SPAN = 'cobweb-span';
export const COBWEB_SPAN_WIDTH = 356;

/** Fixed value from 0 to 1 for a number, always the same. */
export const some = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Soft noise from 0 to 1 that repeats every `span` cells to the right. */
function noise(x: number, y: number, span: number, seed: number): number {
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
    const wet = Math.max(0, Math.min(1, (edge + shape * 1.1 - 0.75) * 5));
    // Drier in the middle, with the dark ring that water leaves.
    const ring = 0.5 + 0.5 * Math.max(0, 1 - Math.abs(wet - 0.55) * 3);
    return [21, 20, 13, 210 * wet * ring];
  });
  paint('mould', 128, 128, (x, y) => {
    const edge = 1 - Math.hypot(x / 64 - 1, y / 64 - 1);
    const patches = clouds(x / 15, y / 15, 99, 33);
    const grains = noise(x / 2.2, y / 2.2, 99, 5);
    const live = edge * 0.9 + patches - 0.86 + (grains - 0.5) * 0.35;
    const tone = 0.75 + 0.5 * grains;
    const alpha = Math.max(0, Math.min(1, live * 6)) * 215;
    return [84 * tone, 90 * tone, 62 * tone, alpha * 0.8];
  });
  for (const [i, key] of COBWEBS.entries()) {
    make(key, 240, 210, (context) => cobweb(context, 240, 210, i * 40 + 5));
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
  make('candle-flame', 32, 60, candleFlame);
}

const SILK = 'rgba(214, 214, 196, ';

/** Threads from the corner at the top left, with old dust on them. */
function cobweb(context: Context, w: number, h: number, seed: number): void {
  const rays = 7;
  const ends = Array.from({ length: rays }, (_, i) => {
    const angle = ((i + 0.35 * some(seed + i)) / (rays - 0.75)) * (Math.PI / 2);
    const reach = 0.72 + 0.28 * some(seed + i + 20);
    return [
      Math.min(w - 4, Math.cos(angle) * w * reach + 2),
      Math.min(h - 4, Math.sin(angle) * h * reach + 2),
    ] as const;
  });
  const at = (i: number, share: number) =>
    [ends[i][0] * share, ends[i][1] * share] as const;
  // A dirty veil between the threads.
  for (let i = 0; i < rays - 1; i++) {
    const [ax, ay] = at(i, 0.86);
    const [bx, by] = at(i + 1, 0.86);
    context.fillStyle = `${SILK}${0.05 + 0.13 * some(seed + i + 60)})`;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(ax, ay);
    context.quadraticCurveTo((ax + bx) * 0.42, (ay + by) * 0.42, bx, by);
    context.fill();
  }
  context.lineCap = 'round';
  for (const [x, y] of ends) {
    context.strokeStyle = `${SILK}.85)`;
    context.lineWidth = 1.9;
    context.beginPath();
    context.moveTo(0, 0);
    context.quadraticCurveTo(x * 0.5, y * 0.5 + 5, x, y);
    context.stroke();
  }
  for (let ring = 1; ring < 8; ring++) {
    for (let i = 0; i < rays - 1; i++) {
      // Some of the threads are broken.
      if (some(seed + ring * 9 + i) < 0.16) continue;
      const share = (ring / 8) ** 0.85 + 0.03 * some(seed + ring + i * 5);
      const [ax, ay] = at(i, share);
      const [bx, by] = at(i + 1, share);
      context.strokeStyle = `${SILK}${0.5 + 0.35 * some(seed + ring * 3 + i)})`;
      context.lineWidth = 1.1 + 0.9 * some(seed + i + ring * 7);
      context.beginPath();
      context.moveTo(ax, ay);
      context.quadraticCurveTo((ax + bx) * 0.44, (ay + by) * 0.44, bx, by);
      context.stroke();
    }
  }
  // Loose ends that hang with lumps of dust.
  for (let i = 0; i < 5; i++) {
    const [x, y] = at(1 + (i % (rays - 1)), 0.45 + 0.4 * some(seed + i * 11));
    const long = Math.min(h - y - 4, 16 + 34 * some(seed + i * 13));
    context.strokeStyle = `${SILK}.6)`;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + 4, y + long / 2, x + 1, y + long);
    context.stroke();
    context.fillStyle = `${SILK}.75)`;
    context.beginPath();
    context.ellipse(x + 1, y + long, 2.2, 3.4, 0, 0, 7);
    context.fill();
  }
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

function candleFlame(context: Context): void {
  const drop = (inset: number, top: number) => {
    context.beginPath();
    context.moveTo(16, top);
    context.bezierCurveTo(19, top + 14, 30 - inset, 32, 26 - inset, 46 - inset);
    context.bezierCurveTo(
      23 - inset,
      57 - inset,
      9 + inset,
      57 - inset,
      6 + inset,
      46 - inset,
    );
    context.bezierCurveTo(2 + inset, 32, 13, top + 14, 16, top);
  };
  const body = context.createLinearGradient(0, 2, 0, 56);
  body.addColorStop(0, 'rgba(244, 190, 128, .55)');
  body.addColorStop(0.45, 'rgba(250, 212, 158, 1)');
  body.addColorStop(1, 'rgba(236, 178, 118, .9)');
  context.fillStyle = body;
  drop(0, 2);
  context.fill();
  context.fillStyle = '#fff6dc';
  drop(4, 18);
  context.fill();
}
