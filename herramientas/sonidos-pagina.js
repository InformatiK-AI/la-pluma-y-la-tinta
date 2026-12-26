// Script of the listening page that herramientas/sonidos.mjs builds.
import {
  DEFAULT_VOLUMES,
  gain,
  MUSIC_FADE_MS,
  pickFile,
  SOUNDS,
} from '../src/reglas/sounds';

const GROUPS = [
  [
    'La mezcla (música con efectos encima)',
    [
      ['mix_explore', 'Recorrer la biblioteca: 18 segundos'],
      ['mix_boss', 'La pelea: 24 segundos'],
    ],
  ],
  [
    'Música',
    [
      ['music_explore', 'Al recorrer la biblioteca, opción A (la del juego)'],
      ['other_explore', 'Al recorrer la biblioteca, opción B'],
      ['music_boss', 'La pelea, opción A (la del juego)'],
      ['other_boss', 'La pelea, opción B'],
    ],
  ],
  [
    'Si el juego no puede pesar más (así de mal se oiría)',
    [
      ['small_explore', 'Música al recorrer, muy comprimida'],
      ['small_boss', 'Música de la pelea, muy comprimida'],
      ['small_appear', 'El monstruo aparece, muy comprimido'],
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
    length: 17.5,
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
      [13, 'fade'],
      [14.6, 'arena_close'],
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

// Buttons that are not events of the game: the other options and small files.
const EXTRAS = {
  other_explore: { file: 'explorar-b', like: 'music_explore', loops: true },
  other_boss: { file: 'pelea-b', like: 'music_boss', loops: true },
  small_explore: {
    file: 'minimo-musica-explorar',
    like: 'music_explore',
    loops: true,
  },
  small_boss: { file: 'minimo-musica-pelea', like: 'music_boss', loops: true },
  small_appear: { file: 'minimo-monstruo-aparece', like: 'boss_appear' },
};
/** Sounds that are judged better several times in a row: how many and how far apart. */
const RUNS = { mouse_step: [8, 0.25], ui_move: [4, 0.22] };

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

/**
 * Puts a sound into a context. Returns its source and volume node, and a
 * second node for fades, so that moving a slider does not undo a fade.
 */
function start(target, key, at) {
  const extra = EXTRAS[key];
  const id = extra?.like ?? key;
  const sound = SOUNDS[id];
  let file = extra?.file;
  if (!file) {
    file = pickFile(id, last[id] ?? null, Math.random);
    last[id] = file;
  }
  const source = target.createBufferSource();
  source.buffer = buffers[file];
  let offset = 0;
  if (extra ? extra.loops : sound.loop) {
    source.loop = true;
    // The options of the page are plain loops; the files of the game carry
    // their loop points.
    if (!extra || file.startsWith('minimo-')) {
      source.loopStart = sound.loop.start;
      source.loopEnd = sound.loop.end;
      offset = sound.loop.start;
    }
  }
  const node = target.createGain();
  node.gain.value = gain(id, volumes[sound.channel]);
  const fade = target.createGain();
  source.connect(node).connect(fade).connect(target.destination);
  source.start(at, offset);
  return { id, file, source, node, fade };
}

function scheduleMix(target, mix, at) {
  const music = start(target, mix.music, at);
  music.source.stop(at + mix.length);
  const nodes = [music];
  for (const [time, id] of mix.events) {
    if (id === 'cut') {
      music.fade.gain.setValueAtTime(1, at + time);
      music.fade.gain.linearRampToValueAtTime(0, at + time + 0.4);
    } else if (id === 'fade') {
      music.fade.gain.setValueAtTime(1, at + time);
      music.fade.gain.linearRampToValueAtTime(
        0,
        at + time + MUSIC_FADE_MS / 1000,
      );
    } else {
      nodes.push(start(target, id, at + time));
    }
  }
  return nodes;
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

function play(id, button) {
  const again = current === button;
  const looping = playing[0]?.source.loop || MIXES[id];
  stopAll();
  context.resume();
  // A second press stops what is looping.
  if (again && looping) return;
  const mix = MIXES[id];
  const now = context.currentTime + 0.05;
  const [times, gap] = RUNS[id] ?? [1, 0];
  playing = mix
    ? scheduleMix(context, mix, now)
    : Array.from({ length: times }, (_, i) =>
        start(context, id, now + i * gap),
      );
  current = button;
  button.classList.add('on');
  // The music of a mix is first and ends last; in a run the last one does.
  // stopAll() removes this handler, so an old sound cannot stop a new one.
  playing[mix ? 0 : playing.length - 1].source.onended = stopAll;
}

const answer = document.querySelector('#answer');
const ratings = new Map();

function writeAnswer() {
  const lines = ['Calificación de los sonidos, segunda versión (1 a 5)'];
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
    row.className = 'sound';
    row.innerHTML = `<button type="button" data-id="${id}" disabled>Escuchar</button>
      <div><b>${name}</b><div class="rate">${[1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<label><input type="radio" name="${id}" value="${n}"> ${n}</label>`,
        )
        .join('')}</div>
      <input type="text" placeholder="Qué cambiarías (opcional)" aria-label="Comentario sobre ${name}"></div>`;
    const button = row.querySelector('button');
    button.addEventListener('click', () => play(id, button));
    row.addEventListener('input', (event) => {
      const { type, value } = event.target;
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
    for (const { id, node } of playing) {
      if (SOUNDS[id].channel === channel) {
        node.gain.value = gain(id, volumes[channel]);
      }
    }
  });
}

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
