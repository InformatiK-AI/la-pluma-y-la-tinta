// Draws the monster and packs its frames, without their empty margins, into one
// or more Phaser atlas pages. The frames are drawn in parallel, one animation
// per worker, and put together in a fixed order.
import { availableParallelism } from 'node:os';
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from 'node:worker_threads';
import sharp from 'sharp';
import { buildMonster, frameCount } from './monstruo.mjs';
import { packSheet } from './sin-perdida.mjs';

// Every browser accepts textures up to 4096 pixels.
const WIDTH = 4096;
const HEIGHT = 4096;
const GAP = 2;
// Squared distance under which two neighbouring colors become one.
const SAME = 9000;

if (!isMainThread && workerData?.monster) {
  const frames = buildMonster(workerData.monster);
  parentPort.on('message', async (animation) => {
    const drawn = [];
    for await (const { exit, hold, pixels, points } of frames(animation)) {
      drawn.push({
        exit,
        hold,
        points,
        ...trim(pixels, workerData.monster.rig.size),
      });
    }
    parentPort.postMessage({ animation, drawn });
  });
}

/** Cuts the empty margins and tells which edges the drawing touches. */
function trim(pixels, size) {
  let [left, top, right, bottom] = [size, size, -1, -1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (pixels[(y * size + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  const [w, h] = [right - left + 1, bottom - top + 1];
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((top + y) * size + left) * 4;
    pixels.copy(data, y * w * 4, from, from + w * 4);
  }
  const cut = Object.entries({
    left: left === 0,
    top: top === 0,
    right: right === size - 1,
    bottom: bottom === size - 1,
  })
    .filter(([, touches]) => touches)
    .map(([edge]) => edge);
  return { data, w, h, left, top, cut };
}

const rgb = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const half = (a, b, t = 0.5) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * The fixed colors of the monster: those of the ink, those of the pieces, and
 * the steps between them. The same list serves every page, so that no color
 * changes from one frame to the next, and it keeps the files small.
 */
function palette({ rig, pieces }) {
  const { colors, steps } = rig.look;
  const list = Object.values(colors).map(rgb);
  const ink = rgb(colors.ink);
  const used = new Set(
    Object.values(pieces).flatMap((svg) => svg.match(/#[0-9a-f]{6}/g)),
  );
  for (const hex of [...used].sort()) list.push(rgb(hex), half(rgb(hex), ink));
  for (const [from, to, count] of steps) {
    const [a, b] = [from, to].map((name) => rgb(colors[name] ?? name));
    for (let i = 1; i <= count; i++) list.push(half(a, b, i / (count + 1)));
  }
  return list;
}

// Steps of the soft outer edge.
const LEVELS = 2;

/** Snaps every pixel to the palette. The outer edge is always ink. */
function snap(pixels, colors) {
  const known = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = Math.round((pixels[i + 3] / 255) * LEVELS) * (255 / LEVELS);
    if (alpha === 0) {
      pixels.fill(0, i, i + 4);
      continue;
    }
    pixels[i + 3] = Math.round(alpha);
    const key = pixels.readUIntBE(i, 3);
    let color = alpha < 255 ? colors[0] : known.get(key);
    if (!color) {
      let best = Number.POSITIVE_INFINITY;
      for (const option of colors) {
        const [r, g, b] = option.map((v, c) => v - pixels[i + c]);
        const distance = 3 * r * r + 5 * g * g + 2 * b * b;
        if (distance < best) [best, color] = [distance, option];
      }
      known.set(key, color);
    }
    for (let c = 0; c < 3; c++) pixels[i + c] = color[c];
  }
}

/**
 * Drops the soft pixels between two tones that the eye can hardly tell apart:
 * where a color is one pixel thin and close to a neighbour, it becomes it. Flat
 * areas do not change. Makes the files smaller.
 */
function settle(pixels, width, limit) {
  const source = Buffer.from(pixels);
  const same = (a, b) =>
    source[a + 3] === 255 && source.readUInt32BE(a) === source.readUInt32BE(b);
  const row = width * 4;
  for (let i = row; i < pixels.length - row; i += 4) {
    if (source[i + 3] < 255) continue;
    let best = limit;
    let color = -1;
    for (const step of [4, row]) {
      if (same(i - step, i) || same(i + step, i)) continue;
      for (const k of [i - step, i + step]) {
        if (source[k + 3] < 255) continue;
        const [r, g, b] = [0, 1, 2].map((c) => source[k + c] - source[i + c]);
        const distance = 3 * r * r + 5 * g * g + 2 * b * b;
        if (distance < best) [best, color] = [distance, k];
      }
    }
    if (color >= 0) source.copy(pixels, i, color, color + 4);
  }
}

async function drawAll(character, animations) {
  const pending = [...animations];
  const result = {};
  const count = Math.min(availableParallelism(), animations.length);
  await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: { monster: character },
          });
          const next = () => {
            if (pending.length > 0) return worker.postMessage(pending.shift());
            return worker.terminate().then(resolve);
          };
          worker.on('error', reject);
          worker.on('message', ({ animation, drawn }) => {
            result[animation] = drawn.map((frame) => ({
              ...frame,
              data: Buffer.from(frame.data),
            }));
            next();
          });
          next();
        }),
    ),
  );
  return result;
}

