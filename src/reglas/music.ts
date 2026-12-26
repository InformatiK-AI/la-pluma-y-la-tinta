// The two music loops, composed and synthesised by the team. Everything is
// written into a ring: what rings past the end continues at the start, so the
// loop has no seam. No Phaser and no audio device.
import { normalize } from './synth';

export const MUSIC_RATE = 22050;

export type Track = 'explore' | 'boss';

const TAU = Math.PI * 2;

/** Frequency of a MIDI note number. */
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

type Voice = {
  /** Start and length, in seconds. The release is added after the length. */
  at: number;
  length: number;
  freq: number;
  gain: number;
  attack: number;
  release: number;
  /** Ratio and level of each partial. */
  partials: readonly (readonly [number, number])[];
  /** Exponential decay, per second, for struck sounds. */
  decay?: number;
  /** Pitch at the start, as a multiple of freq, falling quickly to 1. */
  drop?: number;
  vibrato?: number;
};

function play(ring: Float32Array, v: Voice): void {
  const start = Math.round(v.at * MUSIC_RATE);
  const count = Math.round((v.length + v.release) * MUSIC_RATE);
  const phases = v.partials.map(() => 0);
  for (let i = 0; i < count; i++) {
    const t = i / MUSIC_RATE;
    let env = Math.min(1, t / v.attack);
    if (t > v.length) env *= Math.max(0, 1 - (t - v.length) / v.release) ** 2;
    if (v.decay) env *= Math.exp(-v.decay * t);
    let pitch = v.freq;
    if (v.drop) pitch *= 1 + (v.drop - 1) * Math.exp(-30 * t);
    if (v.vibrato) pitch *= 1 + v.vibrato * Math.sin(TAU * 4.5 * t);
    let sample = 0;
    for (let p = 0; p < v.partials.length; p++) {
      const [ratio, level] = v.partials[p];
      phases[p] += (TAU * pitch * ratio) / MUSIC_RATE;
      sample += level * Math.sin(phases[p]);
    }
    ring[(start + i) % ring.length] += sample * env * v.gain;
  }
}

/** Fixed pseudo-random numbers, so the loops are the same on every computer. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return (state / 2147483647) * 2 - 1;
  };
}

/** Filtered noise with a slow swell: water moving far away. */
function water(
  ring: Float32Array,
  gain: number,
  cutoff: number,
  swells: number,
): void {
  const next = random(7);
  const noise = Float32Array.from({ length: ring.length }, next);
  const a = 1 - Math.exp((-TAU * cutoff) / MUSIC_RATE);
  let low = 0;
  let lower = 0;
  // The first lap only settles the filter, so the joint is continuous.
  for (let lap = 0; lap < 2; lap++) {
    for (let i = 0; i < ring.length; i++) {
      low += a * (noise[i] - low);
      lower += a * (low - lower);
      if (lap === 1) {
        const swell = 0.6 + 0.4 * Math.sin((TAU * swells * i) / ring.length);
        ring[i] += lower * gain * swell;
      }
    }
  }
}

/** Echoes of a large hall, running around the ring. */
function hall(dry: Float32Array, wet: number): Float32Array {
  const size = dry.length;
  const out = Float32Array.from(dry);
  for (const [seconds, feedback] of [
    [0.149, 0.62],
    [0.211, 0.58],
    [0.263, 0.55],
    [0.347, 0.5],
  ]) {
    const delay = Math.round(seconds * MUSIC_RATE);
    const line = new Float32Array(size);
    let low = 0;
    for (let lap = 0; lap < 3; lap++) {
      for (let i = 0; i < size; i++) {
        const back = (i - delay + size) % size;
        low += 0.35 * (dry[back] + line[back] * feedback - low);
        line[i] = low;
      }
    }
    for (let i = 0; i < size; i++) out[i] += line[i] * wet;
  }
  return out;
}

const SOFT = [
  [1, 1],
  [1.003, 0.7],
  [2, 0.18],
  [3, 0.06],
] as const;
const GLASS = [
  [1, 1],
  [2.76, 0.25],
  [5.4, 0.08],
] as const;
const BOW = [
  [1, 1],
  [2.004, 0.55],
  [2.996, 0.36],
  [4.01, 0.22],
  [5.02, 0.13],
] as const;
const BELL = [
  [1, 1],
  [2.01, 0.6],
  [2.42, 0.45],
  [3.98, 0.25],
  [5.93, 0.15],
] as const;

