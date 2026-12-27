// The recipe of every effect: layers of recordings, one shared room, and as
// many variants as the sound repeats often.
import {
  bell,
  fade,
  frames,
  harmonics,
  highpass,
  limit,
  lowpass,
  mix,
  momentary,
  normalize,
  pitch,
  presence,
  reverb,
  reverse,
  scale,
  slice,
  trim,
} from './dsp.mjs';
import { load } from './fuentes.mjs';
import {
  anvil,
  bassDrum,
  brakeDrum,
  gong,
  note,
  swell,
  timpani,
  tone,
  victory,
} from './orquesta.mjs';

/** Peak of every effect file. The table of sounds.ts sets how loud it plays. */
export const EFFECT_PEAK = 0.84;

/** A recording, ready to layer: cut to its sound and at full level. */
function s(ref, o = {}) {
  let b = normalize(trim(load(ref), o.open ?? 0.04));
  if (o.st) b = pitch(b, o.st);
  if (o.from !== undefined || o.to !== undefined)
    b = slice(b, o.from ?? 0, o.to);
  if (o.hp) b = highpass(b, o.hp);
  if (o.lp) b = lowpass(b, o.lp);
  if (o.rev) b = reverse(b);
  return fade(b, o.in ?? 0.001, o.out ?? 0.03);
}

/** An orchestra recording, ready to layer. */
function o(buf, opts = {}) {
  let b = normalize(buf);
  if (opts.to !== undefined) b = slice(b, 0, opts.to);
  if (opts.lp) b = lowpass(b, opts.lp);
  if (opts.rev) b = reverse(b);
  return fade(b, opts.in ?? 0.001, opts.out ?? 0.08);
}

/**
 * Puts the layers [buffer, start, gain] into the room, evens out the level and
 * sets the peak. `max` cuts the sound to a longest length in seconds.
 */
function make(
  layers,
  { wet = 0.16, tail = 0.5, max, drive = 1.6, out, mid = 0 } = {},
) {
  let b = highpass(mix(layers, { channels: 1 }), 35);
  if (mid) b = presence(b, mid);
  b = reverb(normalize(b), wet, tail);
  b = trim(b, 0.012, 0.006);
  if (max && b[0].length > max * 48000) b = slice(b, 0, max);
  // A little presence, so that the dark room does not swallow the detail.
  b = bell(bell(b, 3200, 4, 0.7), 7000, 3, 0.7);
  b = limit(normalize(b), 1, drive);
  return normalize(
    fade(b, 0.001, out ?? Math.min(0.12, b[0].length / 48000 / 3)),
    EFFECT_PEAK,
  );
}

/** Loudest 100 ms of a sound, as an RMS value. */
function punch(buf) {
  const size = frames(0.1);
  // Weighted roughly as the ear hears it.
  const ear = bell(highpass(buf, 120), 3000, 4, 0.7);
  let best = 0;
  for (let at = 0; at < ear[0].length; at += size / 4) {
    let sum = 0;
    for (let i = at; i < at + size; i++) sum += (ear[0][i] ?? 0) ** 2;
    best = Math.max(best, sum / size);
  }
  return Math.sqrt(best);
}

/** Makes the variants of a sound equally loud, so that none sticks out. */
export function level(variants) {
  const levels = variants.map(punch).sort((a, b) => a - b);
  const target = levels[Math.floor(levels.length / 2)];
  return variants.map((buf) => {
    const g = target / punch(buf);
    return g > 1 ? limit(buf, EFFECT_PEAK, g) : scale(buf, g);
  });
}

/** Like `level`, by loudness: for sounds where a few dB apart are heard. */
function matched(variants) {
  const levels = variants.map(momentary);
  const target = [...levels].sort((a, b) => a - b)[
    Math.floor(levels.length / 2)
  ];
  return variants.map((buf, i) => {
    let b = buf;
    // The limiter gives back less than the gain asked for: it takes rounds.
    for (let round = 0; round < 8; round++) {
      const g = 10 ** ((target - (round ? momentary(b) : levels[i])) / 20);
      b = g > 1 ? limit(b, EFFECT_PEAK, g) : scale(b, g);
    }
    return b;
  });
}