/**
 * Tries several orders and keeps the first that needs the fewest pages: the
 * tallest first, and frames of about the same height by name, which is also how
 * they look most alike and compress best.
 */
function pack(frames) {
  return [4, 3, 1, 2, 5, 9, 11, 13, 16, 18, 26, 27, 33]
    .map((near) => {
      const tall = ({ h }) => Math.round(h / near);
      return packInOrder(
        [...frames].sort(
          (a, b) => tall(b) - tall(a) || (a.key < b.key ? -1 : 1),
        ),
      );
    })
    .sort((a, b) => a.length - b.length)[0];
}

/** Skyline packing: each frame goes where it ends highest. */
function packInOrder(order) {
  const pages = [];
  for (const frame of order) {
    const [w, h] = [frame.w + GAP, frame.h + GAP];
    let best;
    for (const [p, page] of pages.entries()) {
      for (let i = 0; i < page.line.length; i++) {
        const { x } = page.line[i];
        if (x + w > WIDTH) break;
        let y = 0;
        for (let k = i; k < page.line.length && page.line[k].x < x + w; k++) {
          y = Math.max(y, page.line[k].y);
        }
        if (y + h <= HEIGHT && (!best || y < best.y)) best = { p, x, y };
      }
      if (best) break;
    }
    if (!best) {
      pages.push({ line: [{ x: 0, y: 0 }], frames: [] });
      best = { p: pages.length - 1, x: 0, y: 0 };
    }
    const { line, frames: placed } = pages[best.p];
    const end = best.x + w;
    const after = line.filter(({ x }) => x <= end).at(-1).y;
    const rest = line.filter(({ x }) => x < best.x || x > end);
    const next = [...rest, { x: best.x, y: best.y + h }];
    if (end < WIDTH) next.push({ x: end, y: after });
    pages[best.p].line = next.sort((a, b) => a.x - b.x);
    placed.push({ ...frame, page: best.p, x: best.x, y: best.y });
  }
  return pages.map(({ frames: placed }) => placed);
}

