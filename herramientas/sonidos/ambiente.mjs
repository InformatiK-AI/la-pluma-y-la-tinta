// The sound of the sunken library: a bed that loops under everything, and short
// details that the game plays at random over it.
import {
  fade,
  highpass,
  limit,
  loudness,
  lowpass,
  mix,
  momentary,
  normalize,
  pitch,
  presence,
  random,
  reverb,
  reverbLoop,
  slice,
  trim,
} from './dsp.mjs';
import { load } from './fuentes.mjs';

const RATE = 48000;

/** Seconds of the loop of the bed. */
export const BED_SECONDS = 32;
const BED_LUFS = -24;
const BED_PEAK = 0.5;
const DETAIL_PEAK = 0.6;

/**
 * Lays a recording end to end until it covers the whole loop, each pass fading
 * into the next one and the last one into the first.
 */
function cover(source, gain, pan, offset, cross = 1.2) {
  const piece = fade(source, 0, 0);
  const n = piece[0].length;
  const over = Math.round(cross * RATE);
  for (let i = 0; i < over; i++) {
    const w = Math.sqrt(i / over);
    for (const ch of piece) {
      ch[i] *= w;
      ch[n - 1 - i] *= w;
    }
  }
  const step = (n - over) / RATE;
  const count = Math.ceil(BED_SECONDS / step);
  // A whole number of passes fits the loop: each one is spaced to close it.
  return Array.from({ length: count }, (_, i) => [
    piece,
    (offset + (i * BED_SECONDS) / count) % BED_SECONDS,
    gain,
    pan,
  ]);
}

/** Noise shaped like air moving through a deep hall. */
function air() {
  const rnd = random(41);
  const n = BED_SECONDS * RATE;
  const noise = () => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = rnd() * 2 - 1;
    return out;
  };
  return [noise(), noise()].map((ch, k) => {
    // Twice the loop is filtered and the second half kept, so that the filters
    // arrive at the joint already running.
    const twice = new Float32Array(2 * n);
    twice.set(ch);
    twice.set(ch, n);
    const [low] = lowpass(lowpass([twice], 130), 130);
    const out = low.slice(n);
    for (let i = 0; i < n; i++) {
      // Slow swells that complete whole cycles inside the loop.
      const t = i / n;
      out[i] *=
        0.75 +
        0.17 * Math.sin(2 * Math.PI * (3 * t + k * 0.3)) +
        0.08 * Math.sin(2 * Math.PI * (7 * t + k * 0.6));
    }
    return out;
  });
}

/** Low air, slow water and a few far bubbles. No drips: those are details. */
export function bed() {
  const water = (name) => normalize(load(`water:${name}.ogg`));
  const wind = normalize(
    lowpass(highpass(slice(load('wind', 2), 2, 34), 110), 800),
  );
  const slow = (name, semitones, cutoff) =>
    lowpass(highpass(pitch(water(name), semitones), 110), cutoff);
  const parts = [
    ...cover(wind, 0.3, 0, 0, 2.5),
    ...cover(slow('loop_water_02', -7, 2200), 0.5, -0.45, 0),
    ...cover(slow('loop_water_03', -10, 1700), 0.4, 0.5, 1.9),
    ...cover(slow('loop_water_01', -5, 3400), 0.16, 0.2, 0.7),
    ...cover(slow('loop_bubbles_02', -9, 1400), 0.2, -0.2, 3.1),
    [normalize(air()), 0, 0.12],
  ];
  const dry = mix(parts, { length: BED_SECONDS, channels: 2, wrap: true });
  let b = normalize(reverbLoop(dry, 0.45));
  for (let pass = 0; pass < 2; pass++) {
    const g = 10 ** ((BED_LUFS - loudness(b)) / 20);
    b = limit(b, BED_PEAK, g, { loop: true });
  }
  return b;
}

/** A detail: dry recording, far in the room, at a set loudness. */
function far(dry, { wet = 1, cutoff = 6000, lufs = -22, tail = 1.3 } = {}) {
  const sound = lowpass(reverb(fade(dry, 0.004, 0.08), wet, tail), cutoff);
  const out = fade(trim(sound, 0.01, 0.01), 0.002, 0.25);
  let b = out;
  for (let pass = 0; pass < 2; pass++) {
    const g = 10 ** ((lufs - momentary(b)) / 20);
    b = limit(b, DETAIL_PEAK, g);
  }
  return b;
}

const piece = (ref, from, to, semitones = 0) =>
  pitch(normalize(fade(slice(load(ref), from, to), 0.005, 0.06)), semitones);
const whole = (ref, semitones = 0) =>
  pitch(normalize(trim(load(ref))), semitones);

/** Each file of a family is one variant. */
export const DETAILS = {
  'ambiente-gota': () =>
    [
      [8.3, 0],
      [15.6, -3],
      [1.5, 2],
      [6.42, -5],
    ].map(([at, semitones]) =>
      far(piece('drips', at, at + 0.36, semitones), { wet: 1.4, lufs: -21 }),
    ),
  'ambiente-crujido': () =>
    [
      [0.2, 1.15, -5],
      [1.15, 2.5, -7],
      [3.05, 4.4, -4],
    ].map(([from, to, semitones]) =>
      far(piece('creak', from, to, semitones), {
        wet: 0.9,
        cutoff: 3500,
        lufs: -23,
      }),
    ),
  'ambiente-papel': () =>
    [
      'books:book_flip.3.ogg',
      'books:book_flip.10.ogg',
      'paper:WAV/Paper Sound - 3.wav',
    ].map((ref, i) =>
      far(whole(ref, -2 - i), { wet: 0.8, cutoff: 4200, lufs: -23 }),
    ),
  'ambiente-burbujas': () =>
    [
      ['water:loop_bubbles_1.ogg', 0.2, 1.3, -6],
      ['water:loop_bubbles_02.ogg', 2.4, 3.6, -9],
    ].map(([ref, from, to, semitones]) =>
      far(piece(ref, from, to, semitones), {
        wet: 0.7,
        cutoff: 2200,
        lufs: -24,
      }),
    ),
  'ambiente-lamento': () =>
    [
      ['ghosts:qubodup-GhostMoans/wav/qubodup-GhostMoan01.wav', -7],
      ['ghosts:qubodup-GhostMoans/wav/qubodup-GhostMoan05.wav', -10],
    ].map(([ref, semitones]) =>
      far(presence(whole(ref, semitones), 0.5), {
        wet: 1.8,
        cutoff: 2400,
        lufs: -24,
        tail: 1.6,
      }),
    ),
};