/** A voice with something else under it: lower copies and audible harmonics. */
function demon(buf, down = -7) {
  const low = pitch(buf, down);
  const deeper = pitch(buf, down - 7);
  const b = mix([
    [buf, 0, 1],
    [low, 0.018, 0.75],
    [deeper, 0.035, 0.5],
  ]);
  return normalize(bell(harmonics(normalize(b), 0.55), 2200, 3, 0.8));
}

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const pick = (list, i) => list[i % list.length];

const RPG = (name) => `rpg:RPG Sound Pack/${name}.wav`;
const RD = (name) => `rpg80:${name}.ogg`;
const C1 = (name) => `creature1:${name}.ogg`;
const C2 = (name) => `creature2:${name}.ogg`;
const BR = (name) => `breaking:bfh1_${name}.ogg`;
const S2 = (name) => `sfx2:sfx100v2_${name}.ogg`;
const W = (name) => `water:${name}.ogg`;
const MUD = (name) => `mud:${name}.ogg`;
const SW = (n) => `swishes:swishes/swish-${n}.wav`;
const BOOK = (n) => `books:book_flip.${n}.ogg`;
const PAPER = (name) => `paper:WAV/Paper ${name}.wav`;
const GHOST = (n) => `ghosts:qubodup-GhostMoans/wav/qubodup-GhostMoan0${n}.wav`;
const BELLS = 'vsco:Percussion/BellTree_Stroke2_v1_Sum.wav';
const GLOCK = (n) => `vsco:Percussion/Glock/glock_medium_${n}.wav`;

/** A held brass note that rises for `rise` seconds and stops short. */
const horns = (name, n, length, rise) =>
  o(tone(name, note(n), length, 0.08), { in: rise, out: 0.08 });

const harp = (n, length = 0.7) => o(tone('harp', note(n), length, 0.35));
const STEPS = [
  S2('footstep_wood_01'),
  S2('footstep_wood_02'),
  S2('footstep_wood_03'),
  S2('footstep_wood_04'),
  BR('wood_hit_01'),
];