/** Like the sheet of the mouse, as a Phaser multi atlas: one PNG per page. */
export async function buildMonsterSheet(name, character, { size, animations }) {
  const { rig, poses } = character;
  if (rig.size !== size) throw new Error(`${name}: frames must be ${size}`);
  const [ox, oy] = rig.origin;
  const colors = palette(character);
  const drawn = await drawAll(character, animations);
  const frames = [];
  const problems = [];
  const info = {};
  for (const animation of animations) {
    const { fps, duration, loop, exit, launch } = poses[animation];
    const count = frameCount(poses[animation]);
    if (fps && !Number.isInteger((duration * fps) / 1000)) {
      throw new Error(
        `${animation}: ${duration} ms is not a whole frame count`,
      );
    }
    const list = drawn[animation];
    list.forEach((frame, i) => {
      snap(frame.data, colors);
      settle(frame.data, frame.w, SAME);
      const key = `${animation}_${String(i).padStart(2, '0')}`;
      for (const edge of frame.cut)
        problems.push(`${key}: cut by the ${edge} edge`);
      frames.push({ ...frame, key, animation });
    });
    const own = list.filter((frame) => !frame.exit).length;
    info[animation] = {
      frames: own,
      frameRate: Math.round((count * 1e6) / duration) / 1000,
      repeat: loop ? -1 : 0,
    };
    if (exit) {
      // Frames after the loop: the way back to the first frame of `exit.to`.
      info[animation].exit = {
        start: own,
        frames: list.length - own,
        frameRate: exit.fps,
      };
    }
    if (launch !== undefined) {
      const { mouth } = list[Math.round((launch * count) / duration)].points;
      info[animation].launch = {
        ms: launch,
        x: Math.round(mouth[0]),
        y: Math.round(mouth[1]),
      };
    }
  }

  // A held drawing takes no more room: its frames share the same place.
  const owner = {};
  for (const [i, { key, hold }] of frames.entries()) {
    owner[key] = hold ? owner[frames[i - 1].key] : key;
  }
  const pages = pack(frames.filter(({ hold }) => !hold));
  const placed = pages.flat();
  const at = Object.fromEntries(placed.map((frame) => [frame.key, frame]));
  const images = [];
  const textures = [];
  for (const [p, page] of pages.entries()) {
    const width = Math.max(...page.map(({ x, w }) => x + w));
    const height = Math.max(...page.map(({ y, h }) => y + h));
    const sheet = Buffer.alloc(width * height * 4);
    for (const { data, x, y, w, h } of page) {
      for (let row = 0; row < h; row++) {
        const from = row * w * 4;
        data.copy(sheet, ((y + row) * width + x) * 4, from, from + w * 4);
      }
    }
    const file = p === 0 ? `${name}.webp` : `${name}-${p + 1}.webp`;
    const png = await sharp(sheet, { raw: { width, height, channels: 4 } })
      .png({
        compressionLevel: 9,
        palette: true,
        colors: 256,
        dither: 0,
        effort: 10,
      })
      .toBuffer();
    images.push({ file, sheet: await packSheet(png) });
    textures.push({
      image: file,
      format: 'RGBA8888',
      size: { w: width, h: height },
      scale: 1,
      // Phaser copies `meta` of each page to texture.customData.
      meta: { animations: info },
      frames: frames
        .filter(({ key }) => at[owner[key]].page === p)
        .map(({ key }) => {
          const { x, y, w, h, left, top } = at[owner[key]];
          return {
            filename: key,
            frame: { x, y, w, h },
            rotated: false,
            trimmed: true,
            spriteSourceSize: { x: left, y: top, w, h },
            sourceSize: { w: size, h: size },
            pivot: { x: ox / size, y: oy / size },
          };
        }),
    });
  }
  return {
    pages: images,
    json: `${JSON.stringify({ textures })}\n`,
    images: frames,
    size,
    ox,
    oy,
    info,
    problems,
  };
}

/** One strip per animation with every frame, and its black shape below. */
export async function writeMonsterStrips(
  name,
  { images, size, oy, info },
  folder,
) {
  const scale = 0.5;
  const side = size * scale;
  for (const animation of Object.keys(info)) {
    const own = images.filter((image) => image.animation === animation);
    const columns = Math.min(8, own.length);
    const width = columns * side;
    const rows = Math.ceil(own.length / columns);
    const row = side * 1.5;
    const height = rows * row;
    const layers = [];
    let marks = '';
    for (const [i, { data, w, h, left, top }] of own.entries()) {
      const x = (i % columns) * side;
      const y = Math.floor(i / columns) * row;
      const full = await sharp(data, {
        raw: { width: w, height: h, channels: 4 },
      })
        .extend({
          top,
          left,
          bottom: size - top - h,
          right: size - left - w,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
      const color = await sharp(full).resize(side).png().toBuffer();
      const black = await sharp(full)
        .linear([0, 0, 0, 1], [0, 0, 0, 0])
        .resize(side / 2)
        .png()
        .toBuffer();
      layers.push({ input: color, left: x, top: y });
      layers.push({ input: black, left: x + side / 4, top: y + side });
      marks += `<path d="M${x} ${y + oy * scale}h${side}M${x} ${y}v${row}" stroke="#a89568"/><text x="${x + 6}" y="${y + 18}" font-size="14" fill="#6b5638">${i}</text>`;
    }
    const under = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${marks}</svg>`,
    );
    await sharp({
      create: { width, height, channels: 4, background: '#e8dcc0' },
    })
      .composite([{ input: under, left: 0, top: 0 }, ...layers])
      .png({ palette: true })
      .toFile(`${folder}/tira-${name}-${animation}.png`);
  }
}