/** Sunken library: 8 slow bars in D dorian, 4 s each. */
function explore(): Float32Array {
  const bar = 4;
  const ring = new Float32Array(8 * bar * MUSIC_RATE);
  const chords = [
    [50, 57, 65],
    [46, 57, 62],
    [53, 60, 64],
    [48, 55, 64],
    [50, 57, 65],
    [43, 58, 65],
    [46, 53, 62],
    [45, 55, 61],
  ];
  chords.forEach((notes, i) => {
    for (const note of notes) {
      play(ring, {
        at: i * bar,
        length: bar,
        freq: hz(note),
        gain: 0.07,
        attack: 1.4,
        release: 1.8,
        partials: SOFT,
      });
    }
  });
  // A small, curious melody, like drops on glass: beat (of 32) and note.
  const melody = [
    [2, 74],
    [3.5, 77],
    [4.5, 76],
    [7, 69],
    [10, 72],
    [11, 76],
    [13, 74],
    [18, 74],
    [19.5, 81],
    [20.5, 77],
    [23, 70],
    [26, 77],
    [27, 74],
    [29, 73],
    [30.5, 69],
  ];
  for (const [beat, note] of melody) {
    play(ring, {
      at: beat,
      length: 1.4,
      freq: hz(note),
      gain: 0.09,
      attack: 0.008,
      release: 0.4,
      decay: 2.6,
      partials: GLASS,
    });
  }
  // Drips of ink: short notes that fall in pitch.
  for (const [at, freq] of [
    [1.3, 900],
    [9.1, 1250],
    [15.6, 760],
    [16.0, 1100],
    [24.7, 980],
  ]) {
    play(ring, {
      at,
      length: 0.12,
      freq,
      gain: 0.035,
      attack: 0.004,
      release: 0.08,
      decay: 22,
      drop: 0.55,
      partials: [[1, 1]],
    });
  }
  water(ring, 0.16, 380, 5);
  return normalize(hall(ring, 0.5));
}

/** The monster: 8 bars at 100 bpm, D with the flat second and the tritone. */
function boss(): Float32Array {
  const beat = 0.6;
  const bar = 4 * beat;
  const ring = new Float32Array(Math.round(8 * bar * MUSIC_RATE));
  const roots = [38, 38, 39, 38, 38, 44, 39, 37];
  roots.forEach((root, i) => {
    const at = i * bar;
    // Heartbeat drum and an answer before the next bar.
    for (const [when, gain] of [
      [0, 0.55],
      [0.75, 0.3],
      [2, 0.5],
      [2.75, 0.28],
      [3.5, 0.22],
    ]) {
      play(ring, {
        at: at + when * beat,
        length: 0.25,
        freq: 52,
        gain,
        attack: 0.003,
        release: 0.2,
        decay: 9,
        drop: 3,
        partials: [[1, 1]],
      });
    }
    // Restless low strings in eighths.
    [0, 0, 1, 0, 0, 0, 6, 1].forEach((step, n) => {
      play(ring, {
        at: at + (n * beat) / 2,
        length: beat * 0.32,
        freq: hz(root + step),
        gain: n % 2 ? 0.1 : 0.15,
        attack: 0.02,
        release: 0.09,
        partials: BOW,
      });
    });
    // A choir that does not agree with itself.
    for (const note of [root + 24, root + 25, root + 30]) {
      play(ring, {
        at,
        length: bar * 0.9,
        freq: hz(note),
        gain: i < 4 ? 0.022 : 0.034,
        attack: 0.9,
        release: 0.7,
        vibrato: 0.006,
        partials: BOW,
      });
    }
  });
  // Cracked bell, and in the second half a crawling line above.
  for (const n of [0, 2, 4, 6]) {
    play(ring, {
      at: n * bar,
      length: 3,
      freq: hz(n % 4 ? 56 : 50),
      gain: 0.1,
      attack: 0.004,
      release: 1,
      decay: 1.3,
      partials: BELL,
    });
  }
  [74, 75, 74, 80, 79, 75, 74, 73].forEach((note, n) => {
    play(ring, {
      at: 4 * bar + n * 2 * beat,
      length: 2 * beat,
      freq: hz(note),
      gain: 0.045,
      attack: 0.3,
      release: 0.5,
      vibrato: 0.012,
      partials: SOFT,
    });
  });
  water(ring, 0.3, 170, 8);
  return normalize(hall(ring, 0.3));
}

export function renderMusic(track: Track): Float32Array {
  return track === 'explore' ? explore() : boss();
}
