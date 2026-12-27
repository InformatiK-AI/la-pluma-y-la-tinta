// Script of the listening page that herramientas/sonidos.mjs builds.
import {
  AMBIENCE,
  AMBIENCE_DETAILS,
  ambienceGain,
  DEFAULT_VOLUMES,
  FIGHT_LEVELS,
  gain,
  MUSIC_DUCK,
  MUSIC_FADE_MS,
  nextDetail,
  pickFile,
  SOUNDS,
} from '../src/reglas/sounds';

const GROUPS = [
  [
    'La mezcla: ambiente, música y efectos juntos',
    [
      ['mix_explore', 'Recorrer la biblioteca: 30 segundos'],
      ['mix_boss', 'La pelea: 24 segundos'],
    ],
  ],
  [
    'El ambiente de la biblioteca hundida',
    [
      ['ambient_all', 'El ambiente solo: 40 segundos, con detalles al azar'],
      ['ambient_drip', 'Una gota con eco'],
      ['ambient_creak', 'Un crujido de madera'],
      ['ambient_paper', 'Papel que se mueve'],
      ['ambient_bubbles', 'Burbujas'],
      ['ambient_moan', 'Un lamento lejano'],
    ],
  ],
  [
    'Música al recorrer la biblioteca',
    [
      ['music_explore', 'Opción A (la puesta en el juego, la que recomiendo)'],
      ['explore_b', 'Opción B: más sombría, de ciudad en ruinas'],
      ['explore_c', 'Opción C: campanas, piedra y bajo profundo'],
      ['explore_old', 'La anterior, para comparar'],
    ],
  ],
  [
    'Música de la pelea',
    [
      ['music_boss', 'Opción A (la puesta en el juego, la que recomiendo)'],
      ['boss_b', 'Opción B: coro y metales, lenta y solemne'],
      ['boss_c', 'Opción C: aparición siniestra'],
      ['boss_d', 'La que escuchaste en el juego, para comparar'],
      ['boss_old', 'La primera, para comparar'],
    ],
  ],
  [
    'Menús',
    [
      ['ui_move', 'Pasar de una opción a otra'],
      ['ui_confirm', 'Elegir una opción'],
      ['ui_back', 'Volver atrás'],
    ],
  ],
  [
    'El ratón',
    [
      ['mouse_step', 'Un paso'],
      ['mouse_jump', 'Saltar'],
      ['mouse_land', 'Caer al suelo'],
      ['mouse_swing', 'Golpe con la pluma'],
      ['mouse_swing_charged', 'Golpe fuerte, cargado de tinta'],
      ['mouse_hurt', 'El ratón recibe daño'],
      ['mouse_defeat', 'El ratón cae derrotado'],
    ],
  ],
  [
    'La tinta y la sala',
    [
      ['puddle_enter', 'Pisar un charco de tinta'],
      ['absorb_start', 'La pluma empieza a absorber'],
      ['absorb_done', 'La pluma queda cargada'],
      ['blot_hit', 'Golpear una mancha dura'],
      ['blot_break', 'La mancha se rompe'],
      ['checkpoint', 'Se enciende el tintero'],
      ['arena_close', 'La sala se cierra detrás de ti'],
    ],
  ],
  [
    'El monstruo',
    [
      ['boss_appear', 'El monstruo aparece'],
      ['boss_warn_1', 'Aviso: va a dar un manotazo'],
      ['boss_warn_2', 'Aviso: va a lanzar una gota de tinta'],
      ['boss_warn_3', 'Aviso: va a lanzar una ola'],
      ['boss_slam', 'Cae el manotazo'],
      ['boss_drop_launch', 'Sale la gota'],
      ['boss_drop_land', 'La gota cae al suelo'],
      ['boss_wave', 'Avanza la ola'],
      ['boss_tired', 'El monstruo se cansa: hora de golpear'],
      ['boss_hurt', 'El monstruo recibe daño'],
      ['boss_block', 'Tu golpe rebota (todavía no está cansado)'],
      ['boss_phase_2', 'El monstruo se enfurece'],
      ['boss_defeat', 'El monstruo cae derrotado'],
    ],
  ],
  ['El final', [['victory', 'Victoria']]],
];

