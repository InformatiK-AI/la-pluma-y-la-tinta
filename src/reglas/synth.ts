// Turns the code recipes of sounds.ts into samples. No Phaser and no audio
// device: the game, the tests and the listening page share this code.

/** One ZzFX call, placed `at` ms from the start of the sound. */
export type Layer = { at: number; params: number[] };

export type BuildSamples = (...parameters: number[]) => Float32Array;

/** Named subset of the ZzFX parameters, in the units ZzFX uses. */
export type Zzfx = {
  volume?: number;
  freq: number;
  attack?: number;
  sustain?: number;
  release?: number;
  shape?: number;
  curve?: number;
  slide?: number;
  deltaSlide?: number;
  jump?: number;
  jumpTime?: number;
  repeat?: number;
  noise?: number;
  modulation?: number;
  crush?: number;
  delay?: number;
  sustainVolume?: number;
  decay?: number;
  tremolo?: number;
  filter?: number;
};

export function layer(at: number, p: Zzfx): Layer {
  return {
    at,
    // Randomness is always 0, so every player hears the same sound.
    params: [
      p.volume ?? 1,
      0,
      p.freq,
      p.attack ?? 0,
      p.sustain ?? 0,
      p.release ?? 0.1,
      p.shape ?? 0,
      p.curve ?? 1,
      p.slide ?? 0,
      p.deltaSlide ?? 0,
      p.jump ?? 0,
      p.jumpTime ?? 0,
      p.repeat ?? 0,
      p.noise ?? 0,
      p.modulation ?? 0,
      p.crush ?? 0,
      p.delay ?? 0,
      p.sustainVolume ?? 1,
      p.decay ?? 0,
      p.tremolo ?? 0,
      p.filter ?? 0,
    ],
  };
}

/** Peak of every built sound. The volume of each event sets how loud it is. */
export const PEAK = 0.9;

export function normalize(samples: Float32Array): Float32Array {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak > 0) {
    for (let i = 0; i < samples.length; i++) samples[i] *= PEAK / peak;
  }
  return samples;
}

export function mixLayers(
  layers: readonly Layer[],
  build: BuildSamples,
  sampleRate: number,
): Float32Array {
  const parts = layers.map(({ at, params }) => ({
    start: Math.round((at / 1000) * sampleRate),
    samples: build(...params),
  }));
  const length = Math.max(...parts.map((p) => p.start + p.samples.length));
  const out = new Float32Array(length);
  for (const { start, samples } of parts) {
    for (let i = 0; i < samples.length; i++) out[start + i] += samples[i];
  }
  // A short fade so that no sound ends on a click.
  const fade = Math.min(Math.round(sampleRate * 0.005), length);
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  return normalize(out);
}
