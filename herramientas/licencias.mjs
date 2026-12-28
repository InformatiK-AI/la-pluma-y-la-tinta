// Checks that everything in the game that the team did not make is registered in
// docs/licencias.csv with an allowed license. It only reads.
//
//   npm run licencias              this checkout
//   npm run licencias -- <folder>  another copy of the project
import { readdir, readFile } from 'node:fs/promises';
import { join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const REGISTRY = 'docs/licencias.csv';
const HEADER = 'archivo,titulo,autor,licencia,fuente,fecha';

// CC0, OFL and the usual permissive open source licenses, as SPDX names.
const ALLOWED = new Set([
  'CC0-1.0',
  'OFL-1.1',
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'Zlib',
]);

// Files the team draws with its own tools, so they need no row. A new tool that
// writes into public/ adds its line here; anything else there needs a row.
const OWN = [
  /^public\/arte\/raton(-puntas)?\.(webp|json)$/, // hojas.mjs, puntas.mjs
  /^public\/arte\/monstruo(-\d+)?\.(webp|json)$/, // hojas-monstruo.mjs
  /^public\/arte\/biblioteca(-[a-z]+)?\.(webp|json)$/, // biblioteca.mjs
];

// The license text that ships with each package built into the game. That file
// has its own row in the registry.
const PACKAGES = {
  phaser: 'public/licencias/phaser-MIT.txt',
  '@fontsource/eb-garamond': 'public/licencias/eb-garamond-OFL.txt',
};

// Rows of a CSV text, with quoted fields that may hold commas and line breaks.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = `${text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')}\n`;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (source[i + 1] === '"') field += source[++i];
      else quoted = false;
    } else if (char === '"' && field === '') {
      quoted = true;
    } else if (char === ',' || char === '\n') {
      row.push(field);
      field = '';
      if (char === '\n') {
        if (row.some((value) => value !== '')) rows.push(row);
        row = [];
      }
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('hay una comilla sin cerrar');
  return rows;
}

// Every file under a folder of the project, as paths from its root.
async function list(root, folder) {
  const entries = await readdir(join(root, folder), {
    withFileTypes: true,
  }).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const found = [];
  for (const entry of entries) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) found.push(...(await list(root, path)));
    else found.push(path);
  }
  return found.sort();
}