// [seconds, sound]. 'fade' turns the music off as in the silent room.
const MIXES = {
  mix_explore: {
    length: 30,
    music: 'music_explore',
    events: [
      [0.5, 'ui_confirm'],
      ...[2, 2.25, 2.5, 2.75, 3, 3.25].map((t) => [t, 'mouse_step']),
      [3.5, 'mouse_jump'],
      [4.3, 'mouse_land'],
      [5, 'puddle_enter'],
      [6, 'absorb_start'],
      [6.6, 'absorb_done'],
      [7.6, 'mouse_swing'],
      [7.65, 'blot_hit'],
      [8.8, 'mouse_swing_charged'],
      [8.85, 'blot_break'],
      ...[10, 10.25, 10.5, 10.75].map((t) => [t, 'mouse_step']),
      [11.5, 'checkpoint'],
      [26, 'fade'],
      [14.6, 'arena_close'],
      ...[18, 18.25, 18.5, 18.75].map((t) => [t, 'mouse_step']),
      [22, 'mouse_jump'],
      [22.8, 'mouse_land'],
    ],
  },
  mix_boss: {
    length: 24,
    music: 'music_boss',
    events: [
      [0, 'boss_appear'],
      [4.0, 'boss_warn_1'],
      [4.95, 'boss_slam'],
      [5.3, 'boss_tired'],
      [6.1, 'mouse_swing'],
      [6.15, 'boss_hurt'],
      [7.5, 'boss_warn_2'],
      [8.7, 'boss_drop_launch'],
      [9.2, 'boss_drop_land'],
      [9.7, 'boss_block'],
      [11.0, 'boss_warn_3'],
      [11.95, 'boss_wave'],
      [12.1, 'mouse_jump'],
      [12.9, 'mouse_land'],
      [13.5, 'boss_tired'],
      [14.4, 'mouse_swing_charged'],
      [14.45, 'boss_hurt'],
      [15.5, 'boss_phase_2'],
      [17.2, 'mouse_hurt'],
      [18.5, 'cut'],
      [18.5, 'boss_defeat'],
    ],
  },
};

/** The other options for the music: not in the game. */
const EXTRAS = {
  explore_b: { file: 'explorar-b', like: 'music_explore' },
  explore_c: { file: 'explorar-c', like: 'music_explore' },
  explore_old: {
    file: 'antes-musica-explorar',
    like: 'music_explore',
    old: true,
  },
  boss_b: { file: 'pelea-b', like: 'music_boss' },
  boss_c: { file: 'pelea-c', like: 'music_boss' },
  boss_d: { file: 'pelea-d', like: 'music_boss' },
  boss_old: { file: 'antes-musica-pelea', like: 'music_boss', old: true },
};
/** Loop points of the music of the rated version. */
const OLD_LOOPS = { music_explore: 44.461179, music_boss: 44.944444 };
/** Which option the player prefers, by track of the game. */
const PREFERENCES = {
  music_explore: ['music_explore', 'explore_b', 'explore_c', 'explore_old'],
  music_boss: ['music_boss', 'boss_b', 'boss_c', 'boss_old', 'boss_d'],
};
const LETTERS = ['A', 'B', 'C', 'la anterior', 'la que sonaba en el juego'];
const preferred = { music_explore: null, music_boss: null };
/** Sounds that are judged better several times in a row: how many and how far apart. */
const RUNS = { mouse_step: [8, 0.25], ui_move: [4, 0.22] };
const AMBIENT_SECONDS = 40;

/**
 * Effects that changed since the version that was rated, with the volume it had
 * then. The page offers both, to compare.
 */
