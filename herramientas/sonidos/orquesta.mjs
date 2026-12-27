// A small sampler over the VSCO-2-CE recordings, and the fanfare played with it.
import { fade, mix, normalize, pitch, slice, trim } from './dsp.mjs';
import { load } from './fuentes.mjs';

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name such as 'C#3'. Middle C is C4. */
export function note(name) {
  const [, step, accidental, octave] = name.match(/^([A-G])(#|b)?(-?\d)$/);
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return (Number(octave) + 1) * 12 + STEPS[step] + shift;
}

// Each instrument: the notes that were recorded and how their files are named.
// `up` corrects libraries whose file names are one octave below the sound,
// as measured on the recordings.
const instrument = (folder, notes, name, up = 12) =>
  notes.split(' ').map((n, i) => ({
    midi: note(n) + up,
    files: [name(n, i)].flat().map((f) => `vsco:${folder}/${f}`),
  }));

export const INSTRUMENTS = {
  celloShort: instrument(
    'Strings/Cello Section/spic',
    'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3',
    (n) => [`spic_${n}_v2_RR1.wav`, `spic_${n}_v2_RR1.wav`],
  ),
  cello: instrument(
    'Strings/Cello Section/susvib',
    'C1 E1 G1 B1 D2 F2 A2 C3 E3',
    (n) => `susvib_${n}_v3_1.wav`,
  ),
  bassShort: instrument(
    'Strings/Solo Contrabass/Spic',
    'E0 G0 A#0 D1 E1',
    (n) => `BKCtbss_Spic_${n}_v3_rr1.wav`,
  ),
  violinTrem: instrument(
    'Strings/Violin Section/Trem',
    'G2 B2 D3 A3 C4 E4 G4 B4 D5',
    (n) => `VlnEns_Trem_${n}_v2.wav`,
  ),
  horn: instrument(
    'Brass/F Horn/sus',
    'D#1 A#1 D2 F2 A2 C3',
    (n) => `MOHorn_sus_${n}_v3_1.wav`,
  ),
  trombone: instrument(
    'Brass/Tenor Trombone/sus',
    'A#0 C#1 D#1 F1 A#1 D2 F2 C3',
    (n) => `tenortbn_sus_${n}_v2_1.wav`,
  ),
  tuba: instrument(
    'Brass/Tuba/sus',
    'A#0 D#1 F1 A#1 D2',
    (n) => `Tuba3_sus_${n}_v3_rr1_Mid.wav`,
  ),
  bassoon: instrument(
    'Woodwinds/Bassoon/sus',
    'A#0 C#1 F1 A1 C2 G2',
    (n) => `PSBassoon_${n}_v2_1.wav`,
  ),
  harp: instrument(
    'Strings/Harp',
    'A2 C3 E3 G3 B3 D4 F4 A4 C5 E5 G5 B5 D6',
    (n) => `KSHarp_${n}_mf.wav`,
    0,
  ),
};

const trimmed = new Map();
function sample(ref) {
  if (!trimmed.has(ref)) {
    trimmed.set(ref, normalize(trim(load(ref), 0.06)));
  }
  load(ref);
  return trimmed.get(ref);
}

/** One note of an instrument, `length` seconds long plus its release. */
export function tone(name, midi, length, release = 0.12, turn = 0) {
  const zones = INSTRUMENTS[name];
  const zone = zones.reduce((best, z) =>
    Math.abs(z.midi - midi) < Math.abs(best.midi - midi) ? z : best,
  );
  const ref = zone.files[turn % zone.files.length];
  const buf = pitch(sample(ref), midi - zone.midi);
  return fade(slice(buf, 0, length + release), 0.003, release);
}

const hit = (ref, semitones = 0) => pitch(sample(`vsco:${ref}`), semitones);
export const bassDrum = () => hit('Percussion/BDrumNewhit_v6_rr1_Sum.wav');
export const gong = () => hit('Percussion/gongHit_f.wav');
export const anvil = () => hit('Percussion/Anvil_Hit1_v2_Sum.wav');
export const brakeDrum = () => hit('Percussion/BrakeDrum1_Hammer_v2_Sum.wav');
export const swell = () => hit('Percussion/susCymb1-cresc-Median_v1.wav');
/** Timpani drum 1 sounds at F2; `midi` retunes it. */
export const timpani = (midi = note('F2'), turn = 0) =>
  hit(
    `Percussion/Timpani/Timpani1_Hit_v3_rr${1 + (turn % 2)}_Sum.wav`,
    midi - note('F2'),
  );

/** A short fanfare in D major for the end. */
export function victory() {
  const parts = [];
  const add = (buf, at, g) => parts.push([buf, at, g]);
  const beat = 0.24;
  [
    ['A3', 0],
    ['D4', 1],
    ['F#4', 2],
  ].forEach(([n, i]) => {
    add(tone('horn', note(n), beat * 0.9, 0.15), i * beat, 0.5);
    add(tone('trombone', note(n) - 12, beat * 0.9, 0.15), i * beat, 0.3);
    add(timpani(note('A2')), i * beat, 0.25);
  });
  const end = 3 * beat;
  for (const n of ['D3', 'A3', 'D4'])
    add(tone('trombone', note(n), 2, 0.8), end, 0.25);
  for (const n of ['F#4', 'A4']) add(tone('horn', note(n), 2, 0.8), end, 0.35);
  for (const n of ['D3', 'A3'])
    add(tone('cello', note(n), 2.1, 0.8), end - 0.1, 0.25);
  add(tone('tuba', note('D2'), 2, 0.8), end, 0.35);
  add(timpani(note('D2')), end, 0.7);
  add(bassDrum(), end, 0.4);
  ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6'].forEach((n, i) => {
    add(tone('harp', note(n), 1.6, 0.5), end + 0.07 * i, 0.3);
  });
  return mix(parts);
}
