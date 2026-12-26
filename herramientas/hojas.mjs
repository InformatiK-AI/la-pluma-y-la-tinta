// Turns arte/<character>/ (SVG pieces + rig + poses) into a Phaser atlas:
// public/arte/<character>.png and .json. The same input always gives the same bytes.
//
//   npm run hojas              write the atlases
//   npm run hojas -- --tiras   also write one review strip per animation in capturas/
//   npm run hojas -- --revisar compare with the files on disk, write nothing
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { buildFrames } from './esqueleto.mjs';

const CONTRACT = {
  raton: {
    size: 192,
    animations: [
      'quieto',
      'correr',
      'saltar',
      'caer',
      'golpe',
      'golpe_cargado',
      'absorber',
      'herido',
      'derrota',
    ],
  },
};
const PAPER = '#e8dcc0';
const INK = '#1b1712';
const COLUMNS = 10;
const PNG = { compressionLevel: 9, adaptiveFiltering: true };

const args = process.argv.slice(2);
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const frameName = (animation, i) =>
  `${animation}_${String(i).padStart(2, '0')}`;

async function loadCharacter(name) {
  const folder = `arte/${name}`;
  const pieces = {};
  for (const file of (await readdir(`${folder}/piezas`)).sort()) {
    if (file.endsWith('.svg')) {
      pieces[file.slice(0, -4)] = await readFile(
        `${folder}/piezas/${file}`,
        'utf8',
      );
    }
  }
  return {
    pieces,
    rig: await readJson(`${folder}/esqueleto.json`),
    poses: await readJson(`${folder}/poses.json`),
  };
}

/** Rasterises one frame and notes if the frame edge cuts the drawing. */
async function rasterise(svg, size, name, problems) {
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== size || info.height !== size) {
    throw new Error(`${name}: ${info.width}x${info.height}, expected ${size}`);
  }
  const edges = {
    top: (i) => i,
    bottom: (i) => (size - 1) * size + i,
    left: (i) => i * size,
    right: (i) => i * size + size - 1,
  };
  for (const [edge, pixel] of Object.entries(edges)) {
    for (let i = 0; i < size; i++) {
      if (data[pixel(i) * 4 + 3] > 0) {
        problems.push(`${name}: cut by the ${edge} edge`);
        break;
      }
    }
  }
  return sharp(data, { raw: { width: size, height: size, channels: 4 } })
    .png(PNG)
    .toBuffer();
}

async function build(name) {
  const { size, animations } = CONTRACT[name];
  const character = await loadCharacter(name);
  const { rig, poses } = character;
  const found = Object.keys(poses);
  if (found.join() !== animations.join()) {
    throw new Error(`${name}: animations must be ${animations.join(', ')}`);
  }

  const [ox, oy] = rig.origin;
  const atlas = { frames: {}, meta: {} };
  const images = [];
  const problems = [];
  const info = {};
  for (const animation of animations) {
    const { fps, loop, groundSpeed } = poses[animation];
    const frames = buildFrames(character, animation, size);
    for (const [i, { svg, problems: broken }] of frames.entries()) {
      const key = frameName(animation, i);
      for (const text of broken) problems.push(`${key}: ${text}`);
      const x = (images.length % COLUMNS) * size;
      const y = Math.floor(images.length / COLUMNS) * size;
      images.push({
        key,
        animation,
        x,
        y,
        png: await rasterise(svg, size, key, problems),
      });
      atlas.frames[key] = {
        frame: { x, y, w: size, h: size },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: size, h: size },
        sourceSize: { w: size, h: size },
        pivot: { x: ox / size, y: oy / size },
      };
    }
    info[animation] = {
      frames: frames.length,
      frameRate: fps,
      repeat: loop ? -1 : 0,
      ...(groundSpeed ? { groundSpeed } : {}),
    };
  }

  const width = COLUMNS * size;
  const height = Math.ceil(images.length / COLUMNS) * size;
  atlas.meta = {
    image: `${name}.png`,
    format: 'RGBA8888',
    size: { w: width, h: height },
    scale: '1',
    animations: info,
  };
  const png = await canvas(width, height, { r: 0, g: 0, b: 0, alpha: 0 })
    .composite(images.map(({ png, x, y }) => ({ input: png, left: x, top: y })))
    .png(PNG)
    .toBuffer();
  const json = `${JSON.stringify(atlas, null, 1)}\n`;
  return { png, json, images, size, oy, info, problems };
}

const canvas = (width, height, background) =>
  sharp({ create: { width, height, channels: 4, background } });

/** One strip per animation: frames with a ground line, then 64 px silhouettes. */
async function writeStrips(name, { images, size, oy, info }) {
  const perRow = 6;
  for (const animation of Object.keys(info)) {
    const own = images.filter((image) => image.animation === animation);
    const rows = Math.ceil(own.length / perRow);
    const width = perRow * size;
    const small = 64;
    const height = rows * size + Math.round(((oy + 6) * small) / 125) + 8;
    const layers = [];
    for (const [i, { png }] of own.entries()) {
      layers.push({
        input: png,
        left: (i % perRow) * size,
        top: Math.floor(i / perRow) * size,
      });
      // The character is about 125 px tall, so this scale makes it 64 px.
      const side = Math.round((size * small) / 125);
      const shape = await sharp(png)
        .extract({ left: 0, top: 0, width: size, height: oy + 6 })
        .resize({ width: side })
        .png()
        .toBuffer({ resolveWithObject: true });
      const step = Math.floor((width - side) / Math.max(own.length - 1, 1));
      layers.push({
        input: await canvas(shape.info.width, shape.info.height, INK)
          .composite([{ input: shape.data, blend: 'dest-in' }])
          .png()
          .toBuffer(),
        left: i * Math.min(step, side),
        top: rows * size + 2,
      });
    }
    let marks = '';
    for (const [i] of own.entries()) {
      const x = (i % perRow) * size;
      const y = Math.floor(i / perRow) * size;
      marks += `<path d="M${x} ${y + oy}h${size}M${x + size / 2} ${y + oy}v8M${x} ${y}v${size}" stroke="#c9b88f"/><text x="${x + 6}" y="${y + 18}" font-size="13" fill="#6b5638">${i}</text>`;
    }
    const under = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${marks}</svg>`,
    );
    await canvas(width, height, PAPER)
      .composite([{ input: under }, ...layers])
      .png(PNG)
      .toFile(`capturas/tira-${name}-${animation}.png`);
  }
}

for (const name of Object.keys(CONTRACT)) {
  const result = await build(name);
  const target = `public/arte/${name}`;
  if (args.includes('--tiras')) {
    await mkdir('capturas', { recursive: true });
    await writeStrips(name, result);
  }
  if (result.problems.length > 0) {
    console.error(result.problems.join('\n'));
    process.exitCode = 1;
    continue;
  }
  if (args.includes('--revisar')) {
    const same =
      result.png.equals(await readFile(`${target}.png`)) &&
      result.json === (await readFile(`${target}.json`, 'utf8'));
    console.log(`${name}: ${same ? 'identical' : 'DIFFERENT'}`);
    if (!same) process.exitCode = 1;
    continue;
  }
  await mkdir('public/arte', { recursive: true });
  await writeFile(`${target}.png`, result.png);
  await writeFile(`${target}.json`, result.json);
  console.log(
    `${name}: ${result.images.length} frames, ${Math.round(result.png.length / 1024)} KB`,
  );
}
