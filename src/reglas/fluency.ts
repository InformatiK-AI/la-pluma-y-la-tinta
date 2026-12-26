// How smooth the game runs, for ?medir=1. The goal is in docs/propuesta.md,
// section 8: 95 % of the frames in 20 ms or less.
export const SMOOTH_FRAME_MS = 20;
export const SMOOTH_GOAL = 0.95;
/** Loading and the first drawings are not the game running. */
const WARM_UP_MS = 1000;
/** Fewer frames than this say little. */
const MIN_MEASURED_MS = 10_000;

export interface FluencyResult {
  /** Part of the frames, from 0 to 1. */
  smooth: number;
  framesPerSecond: number;
  worstMs: number;
  measuredMs: number;
  /** Null while there is too little to judge. */
  passed: boolean | null;
}

export class Fluency {
  private last: number | null = null;
  private warmMs = 0;
  private frames = 0;
  private smooth = 0;
  private worstMs = 0;
  private measuredMs = 0;

  /** Call on every frame, with the time the browser gives to it. */
  frame(timeMs: number): void {
    const length = this.last === null ? null : timeMs - this.last;
    this.last = timeMs;
    if (length === null || length <= 0) return;
    if (this.warmMs < WARM_UP_MS) {
      this.warmMs += length;
      return;
    }
    this.frames++;
    this.measuredMs += length;
    this.worstMs = Math.max(this.worstMs, length);
    if (length <= SMOOTH_FRAME_MS) this.smooth++;
  }

  /** The browser stops drawing a hidden tab: that wait is not a slow frame. */
  skip(): void {
    this.last = null;
  }

  get result(): FluencyResult {
    const smooth = this.frames > 0 ? this.smooth / this.frames : 0;
    return {
      smooth,
      framesPerSecond:
        this.frames > 0 ? (this.frames * 1000) / this.measuredMs : 0,
      worstMs: this.worstMs,
      measuredMs: this.measuredMs,
      passed: this.measuredMs < MIN_MEASURED_MS ? null : smooth >= SMOOTH_GOAL,
    };
  }
}
