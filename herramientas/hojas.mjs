// Turns arte/<character>/ (SVG pieces + rig + poses) into a Phaser atlas:
// public/arte/<character>.webp and .json. The same input always gives the same bytes.
//
//   npm run hojas              write the atlases
//   npm run hojas -- --tiras   also write one review strip per animation in capturas/
//   npm run hojas -- --revisar compare with the files on disk, write nothing
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { buildFrames } from './esqueleto.mjs';
import { buildMonsterSheet, writeMonsterStrips } from './hojas-monstruo.mjs';
import { packSheet } from './sin-perdida.mjs';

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
  monstruo: {
    size: 512,
    animations: [
      'quieto',
      'aviso_1',
      'aviso_2',
      'aviso_3',
      'ataque_1',
      'ataque_2',
      'ataque_3',
      'cansado',
      'herido',
      'derrota',
    ],
  },
};
const PAPER = '#e8dcc0';
const INK = '#1b1712';
// 21 x 192 = 4032: every browser accepts textures up to 4096 pixels.
const COLUMNS = 21;
const PNG = { compressionLevel: 9, adaptiveFiltering: true };
const MARKS = {
  nib: '#9b2c20',
  tip: '#e2b866',
  head: '#1b1712',
  near: '#6b5638',
  far: '#2f5d8a',
};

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
  // The monster is ink that melts together: it is drawn in another way.
  if (name === 'monstruo') {
    return buildMonsterSheet(name, character, CONTRACT[name]);
  }

  const [ox, oy] = rig.origin;
  const atlas = { frames: {}, meta: {} };
  const images = [];
  const problems = [];
  const info = {};
  for (const animation of animations) {
    const { fps, duration, loop, groundSpeed } = poses[animation];
    if (!Number.isInteger((duration * fps) / 1000)) {
      throw new Error(
        `${animation}: ${duration} ms is not a whole frame count`,
      );
    }
    const frames = buildFrames(character, animation, size);
    for (const [i, { svg, marks, problems: broken }] of frames.entries()) {
      const key = frameName(animation, i);
      for (const text of broken) problems.push(`${key}: ${text}`);
      const x = (images.length % COLUMNS) * size;
      const y = Math.floor(images.length / COLUMNS) * size;
      images.push({
        key,
        animation,
        marks,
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
    image: `${name}.webp`,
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
  const pages = [{ file: `${name}.webp`, sheet: await packSheet(png) }];
  return { pages, json, images, size, ox, oy, info, problems };
}

const canvas = (width, height, background) =>
  sharp({ create: { width, height, channels: 4, background } });

/**
 * One strip per animation: every frame with a ground line, the paths of nib,
 * feather tip, head and feet with one dot per frame, and the silhouettes at 64 px.
 */
async function writeStrips(name, { images, size, ox, oy, info }) {
  const perRow = 8;
  for (const animation of Object.keys(info)) {
    const own = images.filter((image) => image.animation === animation);
    const rows = Math.ceil((own.length + 1) / perRow);
    const width = perRow * size;
    const small = 64;
    const height = rows * size + Math.round(((oy + 6) * small) / 125) + 8;
    const cell = (i) => [(i % perRow) * size, Math.floor(i / perRow) * size];
    // The character is about 125 px tall, so this scale makes it 64 px.
    const side = Math.round((size * small) / 125);
    const step = Math.min(
      side,
      Math.floor((width - side) / Math.max(own.length - 1, 1)),
    );
    const every = Math.max(1, Math.ceil((side * 0.6) / step));
    const layers = [];
    for (const [i, { png }] of own.entries()) {
      const [left, top] = cell(i);
      layers.push({ input: png, left, top });
      if (i % every !== 0) continue;
      const shape = await sharp(png)
        .extract({ left: 0, top: 0, width: size, height: oy + 6 })
        .resize({ width: side })
        .png()
        .toBuffer({ resolveWithObject: true });
      layers.push({
        input: await canvas(shape.info.width, shape.info.height, INK)
          .composite([{ input: shape.data, blend: 'dest-in' }])
          .png()
          .toBuffer(),
        left: i * step,
        top: rows * size + 2,
      });
    }
    let marks = '';
    for (let i = 0; i <= own.length; i++) {
      const [x, y] = cell(i);
      const label = i < own.length ? i : 'recorridos';
      marks += `<path d="M${x} ${y + oy}h${size}M${x + ox} ${y + oy}v8M${x} ${y}v${size}" stroke="#c9b88f"/><text x="${x + 6}" y="${y + 18}" font-size="13" fill="#6b5638">${label}</text>`;
    }
    const [px, py] = cell(own.length);
    for (const [part, color] of Object.entries(MARKS)) {
      const points = own.map(({ marks: at }) => [
        px + ox + at[part][0],
        py + oy + at[part][1],
      ]);
      marks += `<path d="M${points.map((p) => p.join(' ')).join('L')}" fill="none" stroke="${color}"/>`;
      for (const [x, y] of points) {
        marks += `<circle cx="${x}" cy="${y}" r="1.8" fill="${color}"/>`;
      }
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
    if (name === 'monstruo') await writeMonsterStrips(name, result, 'capturas');
    else await writeStrips(name, result);
  }
  if (result.problems.length > 0) {
    console.error(result.problems.join('\n'));
    process.exitCode = 1;
    continue;
  }
  if (args.includes('--revisar')) {
    let same = result.json === (await readFile(`${target}.json`, 'utf8'));
    for (const { file, sheet } of result.pages) {
      same &&= sheet.equals(await readFile(`public/arte/${file}`));
    }
    console.log(`${name}: ${same ? 'identical' : 'DIFFERENT'}`);
    if (!same) process.exitCode = 1;
    continue;
  }
  await mkdir('public/arte', { recursive: true });
  for (const { file, sheet } of result.pages) {
    await writeFile(`public/arte/${file}`, sheet);
  }
  await writeFile(`${target}.json`, result.json);
  console.log(
    `${name}: ${result.images.length} frames, ${result.pages.map(({ sheet }) => `${Math.round(sheet.length / 1024)} KB`).join(' + ')}`,
  );
}