const CHANGED = {
  ui_move: 0.63,
  mouse_step: 0.49,
  mouse_land: 0.68,
  mouse_swing: 1,
  blot_hit: 1,
  boss_appear: 1,
  boss_warn_1: 0.98,
  boss_warn_2: 0.99,
  boss_warn_3: 1,
  boss_slam: 1,
  boss_drop_launch: 1,
  boss_phase_2: 1,
  boss_defeat: 1,
};

const context = new AudioContext();
const buffers = {};
const last = {};
const volumes = { ...DEFAULT_VOLUMES };
let playing = [];
let current = null;

async function load() {
  for (const [name, url] of Object.entries(globalThis.audioFiles)) {
    const data = await (await fetch(url)).arrayBuffer();
    buffers[name] = await context.decodeAudioData(data);
  }
}

/** Volume node, fade node and duck node in a row, down to the speakers. */
function chain(target, source, value, pan = 0) {
  const node = target.createGain();
  node.gain.value = value;
  const fade = target.createGain();
  const duck = target.createGain();
  source.connect(node).connect(fade).connect(duck);
  if (pan) {
    const side = target.createStereoPanner();
    side.pan.value = pan;
    duck.connect(side).connect(target.destination);
  } else {
    duck.connect(target.destination);
  }
  return { node, fade, duck };
}

/**
 * Puts a sound into a context. Returns its source and volume node, and two more
 * nodes for fades, so that moving a slider does not undo a fade.
 */
function start(target, key, at, before = false) {
  const extra = EXTRAS[key];
  const id = extra?.like ?? key;
  const sound = SOUNDS[id];
  let file = extra?.file;
  if (!file) {
    file = pickFile(id, last[id] ?? null, Math.random);
    last[id] = file;
  }
  // The rated version of a file, when the page carries one.
  const old = before && buffers[`antes-${file}`];
  const source = target.createBufferSource();
  source.buffer = old || buffers[file];
  let offset = 0;
  if (sound.loop) {
    source.loop = true;
    // The options of the page are plain loops; the files of the game carry
    // their loop points.
    if (!extra || extra.old) {
      source.loopStart = sound.loop.start;
      source.loopEnd = extra?.old ? OLD_LOOPS[id] : sound.loop.end;
      offset = sound.loop.start;
    }
  }
  // How much the volume of the rated version differs from that of today.
  const trim = before ? CHANGED[id] / sound.volume : 1;
  const value = gain(id, volumes[sound.channel]) * trim;
  source.start(at, offset);
  const volume = () => gain(id, volumes[sound.channel]) * trim;
  return { file, source, volume, ...chain(target, source, value) };
}

/** The bed of the library, looping. `level` is its part of the full gain. */
function startBed(target, at, level = 1) {
  const { bed } = AMBIENCE;
  const source = target.createBufferSource();
  source.buffer = buffers[bed.files[0]];
  source.loop = true;
  source.loopStart = bed.loop.start;
  source.loopEnd = bed.loop.end;
  source.start(at, bed.loop.start);
  const volume = () => ambienceGain(bed.volume, volumes.sfx) * level;
  return { source, volume, ...chain(target, source, volume()) };
}

function startDetail(target, id, file, at, pan = 0) {
  const source = target.createBufferSource();
  source.buffer = buffers[file];
  source.start(at);
  const volume = () => ambienceGain(AMBIENCE_DETAILS[id].volume, volumes.sfx);
  return { source, volume, ...chain(target, source, volume(), pan) };
}

/** Random details from `at` for `length` seconds, spaced as in the game. */
function scheduleDetails(target, at, length, first) {
  const nodes = [];
  let previous = null;
  let t = first;
  for (;;) {
    const next = nextDetail(previous, Math.random);
    if (t > length - 2) return nodes;
    nodes.push(startDetail(target, next.id, next.file, at + t, next.pan));
    previous = next.file;
    t += next.delayMs / 1000;
  }
}

