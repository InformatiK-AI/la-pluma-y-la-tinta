// Packs dist/ into one HTML file that opens with a double click, without a
// server or a connection.
// Usage: npm run archivo                     writes archivo/juego.html
//        npm run archivo -- ../other.html    writes it somewhere else
// With --comparar, the keys from 1 to 9, 0, Q, E and R turn each effect of the
// picture on and off (src/escenas/effects.ts).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, sep } from 'node:path';

const DIST = 'dist';
const args = process.argv.slice(2);
const compare = args.includes('--comparar');
const target =
  args.find((arg) => !arg.startsWith('--')) ?? 'archivo/juego.html';
const TYPES = {
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

async function dataUrl(path) {
  const type = TYPES[extname(path)];
  if (!type) throw new Error(`Unknown file type: ${path}`);
  return `data:${type};base64,${(await readFile(path)).toString('base64')}`;
}

// `replacement` is a function because `$` is special in a plain text.
async function replaceAsync(text, pattern, replacement) {
  const matches = [...text.matchAll(pattern)];
  const results = await Promise.all(matches.map((m) => replacement(...m)));
  let i = 0;
  return text.replace(pattern, () => results[i++]);
}

let html = await readFile(join(DIST, 'index.html'), 'utf8');

html = await replaceAsync(
  html,
  /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g,
  async (_, file) => {
    const css = await readFile(join(DIST, file), 'utf8');
    const folder = dirname(join(DIST, file));
    const packed = await replaceAsync(
      css,
      /url\(["']?(?!data:)([^"')]+)["']?\)/g,
      async (_match, url) => `url(${await dataUrl(join(folder, url))})`,
    );
    return `<style>${packed}</style>`;
  },
);

// Everything copied from public/ is what the game asks for while it runs.
const embedded = {};
for (const entry of await readdir('public', {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  const name = relative('public', path).split(sep).join('/');
  embedded[name] = await dataUrl(path);
}

let scripts = 0;
html = await replaceAsync(
  html,
  /<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g,
  async (_, file) => {
    scripts++;
    const code = await readFile(join(DIST, file), 'utf8');
    // These texts would end or confuse the tag that holds the code.
    const safe = code
      .replaceAll(/<\/(script)/gi, '<\\/$1')
      .replaceAll(/<(script)/gi, '\\x3C$1')
      .replaceAll('<!--', '\\x3C!--');
    const flag = compare ? 'globalThis.compareEffects=true;' : '';
    return `<script>${flag}globalThis.embeddedFiles=${JSON.stringify(embedded)}</script>\n<script type="module">${safe}</script>`;
  },
);

if (scripts !== 1 || /(?:src|href)="\.\//.test(html)) {
  throw new Error('dist/index.html has files that this tool does not pack');
}
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log(`${target}: ${(html.length / 1024 / 1024).toFixed(1)} MB`);
