// zzfx ships without types. Only the sample builder is used.
declare module 'zzfx' {
  export const ZZFX: {
    sampleRate: number;
    buildSamples(...parameters: number[]): Float32Array;
  };
}