export const EFFECTS = {
  'menu-mover': () =>
    matched(
      range(2, (i) =>
        make(
          [
            [s(BOOK(pick([8, 4], i)), { to: 0.09, out: 0.05 }), 0, 0.7],
            [s(S2('wood_hit_01'), { st: 7 + i * 2, to: 0.08 }), 0.004, 0.6],
            [harp(pick(['D5', 'E5'], i), 0.05), 0.004, 0.5],
          ],
          { wet: 0.1, tail: 0.2, max: 0.24, drive: 1.8 },
        ),
      ),
    ),
  'menu-elegir': () => [
    make(
      [
        [s(BOOK(5), { to: 0.3, out: 0.12 }), 0, 0.8],
        [harp('D4'), 0.02, 0.8],
        [harp('A4'), 0.09, 0.7],
      ],
      { wet: 0.22, tail: 0.5, max: 0.8, out: 0.3 },
    ),
  ],
  'menu-volver': () => [
    make(
      [
        [s(PAPER('Sound - 1'), { to: 0.2, out: 0.1 }), 0, 0.5],
        [harp('A3'), 0.01, 0.8],
        [harp('D3'), 0.09, 0.8],
      ],
      { wet: 0.2, tail: 0.4, max: 0.7, out: 0.3 },
    ),
  ],

  'raton-paso': () =>
    matched(
      range(5, (i) =>
        make(
          [
            [s(STEPS[i], { st: 3 + (i % 3), hp: 120 }), 0, 0.9],
            [
              s(RPG('inventory/cloth'), {
                from: 0.02 * i,
                to: 0.02 * i + 0.09,
                out: 0.05,
              }),
              0.006,
              0.24,
            ],
            [
              s(PAPER('Sound - 4'), {
                from: 0.3 + i * 0.37,
                to: 0.37 + i * 0.37,
                hp: 900,
                in: 0.01,
              }),
              0.012,
              0.34,
            ],
          ],
          { wet: 0.1, tail: 0.14, max: 0.24, drive: 2.2, mid: 0.2 },
        ),
      ),
    ),
  'raton-salto': () =>
    range(3, (i) =>
      make(
        [
          [s(pick(STEPS, i + 2), { st: 4 }), 0, 0.6],
          [
            s(RPG('inventory/cloth'), { st: 3 + i, to: 0.2, out: 0.1 }),
            0.01,
            0.55,
          ],
          [s(SW(pick([10, 11, 13], i)), { st: -3 }), 0.035, 0.7],
        ],
        { wet: 0.1, tail: 0.2, max: 0.36 },
      ),
    ),
  'raton-caida': () =>
    matched(
      range(3, (i) =>
        make(
          [
            [s(pick(STEPS, i), { st: -2 }), 0, 1],
            // The knock of the wood, which small speakers do play.
            [
              s(S2('wood_hit_01'), { st: 2 - i, to: 0.12, hp: 300 }),
              0.003,
              i ? 0.45 : 0.8,
            ],
            [
              s(BR(pick(['wood_hit_02', 'wood_hit_03', 'hit_07'], i)), {
                to: 0.22,
              }),
              0.006,
              0.6,
            ],
            [
              s(RPG('inventory/cloth-heavy'), { to: 0.18, out: 0.1 }),
              0.012,
              0.35,
            ],
          ],
          { wet: 0.13, tail: 0.3, max: 0.42, mid: 0.7 },
        ),
      ),
    ),
  'raton-golpe': () =>
    matched(
      range(3, (i) =>
        make(
          [
            [s(SW(pick([2, 6, 8], i)), { st: 5 + i }), 0, 0.6],
            [
              s(RPG(`battle/${pick(['swing', 'swing2', 'swing3'], i)}`), {
                st: 3,
              }),
              0.004,
              0.7,
            ],
            // The nib cutting the air.
            [
              s(RPG(`battle/sword-unsheathe${pick(['', '2', '3'], i)}`), {
                st: -2,
                to: 0.2,
                in: 0.02,
                out: 0.12,
              }),
              0.02,
              0.16,
            ],
            [
              s(BOOK(pick([4, 6, 8], i)), { to: 0.2, hp: 1500, out: 0.1 }),
              0.015,
              0.75,
            ],
            [
              s(W(pick(['slime_12', 'slime_14', 'slime_02'], i)), {
                to: 0.16,
                out: 0.08,
              }),
              0.04,
              0.34,
            ],
            // Drops of ink flung from the nib.
            [
              s(W(pick(['bubble_02', 'bubble_03', 'bubble_01'], i)), {
                st: 9 - i * 2,
                to: 0.07,
                out: 0.04,
              }),
              0.13 + i * 0.012,
              0.2,
            ],
          ],
          { wet: 0.12, tail: 0.25, max: 0.4, drive: 2.6 },
        ),
      ),
    ),
  'raton-golpe-cargado': () =>
    range(2, (i) =>
      make(
        [
          [
            s(W(pick(['splash_02', 'splash_11'], i)), {
              to: 0.22,
              rev: true,
              in: 0.15,
              out: 0.005,
            }),
            0,
            0.45,
          ],
          [s(SW(pick([7, 9], i)), { st: -6 }), 0.14, 0.8],
          [
            s(RPG(`battle/${pick(['swing', 'swing3'], i)}`), { st: -4 }),
            0.15,
            0.8,
          ],
          [
            s(RPG(`battle/sword-unsheathe${pick(['2', ''], i)}`), {
              st: -5,
              in: 0.03,
              out: 0.2,
            }),
            0.2,
            0.22,
          ],
          [s(W(pick(['splash_08', 'splash_15'], i))), 0.2, 0.5],
          [
            s(RD(pick(['spell_01', 'spell_02'], i)), { to: 0.4, out: 0.2 }),
            0.18,
            0.4,
          ],
          [o(bassDrum(), { to: 0.4, out: 0.2 }), 0.2, 0.55],
        ],
        { wet: 0.18, tail: 0.5, max: 0.95 },
      ),
    ),
  'raton-dano': () =>
    range(3, (i) =>
      make(
        [
          [
            s(C1(pick(['hurt_02', 'hurt_01', 'cute_03'], i)), {
              st: pick([4, 7, 2], i),
              to: 0.3,
              out: 0.08,
            }),
            0.015,
            0.75,
          ],
          [
            s(BR(pick(['hit_07', 'hit_02', 'hit_06'], i)), {
              to: 0.25,
              out: 0.1,
            }),
            0,
            0.9,
          ],
          [s(MUD(pick(['mud_06', 'mud_08', 'mud_05'], i))), 0.01, 0.45],
        ],
        { wet: 0.13, tail: 0.3, max: 0.5 },
      ),
    ),
  'raton-derrota': () => [
    make(
      [
        [s(C1('cute_03'), { st: 1 }), 0, 0.65],
        [s(C1('hurt_02'), { st: 1 }), 0.3, 0.5],
        [o(tone('cello', note('F3'), 0.3, 0.1)), 0.2, 0.55],
        [o(tone('cello', note('E3'), 0.3, 0.1)), 0.55, 0.55],
        [o(tone('cello', note('D3'), 0.7, 0.4)), 0.9, 0.65],
        [s(RPG('inventory/cloth-heavy'), { st: -3 }), 0.62, 0.6],
        [s(BR('wood_hit_02'), { st: -4 }), 0.7, 0.9],
        [s(PAPER('Sound - 3'), { out: 0.25 }), 0.75, 0.4],
      ],
      { wet: 0.25, tail: 0.6, max: 2.1, out: 0.4 },
    ),
  ],

  charco: () => [
    make(
      [
        [s(W('splash_10'), { st: -3 }), 0, 1],
        [s(MUD('mud_03'), { to: 0.4, out: 0.15 }), 0.015, 0.7],
        [s(W('slime_15'), { st: -2 }), 0.07, 0.4],
      ],
      { wet: 0.16, tail: 0.35, max: 0.65 },
    ),
  ],
  'absorber-inicio': () => [
    make(
      [
        [s(W('slime_09'), { rev: true, in: 0.1, out: 0.02 }), 0.02, 0.7],
        [s(W('bubble_01'), { st: -4, in: 0.05 }), 0.05, 0.75],
        [
          s(W('splash_11'), {
            to: 0.55,
            rev: true,
            lp: 3500,
            in: 0.3,
            out: 0.02,
          }),
          0.04,
          0.55,
        ],
        [s(W('bubble_02'), { st: 2 }), 0.33, 0.6],
        [s(W('bubble_02'), { st: 7 }), 0.45, 0.6],
      ],
      { wet: 0.14, tail: 0.2, max: 0.66, out: 0.05 },
    ),
  ],
  'absorber-listo': () => [
    make(
      [
        [s(W('bubble_03'), { st: -2, to: 0.2 }), 0, 0.55],
        [harp('D4'), 0.06, 0.55],
        [harp('A4'), 0.13, 0.55],
        [harp('D5'), 0.2, 0.55],
        [o(load(GLOCK('G5')), { to: 0.9, out: 0.5 }), 0.22, 0.35],
      ],
      { wet: 0.28, tail: 0.6, max: 1.2, out: 0.5 },
    ),
  ],
  'mancha-golpe': () =>
    matched(
      range(3, (i) =>
        make(
          [
            [
              s(MUD(pick(['mud_02', 'mud_05', 'mud_04'], i)), {
                to: 0.3,
                out: 0.1,
              }),
              0,
              0.9,
            ],
            [
              s(BR(pick(['hit_07', 'wood_hit_02', 'hit_02'], i)), {
                to: 0.25,
                out: 0.1,
              }),
              0,
              0.85,
            ],
            [s(W(pick(['slime_13', 'slime_04', 'slime_06'], i))), 0.025, 0.4],
          ],
          { wet: 0.14, tail: 0.3, max: 0.45, drive: 2, mid: 0.25 },
        ),
      ),
    ),
  'mancha-rota': () => [
    make(
      [
        [o(bassDrum(), { to: 0.5, out: 0.3 }), 0, 0.6],
        [s(BR('rock_breaking_02'), { st: -3 }), 0, 0.55],
        [s(MUD('mud_01'), { st: -4 }), 0, 1],
        [s(W('splash_11'), { st: -3 }), 0.04, 0.7],
        [s(W('slime_09')), 0.2, 0.45],
        [s(W('slime_02')), 0.36, 0.3],
        [s(W('splash_06')), 0.42, 0.25],
      ],
      { wet: 0.2, tail: 0.6, max: 1.3 },
    ),
  ],
  tintero: () => [
    make(
      [
        [
          s(RD('spell_fire_04'), { to: 1.1, lp: 5000, in: 0.05, out: 0.6 }),
          0,
          0.4,
        ],
        [harp('D3', 1.6), 0.05, 0.7],
        [harp('A3', 1.5), 0.2, 0.65],
        [harp('D4', 1.4), 0.35, 0.65],
        [harp('F#4', 1.3), 0.5, 0.65],
        [harp('A4', 1.2), 0.65, 0.6],
        [o(load(BELLS), { to: 1.2, out: 0.7 }), 0.62, 0.16],
      ],
      { wet: 0.3, tail: 0.8, max: 2.4, out: 0.8 },
    ),
  ],
  'sala-cierra': () => [
    make(
      [
        [s(S2('door_03'), { st: -7 }), 0, 0.55],
        [s(RD('chain_03'), { st: -5 }), 0.02, 0.4],
        [o(bassDrum()), 0.3, 1],
        [o(gong(), { to: 1.8, out: 1 }), 0.3, 0.4],
        [s(S2('metal_hit_01'), { st: -9 }), 0.3, 0.6],
        [s(BR('wood_hit_02'), { st: -6 }), 0.31, 0.7],
        [s(BR('rock_falling_02'), { st: -4 }), 0.42, 0.35],
      ],
      { wet: 0.34, tail: 1, max: 2.6, out: 0.9 },
    ),
  ],

  'monstruo-aparece': () => [
    make(
      [
        [
          s(GHOST(2), { from: 0.3, to: 1.5, rev: true, in: 0.6, out: 0.02 }),
          0,
          0.55,
        ],
        [o(swell(), { to: 1.2, in: 0.5, out: 0.05 }), 0, 0.3],
        [
          demon(s('roar', { from: 0.15, to: 2.1, st: -2, out: 0.4 }), -5),
          1.05,
          1,
        ],
        [demon(s(C2('roar_05'), { st: -5 })), 1.1, 0.75],
        [demon(s(RPG('NPC/giant/giant2'), { st: -6 })), 1.5, 0.45],
        [o(bassDrum()), 1.05, 0.7],
        [o(gong(), { to: 2.2, out: 1.2 }), 1.05, 0.3],
        [s(W('slime_10'), { st: -7 }), 0.9, 0.4],
      ],
      { wet: 0.3, tail: 1, max: 3.6, drive: 2.8, out: 0.9, mid: 0.7 },
    ),
  ],
  // Three warnings that differ in material, rhythm and length.
  'aviso-manotazo': () => [
    make(
      [
        [o(gong(), { to: 0.85, rev: false, in: 0.7, out: 0.05 }), 0, 0.3],
        [
          demon(
            s(C1('monster_07'), { from: 0.25, to: 1.2, st: -2, in: 0.35 }),
            -5,
          ),
          0.04,
          0.9,
        ],
        [
          s(RPG('NPC/giant/giant4'), { st: -7, rev: true, in: 0.3, out: 0.01 }),
          0.1,
          0.8,
        ],
        [s(BR('wood_breaking_04'), { st: -9 }), 0.5, 0.5],
        [o(timpani(note('D2')), { to: 0.3 }), 0.6, 0.7],
        // Two trombones a semitone apart swell until the blow.
        [horns('trombone', 'D3', 0.8, 0.6), 0.02, 0.75],
        [horns('trombone', 'Eb3', 0.8, 0.6), 0.02, 0.6],
        [s(BR('wood_breaking_04'), { st: -2, hp: 700, to: 0.3 }), 0.56, 0.5],
      ],
      { wet: 0.16, tail: 0.3, max: 0.88, drive: 3.2, out: 0.08, mid: 0.55 },
    ),
  ],
  'aviso-gota': () => [
    make(
      [
        [s(W('bubble_02'), { st: -6 }), 0, 0.8],
        [s(W('bubble_01'), { st: -3, to: 0.3 }), 0.2, 0.85],
        [s(W('bubble_02'), { st: 0 }), 0.4, 0.85],
        [s(W('bubble_02'), { st: 3 }), 0.56, 0.9],
        [s(W('bubble_02'), { st: 6 }), 0.69, 0.95],
        [s(W('bubble_02'), { st: 9 }), 0.8, 1],
        [s(W('slime_09'), { rev: true, st: 3, in: 0.2, out: 0.02 }), 0.62, 0.8],
        [s(C2('monster_09'), { st: -3, rev: true, in: 0.2 }), 0.66, 0.6],
        [s(C1('burble_01'), { st: -5, to: 0.8, out: 0.2 }), 0, 0.35],
      ],
      { wet: 0.14, tail: 0.25, max: 1.17, drive: 3, out: 0.08 },
    ),
  ],
  'aviso-ola': () => [
    make(
      [
        [o(timpani(note('A2')), { to: 0.2 }), 0, 0.7],
        [o(timpani(note('A2'), 1), { to: 0.2 }), 0.17, 0.75],
        [o(anvil(), { to: 0.3, out: 0.15 }), 0.34, 0.35],
        [o(timpani(note('D3')), { to: 0.3 }), 0.34, 0.85],
        [
          s(W('splash_07'), {
            from: 0,
            to: 0.7,
            rev: true,
            hp: 900,
            in: 0.3,
            out: 0.02,
          }),
          0.02,
          1.2,
        ],
        [s(GHOST(5), { to: 0.5, st: 7, rev: true, in: 0.2 }), 0.2, 0.4],
        // Each of the three blows has a horn, and the last one is higher.
        [horns('horn', 'A3', 0.14, 0.01), 0, 0.6],
        [horns('horn', 'A3', 0.14, 0.01), 0.17, 0.65],
        [horns('horn', 'D4', 0.36, 0.01), 0.34, 0.85],
        [o(brakeDrum(), { to: 0.3, out: 0.2 }), 0.34, 0.3],
      ],
      { wet: 0.14, tail: 0.2, max: 0.73, drive: 3, out: 0.06, mid: 0.4 },
    ),
  ],
  manotazo: () =>
    range(2, (i) =>
      make(
        [
          [o(bassDrum()), 0, 1],
          [s(BR(pick(['hit_02', 'wood_hit_03'], i)), { st: -5 }), 0, 0.85],
          [
            s(BR(pick(['rock_breaking_01', 'rock_breaking_03'], i)), {
              st: -4,
              to: 0.6,
              out: 0.3,
            }),
            0.01,
            0.5,
          ],
          [s(MUD(pick(['mud_03', 'mud_01'], i)), { st: -5 }), 0.012, 0.7],
          [s(BR('wood_breaking_03'), { st: -7 }), 0.02, 0.35],
          [s(BR('wood_breaking_04'), { hp: 800, to: 0.25 }), 0.004, 0.45],
        ],
        { wet: 0.22, tail: 0.7, max: 1.2, drive: 2.4, mid: 0.5 },
      ),
    ),
  'gota-sale': () => [
    make(
      [
        [s(C1(pick(['spit_01'], 0)), { st: -7 }), 0, 0.9],
        [s(W('slime_06'), { st: -5 }), 0.02, 0.7],
        [s(SW(5), { st: -8 }), 0.04, 0.8],
        [s(W('bubble_03'), { st: -7 }), 0.06, 0.4],
      ],
      { wet: 0.18, tail: 0.35, max: 0.7, drive: 2.8, mid: 0.4 },
    ),
  ],
  'gota-cae': () =>
    range(2, (i) =>
      make(
        [
          [s(W(pick(['splash_02', 'splash_11'], i)), { st: -4 }), 0, 0.9],
          [s(MUD(pick(['mud_02', 'mud_04'], i)), { st: -3 }), 0, 0.8],
          [s(S2('wood_hit_01'), { st: -5 }), 0, 0.7],
          [s(W('slime_02'), { st: -2 }), 0.14, 0.35],
        ],
        { wet: 0.2, tail: 0.45, max: 0.9 },
      ),
    ),
  ola: () => [
    make(
      [
        [s(W('splash_04'), { st: -7 }), 0, 0.9],
        [s('water:loop_water_03.ogg', { to: 1.3, in: 0.25, out: 0.5 }), 0, 0.8],
        [s(W('splash_07'), { st: -5, in: 0.2 }), 0.15, 0.65],
        [
          o(
            load('vsco:Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum.wav'),
            { to: 1.2, in: 0.2, out: 0.5 },
          ),
          0,
          0.55,
        ],
        [demon(s(RPG('NPC/giant/giant5'), { st: -5 })), 0.05, 0.35],
      ],
      { wet: 0.2, tail: 0.5, max: 1.6, out: 0.5 },
    ),
  ],
  cansado: () => [
    make(
      [
        [
          demon(s(RPG('NPC/giant/giant3'), { st: -3, in: 0.08, out: 0.2 }), -4),
          0,
          0.75,
        ],
        [o(tone('bassoon', note('D2'), 0.35, 0.1)), 0.05, 0.5],
        [o(tone('bassoon', note('C#2'), 0.45, 0.25)), 0.4, 0.55],
        [s(C1('breath'), { st: -7 }), 0.2, 0.3],
        [o(load(GLOCK('G5')), { to: 0.7, out: 0.4 }), 0.72, 0.4],
        [o(load(GLOCK('C6')), { to: 0.8, out: 0.5 }), 0.84, 0.4],
      ],
      { wet: 0.24, tail: 0.5, max: 1.7, out: 0.5 },
    ),
  ],
  'monstruo-herido': () =>
    range(3, (i) =>
      make(
        [
          [
            demon(
              s(
                RPG(
                  `NPC/gutteral beast/${pick(['mnstr9', 'mnstr11', 'mnstr5'], i)}`,
                ),
                { st: pick([-4, -5, -3], i), to: 0.7, out: 0.15 },
              ),
              -6,
            ),
            0.02,
            1,
          ],
          [
            s(MUD(pick(['mud_05', 'mud_02', 'mud_09'], i)), { st: -3 }),
            0,
            0.55,
          ],
          [
            s(BR(pick(['hit_02', 'hit_07', 'wood_hit_03'], i)), {
              to: 0.25,
              out: 0.1,
            }),
            0,
            0.55,
          ],
        ],
        { wet: 0.2, tail: 0.4, max: 0.95, drive: 2 },
      ),
    ),
  rebote: () =>
    range(2, (i) =>
      make(
        [
          [o(brakeDrum(), { to: 0.45, out: 0.25 }), 0, 0.65],
          [o(anvil(), { to: 0.5, out: 0.3 }), 0.004, i ? 0.3 : 0.4],
          [s(S2('wood_hit_01'), { st: -3 + i * 3 }), 0, 0.9],
          [s(C1('grunt_02'), { st: -6 - i, to: 0.3 }), 0.06, 0.35],
        ],
        { wet: 0.14, tail: 0.25, max: 0.6 },
      ),
    ),
  'monstruo-fase-2': () => [
    make(
      [
        [
          s(GHOST(3), { from: 0.5, to: 1.4, rev: true, in: 0.4, out: 0.02 }),
          0,
          0.5,
        ],
        [demon(s(C2('roar_06'), { st: -4 })), 0.6, 1],
        [demon(s(C2('monster_20'), { st: -5 })), 0.9, 0.8],
        [demon(s(RPG('NPC/ogre/ogre2'), { st: -6 })), 1.5, 0.6],
        [o(bassDrum()), 0.6, 0.8],
        [
          o(
            load('vsco:Percussion/Timpani/Rolls/Timpani1_Roll_v5_rr1_Sum.wav'),
            { to: 1.6, in: 0.3, out: 0.6 },
          ),
          0.6,
          0.5,
        ],
        [o(gong(), { to: 2.2, out: 1.2 }), 0.6, 0.3],
      ],
      { wet: 0.28, tail: 0.9, max: 3.2, drive: 2.6, out: 0.8, mid: 0.5 },
    ),
  ],
  'monstruo-derrota': () => [
    make(
      [
        [
          demon(s('roar', { from: 2.2, to: 4.6, st: -2, out: 0.5 }), -5),
          0.05,
          1,
        ],
        [demon(s(C2('die_03'), { st: -9 })), 0, 0.85],
        [demon(s(C1('monster_07'), { st: -7 })), 1.1, 0.7],
        [s(GHOST(1), { from: 0, to: 2.4, st: 3, out: 1 }), 1.2, 0.45],
        [o(bassDrum()), 2.3, 0.9],
        [s(W('splash_04'), { st: -9 }), 2.3, 0.7],
        [s(MUD('mud_01'), { st: -8 }), 2.32, 0.6],
        [o(gong(), { to: 2.4, out: 1.6 }), 2.3, 0.35],
        [s(W('bubble_01'), { st: -8 }), 2.9, 0.4],
        [s(W('bubble_02'), { st: -5 }), 3.3, 0.3],
      ],
      { wet: 0.34, tail: 1.2, max: 5, drive: 2.2, out: 1.4, mid: 0.6 },
    ),
  ],
  victoria: () => [
    make(
      [
        [o(victory(), { out: 0.8 }), 0, 1],
        [o(load(BELLS), { to: 1.6, out: 1 }), 0.72, 0.12],
        [o(swell(), { to: 0.72, in: 0.3, out: 0.02 }), 0, 0.2],
      ],
      { wet: 0.28, tail: 0.9, max: 4.2, drive: 1.5, out: 1 },
    ),
  ],
};