/** Lowers the music and the bed under a warning of the monster. */
function duckUnder(beds, id, effect, at) {
  if (!MUSIC_DUCK.sounds.includes(id)) return;
  const { level, attackMs, releaseMs } = MUSIC_DUCK;
  const end = at + effect.source.buffer.duration;
  for (const { duck } of beds) {
    // A time constant of a third of the time reaches 95 % in that time.
    duck.gain.setTargetAtTime(level, at, attackMs / 3000);
    duck.gain.setTargetAtTime(1, end, releaseMs / 3000);
  }
}

function scheduleMix(target, mix, at) {
  // The mix uses the option the player marked as preferred, if any.
  const music = start(target, preferred[mix.music] ?? mix.music, at);
  const fight = mix.music === 'music_boss';
  const bed = startBed(target, at, fight ? AMBIENCE.bossBedLevel : 1);
  music.source.stop(at + mix.length);
  bed.source.stop(at + mix.length);
  const details = fight ? [] : scheduleDetails(target, at, mix.length, 1.5);
  const nodes = [music, bed, ...details];
  for (const [time, id] of mix.events) {
    if (id === 'cut' || id === 'fade') {
      const seconds = id === 'cut' ? 0.4 : MUSIC_FADE_MS / 1000;
      music.fade.gain.setValueAtTime(1, at + time);
      music.fade.gain.linearRampToValueAtTime(0, at + time + seconds);
    } else {
      const effect = start(target, id, at + time);
      const part = (fight && FIGHT_LEVELS[id]) || 1;
      if (part !== 1) {
        const whole = effect.volume;
        effect.volume = () => whole() * part;
        effect.node.gain.value = effect.volume();
      }
      nodes.push(effect);
      duckUnder([music, bed], id, effect, at + time);
    }
  }
  return nodes;
}

/** What a button plays. The first node is the one that ends the button. */
function schedule(id, at, before) {
  if (MIXES[id]) return scheduleMix(context, MIXES[id], at);
  if (id === 'ambient_all') {
    const bed = startBed(context, at);
    bed.source.stop(at + AMBIENT_SECONDS);
    return [bed, ...scheduleDetails(context, at, AMBIENT_SECONDS, 0.8)];
  }
  if (AMBIENCE_DETAILS[id]) {
    const { files } = AMBIENCE_DETAILS[id];
    const file = files[(files.indexOf(last[id]) + 1) % files.length];
    last[id] = file;
    return [startDetail(context, id, file, at)];
  }
  const [times, gap] = RUNS[id] ?? [1, 0];
  const nodes = Array.from({ length: times }, (_, i) =>
    start(context, id, at + i * gap, before),
  );
  // In a run the last one ends last.
  return nodes.reverse();
}

function stopAll() {
  for (const { source } of playing) {
    source.onended = null;
    source.stop();
  }
  playing = [];
  current?.classList.remove('on');
  current = null;
}

function play(id, button, before = false) {
  const again = current === button;
  const long =
    MIXES[id] || id === 'ambient_all' || playing.some((p) => p.source.loop);
  stopAll();
  context.resume();
  // A second press stops what is long.
  if (again && long) return;
  playing = schedule(id, context.currentTime + 0.05, before);
  current = button;
  button.classList.add('on');
  // stopAll() removes this handler, so an old sound cannot stop a new one.
  playing[0].source.onended = stopAll;
}

const answer = document.querySelector('#answer');
const ratings = new Map();

