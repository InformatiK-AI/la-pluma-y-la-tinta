// Where every recording comes from, how it is downloaded and which of them each
// output used. Downloads stay in a cache folder outside the repository.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { decode } from './dsp.mjs';

export const CACHE = resolve(
  process.env.SONIDOS_CACHE ?? join(tmpdir(), 'pluma-sonidos'),
);

const OGA = 'https://opengameart.org';
const file = (name) => `${OGA}/sites/default/files/${name}`;
const pack = (title, author, slug, name, sha256) => ({
  title,
  author,
  page: `${OGA}/content/${slug}`,
  url: file(name),
  sha256,
});

export const PACKS = {
  rpg80: pack(
    '80 CC0 RPG SFX',
    'rubberduck',
    '80-cc0-rpg-sfx',
    '80-CC0-RPG-SFX_0.zip',
    '1c2f06ff4e8563b5b8b745b23cf213c1474142a69bb82bd8f5e10d9b3f7a7bbd',
  ),
  creature1: pack(
    '80 CC0 creature SFX',
    'rubberduck',
    '80-cc0-creature-sfx',
    '80-CC0-creature-SFX_0.zip',
    '5d4002eea42f278e76543bb36e8ddd2cb978588a13271984191d8228f5d26768',
  ),
  creature2: pack(
    '80 CC0 creature SFX #2',
    'rubberduck',
    '80-cc0-creture-sfx-2',
    '80-CC0-creature-sfx-2.zip',
    '6d251aeaaaa9c2fffed8fc2f64bab3104725ceabf9259a8441994e7a20cfe22f',
  ),
  breaking: pack(
    '75 CC0 breaking / falling / hit sfx',
    'rubberduck',
    '75-cc0-breaking-falling-hit-sfx',
    'sfx_breaking_and_falling.zip',
    'e6ee04d91c5f4d30cfda1260d2c9d1faf96fda36319287215fbd07bcb1a80451',
  ),
  sfx1: pack(
    '100 CC0 SFX',
    'rubberduck',
    '100-cc0-sfx',
    '100-CC0-SFX_0.zip',
    'a5c135878c132f1c59cca54e60061c296cd0ac27ad031ca2c41b8cd5cab3c706',
  ),
  sfx2: pack(
    '100 CC0 SFX #2',
    'rubberduck',
    '100-cc0-sfx-2',
    'sfx_100_v2.zip',
    '0fc61b4494e2e893c0c015ced4877b3f689c7d84a48cb61daecd7ddb52db797b',
  ),
  water: pack(
    '40 CC0 water / splash / slime SFX',
    'rubberduck',
    '40-cc0-water-splash-slime-sfx',
    'water-splash-slime-sfx.zip',
    '7cd39abb49d4362a37ba18dc0e454c7dc1d08029d4e5b683149046bc237b2eba',
  ),
  mud: pack(
    '25 CC0 mud sfx',
    'rubberduck',
    '25-cc0-mud-sfx',
    '25-CC0-mud-sfx.zip',
    '3f3dccc202c0a010053e1775ec257d0038b69291fc10fc49e8488a9355d4cfdf',
  ),
  rpg: pack(
    'RPG Sound Pack',
    'artisticdude',
    'rpg-sound-pack',
    'rpg_sound_pack.zip',
    'f80754a9c04854e30c9da89d0186540ad097309d98b41387b6e83029e2601421',
  ),
  swishes: pack(
    'Swishes Sound Pack',
    'artisticdude',
    'swishes-sound-pack',
    'swishes.zip',
    '7980215241b739a787dcf26f660ce510bb237900968789395a86911619795693',
  ),
  books: pack(
    '10 Book Page Flips',
    'StarNinjas',
    '10-book-page-flips',
    'book_flips_-_starninjas.zip',
    '0ff49c3677ea0e64544aeda3a0aa2ce71ee5d42b266da9e54421252a5ca5f20f',
  ),
  paper: pack(
    'Various Paper Sound Effects',
    'Luckius',
    'various-paper-sound-effects',
    'sounds_6.zip',
    'aa1889414310c7cfdd8dc291c19d4e4fc21ec987e9238b0d961fb72449c263a4',
  ),
  ghosts: pack(
    'Ghost Monster Voice Moaning & Growling',
    'qubodup',
    'ghost-monster-voice-moaning-growling',
    'qubodup-GhostMoans.zip',
    '25962d146f4634a93efa7fbfe9cde63f4182189ced6105b4f92f23c65d8c2a43',
  ),
  roar: pack(
    'CC0 Deep Monster Roar',
    'trazzz123',
    'cc0-deep-monster-roar',
    'monster_roar.wav',
    '040d2841619c732098c30a638731317d13d7647e5ce1a75a3246219ce4b162ff',
  ),
  underwater: pack(
    'Underwater Theme II',
    'Cleyton Kauffman',
    'underwater-theme-ii',
    'underwater_theme_ii.zip',
    '03edf73f06141539f989d85023f0c20e4241b125cd7cd2763d852301968530c3',
  ),
  junkala: pack(
    'Boss Battle Music (Epic Boss Battle)',
    'Juhani Junkala (SubspaceAudio)',
    'boss-battle-music',
    'Juhani%20Junkala%20-%20Epic%20Boss%20Battle%20%5BSeamlessly%20Looping%5D.wav',
    '35f75b4381dfbb053992876f7dfc567d9fd959d61b73954d5b1cd519753e7df1',
  ),
  wind: pack(
    'Loopable Dungeon Ambience',
    'JaggedStone',
    'loopable-dungeon-ambience',
    'dungeon_ambient_1_0.ogg',
    'df491823e4877371c34dbda4e9321cd83a4a14fa7573cee0ebca1ae423b70e6e',
  ),
  drips: pack(
    'Dripping water loop',
    'Independent.nu',
    'dripping-water-loop',
    'atmosbasement.mp3_.flac',
    '247c0ef181c8ba8d190a6194f6ea02d9defb23b70194c52c7f9187b5b7b1cc61',
  ),
  creak: pack(
    'Tree Creaking',
    'AntumDeluge (grabación de Department64)',
    'tree-creaking',
    'tree_creak.flac',
    '9bab7c7f68850136c43fb91216c7c1760ac2bda22b2a31659905c559a464d422',
  ),
  // Only for the listening page: other options for the music.
  ruined: pack(
    'Ruined City Theme',
    'Cleyton Kauffman',
    'ruined-city-theme',
    'ruined_city_theme.zip',
    'd92423f9cb196eab1c81592a4ea486fc5530b1044f7b30d0f447365293ed1ada',
  ),
  crystal: pack(
    'Crystal Cave (song18)',
    'cynicmusic',
    'crystal-cave-song18',
    'song18_0.mp3',
    '42349d7c615fe947866100a90289d61a1e64620e11f2d041b37166eaaa4e5840',
  ),
  choir: pack(
    'Epic Endgame Cinematic',
    'cynicmusic',
    'epic-endgame-cinematic',
    'ChoirChordsBassMaster.wav',
    '3cf6f2cb4eb4c22d86da2a5fc6dbada9d9484f57f42e017f5c9b7e6096796bd6',
  ),
  sinister: pack(
    'Sinister Boss Appears',
    'cynicmusic',
    'sinister-boss-appears',
    'Sinister%20Boss%20Appears.wav',
    '32449627faddd1458b00b12513c991457a84b0036e6a40cfa250f9f057b30e27',
  ),
};

