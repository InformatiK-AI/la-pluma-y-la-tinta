// The two loops of the game, cut from CC0 tracks, and the other options that
// the listening page offers.
import { bell, highpass, limit, loudness, normalize } from './dsp.mjs';
import { load } from './fuentes.mjs';

/** Loudness and highest peak of the music files. */
export const MUSIC_LUFS = -18;
export const MUSIC_PEAK = 0.5;

/** Brings a loop to the loudness of the music without changing its joint. */
export function master(buf) {
  let b = normalize(buf);
  for (let pass = 0; pass < 2; pass++) {
    const g = 10 ** ((MUSIC_LUFS - loudness(b)) / 20);
    b = limit(b, MUSIC_PEAK, g, { loop: true });
  }
  return b;
}

const RATE = 48000;

// Where each loop starts in its track, how long it lasts and how long the two
// ends overlap, in seconds. The points come from comparing the track with
// itself: they are the stretches that repeat best.
const CUTS = {
  underwater: {
    ref: 'underwater:Underwater Theme II.ogg',
    from: 2.8,
    length: 52.35,
    cross: 1.5,
  },
  // 140 beats a minute: from bar 28, 28 bars. `exact` keeps the beat.
  junkala: { ref: 'junkala', from: 48, length: 48, cross: 0.25, exact: true },
  ruined: {
    ref: 'ruined:Ruined City Theme.ogg',
    from: 5.7,
    length: 56.45,
    cross: 2,
  },
  crystal: { ref: 'crystal', from: 0, length: 46, cross: 2 },
  choir: { ref: 'choir', from: 5.7, length: 45.2, cross: 2 },
  sinister: { ref: 'sinister', from: 0, length: 42, cross: 2.4 },
};

/** How alike two stretches of a track are, from -1 to 1. */
function likeness(channels, a, b, n) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i += 4) {
    const x = channels[0][a + i] + channels[1][a + i];
    const y = channels[0][b + i] + channels[1][b + i];
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return ab / Math.sqrt(aa * bb + 1e-12);
}

/**
 * One loop of a track. What follows the loop fades into its start, so that the
 * joint is not heard. Unless the cut is exact, the end is first moved by a few
 * milliseconds to where the wave best matches the start.
 */
export function cut(key) {
  const { ref, from, length, cross, exact } = CUTS[key];
  const all = load(ref, 2);
  const start = Math.round(from * RATE);
  const n = Math.round(cross * RATE);
  const probe = RATE / 2;
  const wanted = start + Math.round(length * RATE);
  let end = wanted;
  let best = -2;
  const search = exact
    ? [[1, 0]]
    : [
        [16, 2400],
        [1, 16],
      ];
  for (const [step, reach] of search) {
    const centre = end;
    for (let d = -reach; d <= reach; d += step) {
      const at = centre + d;
      if (at + n > all[0].length) continue;
      const value = likeness(all, start, at, probe);
      if (value > best) {
        best = value;
        end = at;
      }
    }
  }
  if (end + n > all[0].length || end <= start + n) {
    throw new Error(`The loop of ${key} does not fit its track`);
  }
  // Alike stretches add in amplitude, different ones in power.
  const shape = best > 0.5 ? (w) => w : Math.sqrt;
  const loop = all.map((ch) => {
    const out = ch.slice(start, end);
    for (let i = 0; i < n; i++) {
      const w = i / n;
      out[i] = out[i] * shape(w) + ch[end + i] * shape(1 - w);
    }
    return out;
  });
  return { loop, likeness: best };
}

export const track = (key) => master(cut(key).loop);

/** Exploring: "Underwater Theme II", by Cleyton Kauffman. */
export const explore = () => track('underwater');

/** The fight: "Epic Boss Battle", by Juhani Junkala. */
export const boss = () => {
  // Less boom and more bite, for speakers that cannot play the lowest notes.
  const dry = highpass(cut('junkala').loop, 38);
  return master(bell(bell(bell(dry, 80, -5, 0.8), 900, 3, 0.7), 3500, 3, 0.7));
};

/** The other options of the listening page, by the name of their file there. */
export const OPTIONS = {
  'explorar-b': 'ruined',
  'explorar-c': 'crystal',
  'pelea-b': 'choir',
  'pelea-c': 'sinister',
};