function writeAnswer() {
  const lines = ['Calificación de los sonidos, tercera versión (1 a 5)'];
  for (const [track, label] of [
    ['music_explore', 'Música al recorrer'],
    ['music_boss', 'Música de la pelea'],
  ]) {
    const choice = PREFERENCES[track].indexOf(preferred[track]);
    lines.push(`${label}: prefiero ${LETTERS[choice] ?? 'sin elegir'}`);
  }
  for (const [, items] of GROUPS) {
    for (const [id, name] of items) {
      const { score, note } = ratings.get(id);
      if (!score && !note) continue;
      lines.push(
        `- ${name} (${id}): ${score || 'sin nota'}${note && `. ${note}`}`,
      );
    }
  }
  const general = document.querySelector('#general').value.trim();
  if (general) lines.push(`Comentario general: ${general}`);
  answer.value = lines.join('\n');
}

for (const [title, items] of GROUPS) {
  const heading = document.createElement('h2');
  heading.textContent = title;
  document.querySelector('#list').append(heading);
  for (const [id, name] of items) {
    const rating = { score: '', note: '' };
    ratings.set(id, rating);
    const row = document.createElement('div');
    const changed = id in CHANGED || !(id in SOUNDS) || id.startsWith('music_');
    const isNew = changed && !id.endsWith('_old');
    const track = Object.keys(PREFERENCES).find((key) =>
      PREFERENCES[key].includes(id),
    );
    row.className = changed ? 'sound changed' : 'sound';
    row.innerHTML = `<div class="play"><button type="button" data-id="${id}" disabled>Escuchar</button>${
      id in CHANGED
        ? `<button type="button" class="before" data-id="${id}" disabled>Antes</button>`
        : ''
    }</div>
      <div><b>${name}</b>${isNew ? ' <span class="tag">Cambiado</span>' : ''}${
        track
          ? `<div><label><input type="radio" name="pref-${track}" data-pref="${track}" value="${id}"> Prefiero esta</label></div>`
          : ''
      }<div class="rate">${[1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<label><input type="radio" name="${id}" value="${n}"> ${n}</label>`,
        )
        .join('')}</div>
      <input type="text" placeholder="Qué cambiarías (opcional)" aria-label="Comentario sobre ${name}"></div>`;
    for (const button of row.querySelectorAll('button')) {
      const before = button.classList.contains('before');
      button.addEventListener('click', () => play(id, button, before));
    }
    row.addEventListener('input', (event) => {
      const { type, value, dataset } = event.target;
      if (dataset.pref) {
        preferred[dataset.pref] = value;
        writeAnswer();
        return;
      }
      rating[type === 'radio' ? 'score' : 'note'] = value.trim();
      writeAnswer();
    });
    document.querySelector('#list').append(row);
  }
}

for (const channel of ['music', 'sfx']) {
  const slider = document.querySelector(`#${channel}`);
  const value = document.querySelector(`#${channel}-value`);
  slider.value = String(volumes[channel]);
  value.textContent = slider.value;
  slider.addEventListener('input', () => {
    volumes[channel] = Number(slider.value);
    value.textContent = slider.value;
    for (const { node, volume } of playing) node.gain.value = volume();
  });
}

document.querySelector('#only').addEventListener('change', (event) => {
  document.body.classList.toggle('only-changed', event.target.checked);
});
document.querySelector('#stop').addEventListener('click', stopAll);
document.querySelector('#general').addEventListener('input', writeAnswer);
document.querySelector('#copy').addEventListener('click', async () => {
  const done = document.querySelector('#copied');
  try {
    await navigator.clipboard.writeText(answer.value);
    done.textContent = 'Copiado.';
  } catch {
    answer.select();
    done.textContent = 'Presiona Ctrl+C para copiar el texto seleccionado.';
  }
});
writeAnswer();

load().then(
  () => {
    for (const button of document.querySelectorAll('button[data-id]')) {
      button.disabled = false;
    }
    document.querySelector('#status').textContent = 'Listo.';
    // For the automatic check of this page.
    globalThis.soundPage = { buffers, MIXES, scheduleMix, volumes };
  },
  (error) => {
    document.querySelector('#status').textContent =
      `No se pudo preparar el sonido: ${error.message}`;
    throw error;
  },
);
