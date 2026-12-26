// Builds every audio file of the game from CC0 recordings, and the rows of
// docs/licencias.csv that go with them.
//
// Usage: node herramientas/sonidos/crear.mjs                    public/audio/
//        node herramientas/sonidos/crear.mjs --peso 900000      smaller files
//        node herramientas/sonidos/crear.mjs --salida /tmp/x    another folder
//
// Needs FFmpeg with libopus, curl and unzip. Downloads go to the folder of
// SONIDOS_CACHE, by default in the temporary folder of the system.
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { encode, mix, seconds, slice } from './dsp.mjs';
import { EFFECTS, level } from './efectos.mjs';
import { CACHE, PACKS, startRecord, VSCO } from './fuentes.mjs';
import { boss, excerpt, explore } from './musica.mjs';

/** Seconds of the loop repeated before and after it, against codec edges. */
export const LOOP_PAD = 0.5;

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
};
const budget = Number(option('--peso') ?? 1_800_000);
const out = resolve(option('--salida') ?? 'public/audio');
const inGame = out === resolve('public/audio');

// Bit rates in kbit/s at the default weight.
const RATES = { music: 96, effect: 56, voice: 64 };
const VOICES = /^(monstruo|aviso|victoria|sala)/;

const masters = [];
const add = (name, kind, build) => {
  const sources = startRecord();
  masters.push({ name, kind, buffer: build(), sources });
};
for (const [name, build] of [
  ['explorar', explore],
  ['pelea', boss],
]) {
  add(`musica-${name}`, 'music', () => {
    const loop = build();
    const n = seconds(loop);
    const parts = [
      [slice(loop, n - LOOP_PAD), 0],
      [loop, LOOP_PAD],
      [slice(loop, 0, LOOP_PAD), LOOP_PAD + n],
    ];
    return mix(parts);
  });
}
for (const [name, build] of Object.entries(EFFECTS)) {
  const sources = startRecord();
  const variants = level(build());
  variants.forEach((buffer, i) => {
    const suffix = variants.length > 1 ? `-${i + 1}` : '';
    const kind = VOICES.test(name) ? 'voice' : 'effect';
    masters.push({ name: `${name}${suffix}`, kind, buffer, sources });
  });
}

await mkdir(out, { recursive: true });
for (const file of await readdir(out)) {
  if (file.endsWith('.ogg')) await rm(join(out, file));
}

// Encodes, and lowers the bit rates until the files fit the budget. Very small
// budgets also give up stereo.
let factor = Math.min(1, budget / 1_800_000);
let total;
for (let attempt = 0; attempt < 6; attempt++) {
  total = 0;
  for (const { name, kind, buffer } of masters) {
    const kbps = Math.max(6, Math.round(RATES[kind] * factor));
    const mono = budget < 700_000 && buffer.length === 2;
    const audio = mono
      ? [buffer[0].map((s, i) => (s + buffer[1][i]) / 2)]
      : buffer;
    const path = join(out, `${name}.ogg`);
    encode(audio, path, kbps);
    total += (await stat(path)).size;
  }
  if (total <= budget) break;
  factor *= (budget / total) * 0.9;
}

const times = Object.fromEntries(
  masters.map(({ name, buffer }) => [name, seconds(buffer)]),
);
console.log(`${masters.length} files, ${total} bytes, budget ${budget}`);
console.log(
  `Bit rates: ${Object.entries(RATES)
    .map(([k, v]) => `${k} ${Math.max(6, Math.round(v * factor))}`)
    .join(', ')} kbit/s`,
);
if (total > budget) {
  console.log('The budget cannot be met without dropping variants.');
}
for (const name of ['musica-explorar', 'musica-pelea']) {
  console.log(
    `${name}: loop ${LOOP_PAD} to ${(times[name] - LOOP_PAD).toFixed(6)} s`,
  );
}

// One row for each file and source pack.
if (inGame) {
  const today = '2026-12-26';
  const quote = (text) =>
    /[",]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  const rows = [];
  for (const { name, sources } of masters) {
    for (const [key, files] of [...sources].sort()) {
      const info = key === 'vsco' ? VSCO : PACKS[key];
      const list = [...files]
        .filter(Boolean)
        .sort()
        .map((f) => f.replace(/\.(wav|ogg)$/, ''));
      const what = list.length ? ` (${list.join('; ')})` : '';
      rows.push(
        [
          `public/audio/${name}.ogg`,
          quote(`${info.title}${what}`),
          quote(info.author),
          'CC0-1.0',
          info.page,
          today,
        ].join(','),
      );
    }
  }
  const path = 'docs/licencias.csv';
  const kept = (await readFile(path, 'utf8'))
    .trimEnd()
    .split('\n')
    .filter((line) => !line.startsWith('public/audio/'));
  await writeFile(path, `${[...kept, ...rows].join('\n')}\n`);
}

// What the listening page needs besides the game files: the other options for
// the music.
if (inGame) {
  const extra = join(CACHE, 'pagina');
  await mkdir(extra, { recursive: true });
  encode(excerpt('pursuit', 0, 40), join(extra, 'pelea-b.ogg'), 80);
  encode(excerpt('shrine', 0, 40), join(extra, 'explorar-b.ogg'), 80);
}
