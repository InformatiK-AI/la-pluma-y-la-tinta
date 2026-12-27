// Takes the light of the windows from a photo of the sky, and writes it as
// numbers in src/escenas/sky.ts: the game never loads the photo.
//
//   npm run cielo                writes the file
//   npm run cielo -- --revisar   tells whether it is up to date
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const PHOTO = 'arte/cielo/anochecer.jpg';
const OUT = 'src/escenas/sky.ts';
const [COLUMNS, ROWS] = [12, 8];

const { data, info } = await sharp(PHOTO)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width, height } = info;
const at = (x, y) => {
  const i = (y * width + x) * 3;
  return [data[i], data[i + 1], data[i + 2]];
};
const power = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const middle = (values) =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const mean = (colours) =>
  [0, 1, 2].map(
    (i) => colours.reduce((sum, c) => sum + c[i], 0) / colours.length,
  );
const hex = (colour) =>
  `0x${colour.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// The land is black: the sky ends at the last row that is not.
let horizon = height - 1;
const row = (y) => Array.from({ length: width }, (_, x) => power(at(x, y)));
while (middle(row(horizon)) < 50) horizon--;

/** Colour of a part of the sky, without the branches that cross it. */
function sky(column, line) {
  const pixels = [];
  const [w, h] = [width / COLUMNS, horizon / ROWS];
  for (let y = Math.floor(line * h); y < (line + 1) * h - 1; y++) {
    for (let x = Math.floor(column * w); x < (column + 1) * w - 1; x++) {
      pixels.push(at(x, y));
    }
  }
  pixels.sort((a, b) => power(b) - power(a));
  return mean(pixels.slice(0, Math.ceil(pixels.length / 3)));
}
const grid = Array.from({ length: ROWS }, (_, line) =>
  Array.from({ length: COLUMNS }, (_, column) => sky(column, line)),
);

// The sun has just set where the sky is warmest: its light comes from there.
let [sum, side, low] = [0, 0, 0];
for (const [line, colours] of grid.entries()) {
  for (const [column, colour] of colours.entries()) {
    const weight = Math.max(0, colour[0] - colour[2]) ** 3;
    sum += weight;
    side += weight * ((2 * (column + 0.5)) / COLUMNS - 1);
    low += weight * ((line + 0.5) / ROWS);
  }
}

const text = `// Written by herramientas/cielo.mjs from ${PHOTO}: do not edit it.

/** Light of the sky at nightfall, measured in a photo. */
export const SKY = {
  /** Colours from the top left, line by line, down to the horizon. */
  columns: ${COLUMNS},
  rows: ${ROWS},
  // biome-ignore format: one line of the sky in each line
  colours: [
${grid.map((colours) => `    ${colours.map(hex).join(', ')},`).join('\n')}
  ],
  /** What enters from above, and what enters through a window. */
  zenith: ${hex(mean(grid.slice(0, 3).flat()))},
  horizon: ${hex(mean(grid.slice(-3).flat()))},
  /** Where the sun has set: -1 is the left, and 1 the horizon. */
  sun: { side: ${(side / sum).toFixed(3)}, low: ${(low / sum).toFixed(3)} },
} as const;
`;

if (process.argv.includes('--revisar')) {
  const same = (await readFile(OUT, 'utf8').catch(() => '')) === text;
  console.log(`${OUT}: ${same ? 'identical' : 'DIFFERENT'}`);
  if (!same) process.exitCode = 1;
} else {
  await writeFile(OUT, text);
  console.log(OUT);
}
