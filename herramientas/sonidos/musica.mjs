// The two loops of the game.
import {
  bell,
  fade,
  highpass,
  limit,
  loudness,
  lowpass,
  mix,
  normalize,
  pitch,
  reverbLoop,
  scale,
  seconds,
  slice,
  trim,
} from './dsp.mjs';
import { load } from './fuentes.mjs';
import { bossTheme } from './orquesta.mjs';

/** Loudness and highest peak of the music files. */
export const MUSIC_LUFS = -18;
export const MUSIC_PEAK = 0.55;

/** Brings a loop to the loudness of the music without changing its joint. */
export function master(buf) {
  let b = normalize(buf);
  for (let pass = 0; pass < 2; pass++) {
    const g = 10 ** ((MUSIC_LUFS - loudness(b)) / 20);
    b = limit(b, MUSIC_PEAK, g, { loop: true });
  }
  return b;
}

/** A dry recording placed in the room of the game, far away. */
const far = (ref, semitones = 0, cut = 2600) =>
  lowpass(reverbLoop(pitch(normalize(trim(load(ref))), semitones), 1.4), cut);

/**
 * Exploring: "Aquaria" by cynicmusic, as it loops in its original file, with a
 * few drops and pages of the sunken library far behind it.
 */
export function explore() {
  const track = normalize(load('aquaria', 2), 0.8);
  const length = seconds(track);
  const air = [
    [far('water:bubble_01.ogg', -5), 5.5, 0.07, -0.6],
    [far('books:book_flip.7.ogg', -3), 12.8, 0.05, 0.5],
    [far('water:bubble_02.ogg', 3), 19.2, 0.05, 0.7],
    [far('paper:WAV/Paper Sound - 2.wav', -4), 27.4, 0.05, -0.5],
    [far('water:bubble_03.ogg', -7), 35.9, 0.06, 0.2],
  ];
  const parts = [[track, 0, 1], ...air];
  return master(mix(parts, { length, channels: 2, wrap: true }));
}

/** Less rumble and more bite, for speakers that cannot play the lowest notes. */
export const boss = () => {
  const dry = highpass(bossTheme(), 38);
  return master(bell(bell(bell(dry, 85, -3, 0.8), 1500, 3, 0.7), 4000, 4, 0.7));
};

/** The other options of the listening page: an excerpt that loops. */
export function excerpt(key, from, length, cross = 1.5) {
  const all = load(key, 2);
  const end = Math.min(from + length, seconds(all) - cross);
  const body = slice(all, from, end);
  const after = fade(slice(all, end, end + cross), 0, cross);
  const head = fade(slice(body, 0, cross), cross, 0);
  const start = mix(
    [
      [head, 0, 1],
      [after, 0, 1],
    ],
    { length: cross },
  );
  const loop = body.map((ch, k) => {
    const out = ch.slice();
    out.set(start[k]);
    return out;
  });
  return master(scale(loop, 1));
}
