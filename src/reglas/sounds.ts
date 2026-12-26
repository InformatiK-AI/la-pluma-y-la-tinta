// Every sound event of docs/diseno.md, section 5: how it is made, how loud it
// is and whether it loops. No Phaser. docs/audio.md explains how to play them.
import { MUSIC_RATE, renderMusic, type Track } from './music';
import { type BuildSamples, type Layer, layer, mixLayers } from './synth';

export type Source =
  | { kind: 'zzfx'; layers: readonly Layer[] }
  | { kind: 'music'; track: Track }
  /** Path inside public/. */
  | { kind: 'file'; path: string };

export type Sound = {
  channel: 'music' | 'sfx';
  /** 0 to 1, before the player's volume. */
  volume: number;
  loop: boolean;
  source: Source;
};

/** Volume settings go from 0 to 10. */
export const VOLUME_STEPS = 10;
export const DEFAULT_VOLUMES = { music: 7, sfx: 8 } as const;

/**
 * Room for the music and one effect to add up at volume 10 without clipping.
 * It scales both channels alike, so the balance between sounds does not change.
 */
export const HEADROOM = 0.59;

/** Sample rate of the ZzFX recipes. It is the ZzFX default. */
export const ZZFX_RATE = 44100;

/** When the fade of the exploration music starts and how long it takes. */
export const MUSIC_FADE_MS = 1500;

function music(volume: number, track: Track): Sound {
  const source: Source = { kind: 'music', track };
  return { channel: 'music', volume, loop: true, source };
}

function file(volume: number, name: string): Sound {
  const source: Source = { kind: 'file', path: `audio/${name}.ogg` };
  return { channel: 'sfx', volume, loop: false, source };
}

function zzfx(volume: number, ...layers: Layer[]): Sound {
  const source: Source = { kind: 'zzfx', layers };
  return { channel: 'sfx', volume, loop: false, source };
}

