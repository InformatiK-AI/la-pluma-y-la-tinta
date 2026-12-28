import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkLicenses, importedPackages, parseCsv } from './licencias.mjs';

const HEADER = 'archivo,titulo,autor,licencia,fuente,fecha';
const row = (file, license = 'CC0-1.0', source = 'https://example.org/a') =>
  `${file},Title,Author,${license},${source},2026-01-31`;

const folders = [];
afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true });
  }
});

// A throwaway project with these files and these registry rows.
async function check(files, rows = []) {
  const root = await mkdtemp(join(tmpdir(), 'licencias-'));
  folders.push(root);
  const all = {
    ...files,
    'docs/licencias.csv': [HEADER, ...rows, ''].join('\n'),
  };
  for (const [path, content] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return (await checkLicenses(root)).problems;
}

describe('license check', () => {
  it('passes on the project itself', async () => {
    expect((await checkLicenses('.')).problems).toEqual([]);
  });

  it('accepts a registered file, even with several sources', async () => {
    const problems = await check({ 'public/audio/a.ogg': '' }, [
      row('public/audio/a.ogg'),
      row('public/audio/a.ogg', 'MIT'),
    ]);
    expect(problems).toEqual([]);
  });

  it('rejects a file without a row', async () => {
    const problems = await check({
      'public/audio/a.ogg': '',
      'public/arte/stone.png': '',
      'src/escenas/paper.png': '',
    });
    expect(problems).toHaveLength(3);
    expect(problems.join()).toContain('public/arte/stone.png');
  });

  it('asks for the source of a photo that the tools read', async () => {
    const files = { 'arte/cielo/dusk.jpg': '', 'arte/raton/pose.svg': '' };
    expect((await check(files)).join()).toContain('arte/cielo/dusk.jpg');
    expect(await check(files, [row('arte/cielo/dusk.jpg')])).toEqual([]);
  });

  it('needs no row for the art the team draws', async () => {
    const problems = await check({
      'public/arte/raton.webp': '',
      'public/arte/raton-puntas.json': '',
      'public/arte/monstruo-2.webp': '',
      'public/arte/biblioteca-fondo.webp': '',
    });
    expect(problems).toEqual([]);
  });

  it('rejects a license that is not allowed', async () => {
    for (const license of ['CC-BY-4.0', 'CC-BY-NC-4.0', 'free']) {
      const problems = await check({ 'public/a.ogg': '' }, [
        row('public/a.ogg', license),
      ]);
      expect(problems.join()).toContain(license);
    }
  });

  it('rejects incomplete or stale rows', async () => {
    const problems = await check({ 'public/a.ogg': '' }, [
      'public/a.ogg,Title,,CC0-1.0,somewhere,today',
      row('public/gone.ogg'),
      'public/a.ogg,Title',
    ]);
    expect(problems).toHaveLength(5);
  });

  it('asks for the license of every package the game imports', async () => {
    const code = "import Phaser from 'phaser';\nimport x from 'other/sub';";
    const problems = await check({ 'src/main.ts': code });
    expect(problems).toHaveLength(2);
    expect(problems.join()).toContain('phaser-MIT.txt');
    expect(problems.join()).toContain('other');
  });

  it('leaves out what only the tests import', async () => {
    const problems = await check({
      'src/a.test.ts': "import { it } from 'vitest';",
    });
    expect(problems).toEqual([]);
  });

  it('rejects what the code takes from outside src/ and public/', async () => {
    const code = `
      import stone from '../assets/stone.png';
      import '../node_modules/zzfx/ZzFX.js';
      const url = new URL('../arte/x.png', import.meta.url);
      import paper from './paper.png?url';
      import ink from '/ink.png';
    `;
    const problems = await check(
      { 'src/main.ts': code, 'public/ink.png': '', 'src/paper.png': '' },
      [row('public/ink.png'), row('src/paper.png')],
    );
    expect(problems).toHaveLength(3);
  });

  it('reads the page too', async () => {
    const page = `
      <link rel="icon" href="data:image/svg+xml,x" />
      <link rel="stylesheet" href="https://example.org/font.css" />
      <style>@font-face { src: url('./assets/font.woff2'); }</style>
      <script type="module" src="/src/main.ts"></script>
      <script type="module">import { zzfx } from 'zzfx';</script>
    `;
    const problems = await check({ 'index.html': page });
    expect(problems).toHaveLength(3);
    expect(problems.join()).toContain('zzfx');
  });

  it('reads package names from every kind of import', () => {
    const code = `
      import '@fontsource/eb-garamond/latin-400.css';
      import { a } from './local';
      const b = await import('zzfx');
      export * from "phaser";
      import type { C } from 'node:fs';
    `;
    expect(importedPackages(code)).toEqual([
      '@fontsource/eb-garamond',
      'zzfx',
      'phaser',
    ]);
  });

  it('reads quoted CSV fields', () => {
    expect(parseCsv('a,"b, ""c""",d\r\n\r\n')).toEqual([['a', 'b, "c"', 'd']]);
  });
});
