// Builds one HTML page to listen to and rate every sound, with a double click
// and without a connection.
// Usage: node herramientas/sonidos.mjs              writes archivo/sonidos.html
//        node herramientas/sonidos.mjs other.html   writes it somewhere else
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { build } from 'vite';

const target = process.argv[2] ?? 'archivo/sonidos.html';

// The page runs the same sound code as the game, bundled into one script.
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
// The page carries the ZzFX code, so it has to carry its license too.
const license = await readFile('public/licencias/zzfx-MIT.txt', 'utf8');
const html = template
  .replace('/*ZZFX_LICENSE*/', () => license.replaceAll('<', '&lt;'))
  .replace('/*SCRIPT*/', () => code);
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log(`${target}: ${(html.length / 1024).toFixed(0)} KB`);
