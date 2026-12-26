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

const target = process.argv[2] ?? 'archivo/sonidos.html';

// How the sounds would be if the game could not grow.
const small = join(CACHE, 'minimo');
execFileSync(
  'node',
  ['herramientas/sonidos/crear.mjs', '--peso', '140000', '--salida', small],
  { stdio: 'inherit' },
);

const audio = {};
const add = async (key, path) => {
  const data = await readFile(path);
  audio[key] = `data:audio/ogg;base64,${data.toString('base64')}`;
};
for (const file of await readdir('public/audio')) {
  await add(file.replace('.ogg', ''), join('public/audio', file));
}
for (const name of ['pelea-b', 'explorar-b']) {
  await add(name, join(CACHE, 'pagina', `${name}.ogg`));
}
for (const name of ['musica-pelea', 'musica-explorar', 'monstruo-aparece']) {
  await add(`minimo-${name}`, join(small, `${name}.ogg`));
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