// Everything a module specifier in the code can point at.
function specifiers(code) {
  const imports = /\b(?:from|import)\s*\(?\s*['"]([^'"\n]+)['"]/g;
  return [...code.matchAll(imports)].map(([, specifier]) => specifier);
}

// The packages a source file brings into the game.
export function importedPackages(code) {
  const names = new Set();
  for (const specifier of specifiers(code)) {
    if (/^[./]|:/.test(specifier)) continue;
    const parts = specifier.split('/');
    names.add(parts.slice(0, specifier.startsWith('@') ? 2 : 1).join('/'));
  }
  return [...names];
}

// The files and addresses that a page, a style sheet or a source file loads.
function references(path, content) {
  const found = specifiers(content).filter((s) => /^[./]|^https?:/.test(s));
  const patterns = [
    /\bnew URL\(\s*['"`]([^'"`$\n]+)['"`]\s*,\s*import\.meta\.url/g,
  ];
  if (/\.(html|css)$/.test(path)) {
    patterns.push(/\burl\(\s*['"]?([^'")\s]+)/g);
  }
  if (path.endsWith('.html')) {
    patterns.push(/\s(?:src|href|srcset|poster)\s*=\s*["']([^"'\s]+)/g);
  }
  for (const pattern of patterns) {
    found.push(...[...content.matchAll(pattern)].map(([, target]) => target));
  }
  return [...new Set(found)];
}

// Only src/ and public/ are checked file by file, so the game may not take
// anything from another folder or from another site.
function checkReference(path, target, published) {
  if (/^(data:|#)/.test(target)) return [];
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) {
    return [`${path}: carga ${target} desde fuera del juego.`];
  }
  const clean = target.replace(/[?#].*$/, '');
  if (clean.startsWith('/') && published.has(`public${clean}`)) return [];
  const full = clean.startsWith('/')
    ? clean.slice(1)
    : posix.join(posix.dirname(path), clean);
  if (/^(src|public)\//.test(full)) return [];
  return [`${path}: ${target} está fuera de src/ y public/.`];
}

function checkRow(row, line, files) {
  const where = `${REGISTRY}, línea ${line}`;
  const columns = HEADER.split(',');
  if (row.length !== columns.length) {
    return [`${where}: tiene ${row.length} campos y deben ser 6.`];
  }
  const problems = [];
  const [file, , , license, source, date] = row;
  columns.forEach((column, i) => {
    if (row[i].trim() === '') problems.push(`${where}: falta ${column}.`);
  });
  if (file && !files.has(file)) {
    problems.push(`${where}: el archivo ${file} no existe.`);
  }
  if (license && !ALLOWED.has(license)) {
    problems.push(`${where}: la licencia "${license}" no está admitida.`);
  }
  if (source && !/^https:\/\/\S+$/.test(source)) {
    problems.push(`${where}: la fuente debe ser una dirección https.`);
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    problems.push(`${where}: la fecha debe tener la forma AAAA-MM-DD.`);
  }
  return problems;
}

// Returns one message per problem, and what was looked at.
export async function checkLicenses(root) {
  const text = await readFile(join(root, REGISTRY), 'utf8');
  const [header, ...rows] = parseCsv(text);
  if (header?.join(',') !== HEADER) {
    return {
      problems: [`${REGISTRY}: el encabezado debe ser ${HEADER}.`],
      files: 0,
      rows: 0,
    };
  }

  const published = await list(root, 'public');
  const sources = await list(root, 'src');
  // The tools read these: what the team draws there is SVG, and a photo is not.
  const drawings = await list(root, 'arte');
  const files = new Set([...published, ...sources, ...drawings]);
  const problems = rows.flatMap((row, i) => checkRow(row, i + 2, files));
  const registered = new Set(rows.map(([file]) => file));

  // The game takes colours from a photo of arte/. Anything in public/ is copied into the game, and so is anything in src/
  // that is not code, once the code imports it.
  const assets = [
    ...drawings.filter((path) => /\.(jpe?g|png|webp|avif|gif)$/i.test(path)),
    ...published,
    ...sources.filter((path) => !/\.[cm]?[jt]s$/.test(path)),
  ];
  for (const path of assets) {
    if (!registered.has(path) && !OWN.some((own) => own.test(path))) {
      problems.push(`${path}: no está registrado en ${REGISTRY}.`);
    }
  }

  // What the build reads: the page and the code, without the tests.
  const loaded = [
    'index.html',
    ...sources.filter(
      (path) =>
        /\.([cm]?[jt]s|css)$/.test(path) && !/\.test\.[cm]?[jt]s$/.test(path),
    ),
  ];
  const inPublic = new Set(published);
  const packages = new Set();
  for (const path of loaded) {
    const content = await readFile(join(root, path), 'utf8').catch((error) => {
      if (error.code === 'ENOENT' && path === 'index.html') return '';
      throw error;
    });
    for (const name of importedPackages(content)) packages.add(name);
    for (const target of references(path, content)) {
      problems.push(...checkReference(path, target, inPublic));
    }
  }
  for (const name of packages) {
    const license = PACKAGES[name];
    if (!license) {
      problems.push(
        `El paquete ${name} entra en el juego: agrega su licencia en public/licencias/, regístrala y anótala en herramientas/licencias.mjs.`,
      );
    } else if (!registered.has(license)) {
      problems.push(`El paquete ${name}: falta la fila de ${license}.`);
    }
  }

  return { problems, files: assets.length, rows: rows.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = resolve(process.argv[2] ?? '.');
  const { problems, files, rows } = await checkLicenses(root);
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(`licencias: ${problems.length} problemas`);
    process.exitCode = 1;
  } else {
    console.log(`licencias: ${files} archivos y ${rows} filas, todo en orden`);
  }
}
