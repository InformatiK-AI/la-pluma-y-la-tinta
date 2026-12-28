// Puts real stone, from the photos of arte/piedra, on what is drawn as stone.
// The photo only gives the grain and the cracks: its own light is taken out, and
// the colour of the drawing stays. The light is that of the game.
import sharp from 'sharp';
import { Pen } from './estanteria.mjs';

const FOLDER = 'arte/piedra';
/** Middle grey does not change what is under it: see `hard-light`. */
const GREY = 128;
/** `gain` is the strength of the detail; `size`, of a pixel in the drawing. */
const PHOTOS = {
  fracturada: { gain: 1.45, size: 0.36, broad: 0.35 },
  rugosa: { gain: 0.9, size: 0.42, broad: 0.25 },
  granulada: { gain: 1.1, size: 0.42, broad: 0.35 },
};
/** Little colour of the photo: gold, red and blue mean something. */
const COLOUR = 0.4;
const MARK = 'data-stone="1"';
/** What is stone in the drawings of each piece. */
const PIECES = /^(suelo|lip|pedestal|post|column|arcade|reader)/;
const TONES = new Set([
  ...['#8b8972', '#4a4b3f', '#69644f', '#514d3e', '#28261f', '#8d8163'],
  ...['#69685a', '#5a594d', '#565244', '#35332a'],
]);

/** For the shapes whose colour is different each time. */
export const ofStone = (shape) => shape.replace(/^<\w+/, `$& ${MARK}`);

const light = (data, i) =>
  0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];

/** The photo as changes around middle grey, mirrored so that it has no seam. */
async function tile(name, { gain, broad }) {
  const photo = sharp(`${FOLDER}/${name}.jpg`).removeAlpha();
  const { data, info } = await photo
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const raw = { raw: { width, height, channels: 3 } };
  const soft = await sharp(data, raw).blur(60).raw().toBuffer();
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i++) {
    mean[i % 3] += (data[i] * 3) / data.length;
  }
  const middle = light(mean, 0);
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) {
    const here = light(data, i);
    const around = Math.log(light(soft, i) + 6);
    const detail =
      Math.log(here + 6) - around + broad * (around - Math.log(middle + 6));
    for (let c = 0; c < 3; c++) {
      const hue = (data[i + c] * middle) / ((here + 1) * mean[c]) - 1;
      const v = GREY * Math.exp(gain * detail) * (1 + COLOUR * hue);
      out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
  }
  const one = await sharp(out, raw).png().toBuffer();
  const across = await sharp(one).flop().toBuffer();
  const top = [
    { input: one, left: 0, top: 0 },
    { input: across, left: width, top: 0 },
  ];
  const bottom = await Promise.all(
    top.map(async ({ input, left }) => ({
      ...{ input: await sharp(input).flip().toBuffer(), left, top: height },
    })),
  );
  const image = await sharp({
    create: {
      ...{ width: width * 2, height: height * 2, channels: 3 },
      background: '#808080',
    },
  })
    .composite([...top, ...bottom])
    .png()
    .toBuffer();
  const [w, h] = [width * 2, height * 2];
  return {
    ...{ width, height },
    pattern: `<pattern id="${name}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"><image width="${w}" height="${h}" href="data:image/png;base64,${image.toString('base64')}"/></pattern>`,
  };
}

const TILES = {};
for (const [name, photo] of Object.entries(PHOTOS)) {
  TILES[name] = { ...photo, ...(await tile(name, photo)) };
}

const attribute = (tag, name) =>
  tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];

/** Place and size of a shape, or null for a path with relative steps. */
function boxOf(tag) {
  const d = attribute(tag, 'd');
  if (d === undefined) {
    return ['x', 'y', 'width', 'height'].map((name) =>
      Number(attribute(tag, name) ?? 0),
    );
  }
  if (/[a-zHV]/.test(d)) return null;
  const numbers = d.match(/-?[\d.]+/g).map(Number);
  const xs = numbers.filter((_, i) => i % 2 === 0);
  const ys = numbers.filter((_, i) => i % 2 === 1);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

/** The same drawing, with a piece of a photo over each of its stones. */
export function carve(name, body) {
  if (!PIECES.test(name)) return body;
  const pen = new Pen(
    [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7),
  );
  const used = new Set();
  const places = [];
  const drawn = body.replace(/<(?:path|rect|circle)\b[^>]*\/>/g, (tag) => {
    const fill = attribute(tag, 'fill');
    const lined = !fill || fill === 'none';
    const tone = lined ? attribute(tag, 'stroke') : fill;
    if (!tag.includes(MARK) && !TONES.has(tone)) return tag;
    const [x, y, w, h] = boxOf(tag) ?? [0, 0, 40, 40];
    // What is small keeps its shape better with an even grain.
    const small = h < 14 || (w < 36 && h < 36);
    const photo = small
      ? 'granulada'
      : pen.pick(['fracturada', 'fracturada', 'rugosa', 'granulada']);
    used.add(photo);
    const { width, height, size } = TILES[photo];
    // Each stone is another place of the photo, away from the mirror.
    const from = (whole, part) =>
      (pen.chance(0.5) ? 0 : whole) +
      pen.between(0, Math.max(0, whole - part / size));
    const id = `stone${places.length}`;
    places.push(
      `<pattern id="${id}" href="#${photo}" patternTransform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size}) translate(${(-from(width, w)).toFixed(1)} ${(-from(height, h)).toFixed(1)})"/>`,
    );
    const shape = tag
      .replace(MARK, '')
      .replace(/ (?:fill|stroke|stroke-linejoin|opacity)="[^"]*"/g, '')
      .replace(lined ? /$^/ : / stroke-width="[^"]*"/, '');
    const paint = lined
      ? `fill="none" stroke="url(#${id})"`
      : `fill="url(#${id})"`;
    return `${tag}${shape.replace('/>', ` ${paint} style="mix-blend-mode:hard-light"/>`)}`;
  });
  const patterns = [...used].map((photo) => TILES[photo].pattern);
  return `<defs>${[...patterns, ...places].join('')}</defs>${drawn}`;
}
