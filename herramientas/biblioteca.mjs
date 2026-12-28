// Draws the sunken library and packs it. Same input, same pixels.
// Usage: npm run biblioteca                writes public/arte/biblioteca*
//        npm run biblioteca -- --revisar   tells whether they are up to date
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { FLOOR, FOG, floor, PIECES, panorama } from './escenario.mjs';
import { INK, Pen } from './estanteria.mjs';
import { carve } from './piedra.mjs';
import { SHADING } from './talla.mjs';

const OUT = 'public/arte';
const WIDTH = 2048;
const GAP = 3;
const rgb = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const fog = rgb(FOG);
const ink = rgb(INK);

/** `scale` is the saved size; the drawing is made larger and then reduced. */
async function raster(body, w, h, scale, blur) {
  const [width, height] = [Math.ceil(w * scale), Math.ceil(h * scale)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width / scale} ${height / scale}">${SHADING}${body}</svg>`;
  let image = sharp(Buffer.from(svg), {
    limitInputPixels: false,
    // The photos of the stone make it a long text.
    unlimited: true,
  });
  if (blur)
    image = sharp(
      await image
        .blur(blur * scale * 2)
        .png()
        .toBuffer(),
    );
  return {
    ...{ width, height },
    data: await sharp(await image.png().toBuffer())
      .resize(width, height)
      .ensureAlpha()
      .raw()
      .toBuffer(),
  };
}

/** Mist, thicker near the water, and the darkness that falls from the roof. */
function weather({ data, width, height }, grade, seed) {
  const pen = new Pen(seed);
  for (let y = 0; y < height; y++) {
    const s = y / height;
    const mist =
      grade + (1 - grade) * 0.62 * Math.max(0, (s - 0.45) / 0.55) ** 1.6;
    const dark = 0.18 * Math.max(0, 1 - s / 0.62) ** 1.3 * (1 - grade * 0.5);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const grain = pen.between(-1.2, 1.2);
      for (let c = 0; c < 3; c++) {
        let v = data[i + c] + (fog[c] - data[i + c]) * mist;
        v += (ink[c] - v) * dark;
        data[i + c] = Math.max(0, Math.min(255, Math.round(v + grain)));
      }
    }
  }
}

/** Rows of pieces, the tallest first. */
async function pack() {
  const drawn = [];
  for (const [i, [name, piece]] of Object.entries(PIECES).entries()) {
    const { w, h, scale, body, blur, grade } = piece;
    const image = await raster(carve(name, body), w, h, scale, blur);
    if (grade) weather(image, grade, i + 1);
    drawn.push({ name, piece, ...image });
  }
  drawn.sort((a, b) => b.height - a.height || (a.name < b.name ? -1 : 1));
  const rows = [];
  let bottom = GAP;
  for (const item of drawn) {
    let row = rows.find(
      ({ x, tall }) => x + item.width + GAP <= WIDTH && item.height <= tall,
    );
    if (!row) {
      row = { x: GAP, y: bottom, tall: item.height };
      rows.push(row);
      bottom += item.height + GAP;
    }
    Object.assign(item, { x: row.x, y: row.y });
    row.x += item.width + GAP;
  }
  const frames = {};
  const scales = {};
  const flames = {};
  const boards = {};
  for (const { name, piece, x, y, width, height } of drawn) {
    const size = { w: width, h: height };
    frames[name] = {
      frame: { x, y, ...size },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, ...size },
      sourceSize: size,
      pivot: {
        x: (piece.pivot[0] * piece.scale) / width,
        y: (piece.pivot[1] * piece.scale) / height,
      },
    };
    scales[name] = piece.scale;
    if (piece.boards && name.startsWith('near')) boards[name] = piece.boards;
    if (piece.flames) {
      const [px, py] = piece.pivot;
      flames[name] = piece.flames.map(([fx, fy]) => [fx - px, fy - py]);
    }
  }
  const image = await sharp({
    create: {
      ...{ width: WIDTH, height: bottom, channels: 4 },
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(
      drawn.map(({ data, width, height, x, y }) => ({
        ...{ input: data, left: x, top: y },
        raw: { width, height, channels: 4 },
      })),
    )
    .webp({ quality: 75, alphaQuality: 88, effort: 6, smartSubsample: true })
    .toBuffer();
  const meta = {
    ...{ image: 'biblioteca.webp', format: 'RGBA8888', scale: '1' },
    ...{ size: { w: WIDTH, h: bottom }, scales, flames, boards },
  };
  return { image, json: JSON.stringify({ frames, meta }) };
}

async function flat(body, w, h, scale, quality) {
  const { data, width, height } = await raster(body, w, h, scale);
  const pen = new Pen(9);
  for (let i = 0; i < data.length; i += 4) {
    const grain = pen.between(-2.2, 2.2);
    for (let c = 0; c < 3; c++) {
      data[i + c] = Math.max(0, Math.min(255, data[i + c] + grain));
    }
  }
  return await sharp(data, { raw: { width, height, channels: 4 } })
    .removeAlpha()
    .webp({ quality, effort: 6, smartSubsample: true })
    .toBuffer();
}

const { image, json } = await pack();
const files = {
  'biblioteca.webp': image,
  'biblioteca.json': json,
  'biblioteca-fondo.webp': await flat(panorama(), 2400, 720, 0.6, 82),
  'biblioteca-suelo.webp': await flat(
    carve('suelo', floor()),
    FLOOR.w,
    FLOOR.h,
    1,
    84,
  ),
};
const check = process.argv.includes('--revisar');
let total = 0;
for (const [name, content] of Object.entries(files)) {
  const bytes = Buffer.from(content);
  total += bytes.length;
  let note = '';
  if (check) {
    const saved = await readFile(`${OUT}/${name}`).catch(() => Buffer.alloc(0));
    note = saved.equals(bytes) ? 'identical' : 'DIFFERENT';
    if (note === 'DIFFERENT') process.exitCode = 1;
  } else {
    await writeFile(`${OUT}/${name}`, bytes);
  }
  console.log(`${name}: ${(bytes.length / 1000).toFixed(0)} KB ${note}`);
}
console.log(`total: ${(total / 1000).toFixed(0)} KB`);