export const SOUNDS = {
  music_explore: music(0.48, 'explore'),
  music_boss: music(0.87, 'boss'),
  ui_move: zzfx(
    0.66,
    layer(0, { freq: 520, release: 0.04, shape: 1, slide: -4 }),
    layer(0, {
      volume: 0.3,
      freq: 3000,
      release: 0.02,
      shape: 4,
      filter: 1500,
    }),
  ),
  ui_confirm: zzfx(
    0.5,
    layer(0, { freq: 392, sustain: 0.04, release: 0.09, shape: 1 }),
    layer(70, { freq: 587, sustain: 0.05, release: 0.18, shape: 1 }),
  ),
  ui_back: zzfx(
    0.45,
    layer(0, { freq: 440, sustain: 0.03, release: 0.08, shape: 1 }),
    layer(65, { freq: 294, sustain: 0.04, release: 0.14, shape: 1 }),
  ),
  mouse_step: zzfx(
    0.55,
    layer(0, { freq: 130, release: 0.045, shape: 4, filter: -500 }),
    layer(0, { volume: 0.5, freq: 95, release: 0.04, slide: -3 }),
  ),
  mouse_jump: zzfx(
    0.48,
    layer(0, {
      freq: 260,
      attack: 0.01,
      sustain: 0.03,
      release: 0.1,
      shape: 1,
      slide: 14,
    }),
    layer(0, {
      volume: 0.35,
      freq: 900,
      attack: 0.04,
      release: 0.09,
      shape: 4,
      filter: 600,
    }),
  ),
  mouse_land: zzfx(
    0.64,
    layer(0, { freq: 120, release: 0.09, slide: -4 }),
    layer(0, { volume: 0.6, freq: 300, release: 0.06, shape: 4, filter: -700 }),
    // Mid thud that small speakers can reproduce.
    layer(0, { volume: 1.3, freq: 330, release: 0.09, shape: 1, slide: -2 }),
  ),
  mouse_swing: zzfx(
    0.73,
    layer(0, {
      freq: 1500,
      attack: 0.04,
      release: 0.09,
      shape: 4,
      noise: 1,
      filter: 900,
    }),
    layer(20, {
      volume: 0.3,
      freq: 480,
      attack: 0.02,
      release: 0.09,
      shape: 1,
      slide: -12,
    }),
  ),
  mouse_swing_charged: zzfx(
    0.8,
    layer(0, {
      freq: 900,
      attack: 0.07,
      sustain: 0.04,
      release: 0.18,
      shape: 4,
      noise: 1,
      filter: 500,
    }),
    layer(30, {
      volume: 0.7,
      freq: 180,
      sustain: 0.06,
      release: 0.2,
      shape: 2,
      slide: -2,
      filter: -900,
    }),
    layer(40, { volume: 0.4, freq: 660, release: 0.25, shape: 1, slide: 6 }),
  ),
  mouse_hurt: zzfx(
    1,
    layer(0, {
      freq: 760,
      sustain: 0.03,
      release: 0.16,
      shape: 2,
      slide: -11,
      filter: -2500,
    }),
    layer(0, { volume: 0.6, freq: 110, release: 0.14, shape: 4, filter: -600 }),
  ),
  mouse_defeat: zzfx(
    0.53,
    layer(0, { freq: 440, sustain: 0.18, release: 0.12, shape: 1, slide: -1 }),
    layer(260, {
      freq: 349,
      sustain: 0.18,
      release: 0.12,
      shape: 1,
      slide: -1,
    }),
    layer(520, {
      freq: 262,
      attack: 0.02,
      sustain: 0.3,
      release: 0.35,
      shape: 1,
      slide: -1.5,
      tremolo: 0.4,
      repeat: 0.09,
    }),
  ),
  puddle_enter: zzfx(
    0.56,
    layer(0, {
      freq: 210,
      sustain: 0.04,
      release: 0.16,
      slide: -5,
      modulation: 28,
    }),
    layer(0, {
      volume: 0.5,
      freq: 500,
      attack: 0.01,
      release: 0.14,
      shape: 4,
      filter: -900,
    }),
    layer(0, {
      volume: 1.2,
      freq: 520,
      sustain: 0.05,
      release: 0.14,
      shape: 1,
      slide: -3,
      modulation: 28,
    }),
  ),
  absorb_start: zzfx(
    0.32,
    layer(0, {
      freq: 130,
      attack: 0.15,
      sustain: 0.33,
      release: 0.12,
      slide: 7,
      repeat: 0.085,
      tremolo: 0.3,
    }),
    layer(0, {
      volume: 0.3,
      freq: 600,
      attack: 0.4,
      release: 0.2,
      shape: 4,
      filter: -1200,
    }),
  ),
  absorb_done: zzfx(
    0.58,
    layer(0, { freq: 587, sustain: 0.04, release: 0.2, shape: 1 }),
    layer(70, { freq: 880, sustain: 0.04, release: 0.22, shape: 1 }),
    layer(140, { freq: 1175, sustain: 0.05, release: 0.35 }),
  ),
  blot_hit: zzfx(
    1,
    layer(0, { freq: 170, release: 0.14, slide: -6, shape: 1 }),
    layer(0, {
      volume: 0.7,
      freq: 900,
      release: 0.09,
      shape: 4,
      filter: -1600,
    }),
  ),
  blot_break: zzfx(
    0.99,
    layer(0, {
      freq: 90,
      sustain: 0.06,
      release: 0.35,
      shape: 4,
      filter: -1400,
      noise: 0.6,
    }),
    layer(30, {
      volume: 0.6,
      freq: 320,
      release: 0.2,
      slide: -8,
      modulation: 19,
    }),
    layer(130, { volume: 0.4, freq: 620, release: 0.07, slide: -18 }),
    layer(230, { volume: 0.3, freq: 480, release: 0.07, slide: -14 }),
    layer(310, { volume: 0.2, freq: 700, release: 0.06, slide: -20 }),
  ),
  checkpoint: zzfx(
    0.43,
    layer(0, {
      volume: 0.4,
      freq: 300,
      attack: 0.25,
      release: 0.35,
      shape: 4,
      filter: -800,
    }),
    layer(180, { freq: 523, sustain: 0.08, release: 0.5 }),
    layer(330, { freq: 784, sustain: 0.08, release: 0.6 }),
    layer(480, { freq: 1047, sustain: 0.05, release: 0.8 }),
  ),
  arena_close: zzfx(
    1,
    layer(0, {
      volume: 0.5,
      freq: 80,
      attack: 0.2,
      sustain: 0.1,
      release: 0.05,
      shape: 2,
      filter: -500,
      noise: 0.3,
    }),
    layer(330, {
      freq: 75,
      sustain: 0.04,
      release: 0.55,
      slide: -0.6,
      shape: 1,
    }),
    layer(330, { volume: 0.8, freq: 60, release: 0.4, shape: 4, filter: -500 }),
    layer(330, {
      volume: 0.15,
      freq: 233,
      release: 0.7,
      shape: 2,
      filter: -1500,
    }),
    // The clank of the gate, above the range that small speakers lose.
    layer(330, {
      volume: 0.8,
      freq: 196,
      sustain: 0.1,
      release: 0.35,
      shape: 2,
      filter: -1800,
    }),
    layer(330, {
      volume: 0.55,
      freq: 620,
      release: 0.3,
      shape: 1,
      modulation: 170,
    }),
  ),
  boss_appear: file(1, 'monstruo-aparece'),
  boss_warn_1: zzfx(
    1,
    layer(0, {
      freq: 55,
      attack: 0.5,
      sustain: 0.3,
      release: 0.09,
      shape: 2,
      slide: 0.35,
      tremolo: 0.6,
      repeat: 0,
      filter: -1400,
    }),
    layer(0, {
      volume: 0.7,
      freq: 58.5,
      attack: 0.55,
      sustain: 0.25,
      release: 0.09,
      shape: 2,
      slide: 0.4,
      filter: -1100,
    }),
    layer(100, {
      volume: 0.35,
      freq: 300,
      attack: 0.6,
      sustain: 0.1,
      release: 0.09,
      shape: 4,
      filter: -900,
    }),
  ),
  boss_warn_2: zzfx(
    0.92,
    layer(0, {
      volume: 0.55,
      freq: 120,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(170, {
      volume: 0.61,
      freq: 150,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(320, {
      volume: 0.67,
      freq: 135,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(455, {
      volume: 0.73,
      freq: 190,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(575, {
      volume: 0.79,
      freq: 170,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(680, {
      volume: 0.85,
      freq: 240,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(770, {
      volume: 0.91,
      freq: 215,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(850, {
      volume: 0.97,
      freq: 300,
      attack: 0.02,
      sustain: 0.04,
      release: 0.1,
      slide: 9,
      modulation: 13,
    }),
    layer(0, {
      volume: 0.3,
      freq: 75,
      attack: 0.6,
      sustain: 0.35,
      release: 0.15,
      shape: 1,
      filter: -500,
    }),
  ),
  boss_warn_3: zzfx(
    0.64,
    layer(0, {
      volume: 0.7,
      freq: 2200,
      attack: 0.03,
      sustain: 0.11,
      release: 0.07,
      shape: 4,
      noise: 2,
      filter: 1100,
    }),
    layer(0, {
      volume: 0.45,
      freq: 190,
      attack: 0.02,
      sustain: 0.1,
      release: 0.08,
      shape: 3,
      slide: -0.8,
      filter: -2200,
    }),
    layer(230, {
      volume: 0.85,
      freq: 2000,
      attack: 0.03,
      sustain: 0.11,
      release: 0.07,
      shape: 4,
      noise: 2,
      filter: 1100,
    }),
    layer(230, {
      volume: 0.45,
      freq: 165,
      attack: 0.02,
      sustain: 0.1,
      release: 0.08,
      shape: 3,
      slide: -0.8,
      filter: -2200,
    }),
    layer(455, {
      volume: 1,
      freq: 1800,
      attack: 0.03,
      sustain: 0.11,
      release: 0.07,
      shape: 4,
      noise: 2,
      filter: 1100,
    }),
    layer(455, {
      volume: 0.45,
      freq: 140,
      attack: 0.02,
      sustain: 0.1,
      release: 0.08,
      shape: 3,
      slide: -0.8,
      filter: -2200,
    }),
  ),
  boss_slam: zzfx(
    1,
    layer(0, { freq: 110, sustain: 0.04, release: 0.34, slide: -3, shape: 1 }),
    layer(0, {
      volume: 0.9,
      freq: 70,
      release: 0.25,
      shape: 4,
      filter: -900,
      noise: 0.5,
    }),
    layer(0, {
      volume: 0.4,
      freq: 1200,
      release: 0.07,
      shape: 4,
      filter: -3000,
    }),
  ),
  boss_drop_launch: zzfx(
    0.55,
    layer(0, {
      freq: 130,
      attack: 0.03,
      sustain: 0.06,
      release: 0.22,
      slide: 11,
      modulation: 17,
    }),
    layer(0, {
      volume: 0.45,
      freq: 500,
      attack: 0.08,
      release: 0.2,
      shape: 4,
      filter: -1100,
    }),
  ),
  boss_drop_land: zzfx(
    1,
    layer(0, { freq: 300, release: 0.16, slide: -13, shape: 1 }),
    layer(10, {
      volume: 0.9,
      freq: 500,
      sustain: 0.03,
      release: 0.24,
      shape: 4,
      filter: -1300,
      noise: 0.8,
    }),
    layer(150, { volume: 0.3, freq: 540, release: 0.07, slide: -15 }),
    layer(230, { volume: 0.2, freq: 420, release: 0.08, slide: -12 }),
  ),
  boss_wave: zzfx(
    0.72,
    layer(0, {
      freq: 60,
      attack: 0.2,
      sustain: 0.45,
      release: 0.45,
      shape: 4,
      filter: -700,
      noise: 0.4,
      tremolo: 0.5,
      repeat: 0.13,
    }),
    layer(0, {
      volume: 0.45,
      freq: 49,
      attack: 0.15,
      sustain: 0.3,
      release: 0.5,
      shape: 2,
      slide: 0.3,
      filter: -500,
    }),
  ),
  boss_tired: zzfx(
    0.82,
    layer(0, {
      volume: 0.6,
      freq: 170,
      attack: 0.08,
      sustain: 0.1,
      release: 0.35,
      shape: 2,
      slide: -1.6,
      filter: -700,
    }),
    layer(0, {
      volume: 0.35,
      freq: 420,
      attack: 0.15,
      release: 0.35,
      shape: 4,
      filter: -800,
    }),
    layer(330, {
      volume: 0.6,
      freq: 988,
      sustain: 0.04,
      release: 0.16,
      shape: 1,
    }),
    layer(450, {
      volume: 0.6,
      freq: 1319,
      sustain: 0.04,
      release: 0.25,
      shape: 1,
    }),
  ),
  boss_hurt: file(0.75, 'monstruo-herido'),
  boss_block: zzfx(
    0.88,
    layer(0, { freq: 1250, release: 0.16, shape: 1, modulation: 330 }),
    layer(0, { volume: 0.5, freq: 170, release: 0.1, shape: 1, slide: -2 }),
  ),
  boss_phase_2: file(1, 'monstruo-fase-2'),
  boss_defeat: file(1, 'monstruo-derrota'),
  victory: zzfx(
    0.78,
    layer(0, {
      volume: 0.8,
      freq: 294,
      attack: 0.02,
      sustain: 0.2,
      release: 0.3,
      shape: 1,
    }),
    layer(220, {
      volume: 0.8,
      freq: 370,
      attack: 0.02,
      sustain: 0.2,
      release: 0.3,
      shape: 1,
    }),
    layer(440, {
      volume: 0.8,
      freq: 440,
      attack: 0.02,
      sustain: 0.2,
      release: 0.3,
      shape: 1,
    }),
    layer(660, {
      volume: 0.9,
      freq: 587,
      attack: 0.02,
      sustain: 0.5,
      release: 0.9,
      shape: 1,
    }),
    layer(900, {
      volume: 0.4,
      freq: 880,
      attack: 0.02,
      sustain: 0.2,
      release: 0.8,
      shape: 0,
    }),
    layer(1150, {
      volume: 0.3,
      freq: 1175,
      attack: 0.02,
      sustain: 0.2,
      release: 1,
      shape: 0,
    }),
    layer(660, {
      volume: 0.6,
      freq: 147,
      attack: 0.02,
      sustain: 0.8,
      release: 1,
      shape: 0,
    }),
    layer(660, {
      volume: 0.4,
      freq: 370,
      attack: 0.02,
      sustain: 0.8,
      release: 1,
      shape: 0,
    }),
  ),
} satisfies Record<string, Sound>;

export type SoundId = keyof typeof SOUNDS;

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

/** Gain to play a sound with, for a volume setting from 0 to 10. */
export function gain(id: SoundId, setting: number): number {
  return (SOUNDS[id].volume * HEADROOM * setting) / VOLUME_STEPS;
}

/** Samples of a sound made in code, or null for a sound stored in a file. */
export function render(
  id: SoundId,
  build: BuildSamples,
): { samples: Float32Array; sampleRate: number } | null {
  const { source }: Sound = SOUNDS[id];
  if (source.kind === 'file') return null;
  if (source.kind === 'music') {
    return { samples: renderMusic(source.track), sampleRate: MUSIC_RATE };
  }
  const samples = mixLayers(source.layers, build, ZZFX_RATE);
  return { samples, sampleRate: ZZFX_RATE };
}
