// Which music plays and how loud the music and the bed are at each moment,
// before the player's volume. docs/audio.md, "Cómo conectarlo". No Phaser.
import { AMBIENCE, MUSIC_DUCK, MUSIC_FADE_MS } from './sounds';

export type Song = 'music_explore' | 'music_boss';

/** The fight ends at once, but a cut without any fade would click. */
const FADE_MS: Record<Song, number> = {
  music_explore: MUSIC_FADE_MS,
  music_boss: 400,
};
/** From one level of the bed to the other. */
const BED_MS = 1500;

export interface Mix {
  /** The one that sounds, even if it is fading. */
  song: Song | null;
  fade: number;
  /** Lower while the monster warns. It is for the music and the bed. */
  duck: number;
  bed: number;
}

export const createMix = (song: Song | null): Mix => ({
  song,
  fade: 1,
  duck: 1,
  bed: 1,
});

/** One frame. A song only starts when the one before has ended. */
export function stepMix(
  mix: Mix,
  wanted: Song | null,
  warning: boolean,
  deltaMs: number,
): void {
  if (mix.song && mix.song !== wanted) {
    mix.fade = towards(mix.fade, 0, deltaMs / FADE_MS[mix.song]);
    if (mix.fade === 0) mix.song = null;
  } else if (mix.song) {
    mix.fade = towards(mix.fade, 1, deltaMs / FADE_MS[mix.song]);
  }
  if (!mix.song && wanted) {
    mix.song = wanted;
    mix.fade = 1;
  }
  const { level, attackMs, releaseMs } = MUSIC_DUCK;
  const drop = (1 - level) * deltaMs;
  mix.duck = warning
    ? towards(mix.duck, level, drop / attackMs)
    : towards(mix.duck, 1, drop / releaseMs);
  mix.bed = towards(
    mix.bed,
    mix.song === 'music_boss' ? AMBIENCE.bossBedLevel : 1,
    deltaMs / BED_MS,
  );
}

function towards(value: number, target: number, change: number): number {
  const gap = target - value;
  // The sum of many frames must reach the end, not stay a hair away.
  return Math.abs(gap) <= change + 1e-9
    ? target
    : value + Math.sign(gap) * change;
}