// Instrument recordings. Outside OpenGameArt: a CC0 library on GitHub.
const VSCO_COMMIT = '52ceb8232052f43e60090dbdccc6eff7d0252ac2';
export const VSCO = {
  title: 'VS Chamber Orchestra: Community Edition',
  author: 'Versilian Studios (Sam Gossner y Simon Dalzell)',
  page: 'https://github.com/sgossner/VSCO-2-CE',
};

function download(url, target) {
  if (existsSync(target)) return;
  mkdirSync(dirname(target), { recursive: true });
  execFileSync('curl', ['-sSfL', '--retry', '3', '-o', `${target}.part`, url]);
  renameSync(`${target}.part`, target);
}

function packPath(key, inner) {
  const info = PACKS[key];
  const name = decodeURIComponent(info.url.split('/').pop());
  const archive = join(CACHE, 'descargas', name);
  download(info.url, archive);
  const hash = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (hash !== info.sha256) {
    throw new Error(`${name} changed since its license was checked`);
  }
  if (!name.endsWith('.zip')) return archive;
  const folder = join(CACHE, 'abiertos', key);
  if (!existsSync(folder)) {
    mkdirSync(dirname(folder), { recursive: true });
    execFileSync('unzip', ['-qo', archive, '-d', folder]);
  }
  const path = resolve(folder, inner);
  if (!path.startsWith(folder + sep)) throw new Error(`Bad path ${inner}`);
  return path;
}

function vscoPath(inner) {
  const target = join(CACHE, 'vsco', inner);
  const url = inner.split('/').map(encodeURIComponent).join('/');
  download(
    `https://raw.githubusercontent.com/sgossner/VSCO-2-CE/${VSCO_COMMIT}/${url}`,
    target,
  );
  return target;
}

const cache = new Map();
let used = new Map();

/** Starts the record of sources for the next output. */
export function startRecord() {
  used = new Map();
  return used;
}

/** Loads one recording, given as `pack:path inside the pack` or `vsco:path`. */
export function load(ref, channels = 1) {
  const cut = ref.indexOf(':');
  const key = cut < 0 ? ref : ref.slice(0, cut);
  const inner = cut < 0 ? '' : ref.slice(cut + 1);
  if (!used.has(key)) used.set(key, new Set());
  used.get(key).add(inner.split('/').pop());
  const id = `${ref}#${channels}`;
  if (!cache.has(id)) {
    const path = key === 'vsco' ? vscoPath(inner) : packPath(key, inner);
    cache.set(id, decode(path, channels));
  }
  return cache.get(id);
}
