// Writes where the tip of the quill is in every frame of the mouse, so that the
// engine can light it: public/arte/raton-puntas.json. Run it after `npm run hojas`.
//
//   npm run puntas
//   npm run puntas -- --revisar   compare with the file on disk, write nothing
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { buildFrames } from './esqueleto.mjs';

const FOLDER = 'arte/raton';
const TARGET = 'public/arte/raton-puntas.json';
const SIZE = 192;

const read = (path) => readFile(`${FOLDER}/${path}`, 'utf8');
const pieces = {};
for (const file of (await readdir(`${FOLDER}/piezas`)).sort()) {
  if (file.endsWith('.svg')) {
    pieces[file.slice(0, -4)] = await read(`piezas/${file}`);
  }
}
const character = {
  pieces,
  rig: JSON.parse(await read('esqueleto.json')),
  poses: JSON.parse(await read('poses.json')),
};

const round = (value) => Math.round(value * 10) / 10;
const lines = Object.keys(character.poses).map((name) => {
  const tips = buildFrames(character, name, SIZE).map(({ marks: { nib } }) => [
    round(nib[0]),
    // The drawing never goes under the ground.
    round(Math.min(nib[1], 0)),
  ]);
  return ` ${JSON.stringify(name)}: ${JSON.stringify(tips)}`;
});
const json = `{\n${lines.join(',\n')}\n}\n`;

if (process.argv.includes('--revisar')) {
  const same = json === (await readFile(TARGET, 'utf8'));
  console.log(`raton-puntas: ${same ? 'identical' : 'DIFFERENT'}`);
  if (!same) process.exitCode = 1;
} else {
  await writeFile(TARGET, json);
  console.log(`raton-puntas: ${lines.length} animations`);
}
