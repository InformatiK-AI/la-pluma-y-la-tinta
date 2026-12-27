// Builds one HTML page to listen to and rate every sound, with a double click
// and without a connection.
// Usage: node herramientas/sonidos.mjs              writes archivo/sonidos.html
//        node herramientas/sonidos.mjs other.html   writes it somewhere else
// First run herramientas/sonidos/crear.mjs, which leaves in its cache the other
// options for the music that the page offers.
import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { CACHE } from './sonidos/fuentes.mjs';
import { OPTIONS } from './sonidos/musica.mjs';

const target = process.argv[2] ?? 'archivo/sonidos.html';

const audio = {};
const add = async (key, path) => {
  const data = await readFile(path);
  audio[key] = `data:audio/ogg;base64,${data.toString('base64')}`;
};
for (const file of await readdir('public/audio')) {
  await add(file.replace('.ogg', ''), join('public/audio', file));
}
// The files of the rated version that are different today, to compare. They come
// from the history of the repository; without it the page has no "Antes".
const RATED = 'a882a2d';
for (const file of await readdir('public/audio')) {
  let data;
  try {
    data = execFileSync('git', ['show', `${RATED}:public/audio/${file}`], {
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 1 << 24,
    });
  } catch {
    continue;
  }
  if (!data.equals(await readFile(join('public/audio', file)))) {
    const key = `antes-${file.replace('.ogg', '')}`;
    audio[key] = `data:audio/ogg;base64,${data.toString('base64')}`;
  }
}
for (const name of Object.keys(OPTIONS)) {
  await add(name, join(CACHE, 'pagina', `${name}.ogg`));
}

// The page picks variants and volumes with the same code as the game.
const result = await build({
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  build: {
    write: false,
    rollupOptions: { input: 'herramientas/sonidos-pagina.js' },
  },
});
const [chunk, ...rest] = (Array.isArray(result) ? result[0] : result).output;
if (rest.length > 0) throw new Error('The page must be a single script');

const template = await readFile('herramientas/sonidos-pagina.html', 'utf8');
const code = chunk.code.replaceAll(/<\/(script)/gi, '<\\/$1');
const html = template
  .replace('/*AUDIO*/', () => `globalThis.audioFiles=${JSON.stringify(audio)}`)
  .replace('/*SCRIPT*/', () => code);
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log(`${target}: ${(html.length / 1024).toFixed(0)} KB`);
