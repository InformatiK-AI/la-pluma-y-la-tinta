// Which effects a slow computer can afford. It only looks at the length of the
// frames, and nothing of it changes how the game is played.

/**
 * The goal of docs/propuesta.md, section 8, is 95 % of the frames in 20 ms or
 * less. The room on top is for the clock of the browser, for screens of 50 Hz
 * and for a few late frames.
 */
const LATE_MS = 22;
const LATE_SHARE = 0.1;
/** Seconds in a row out of the goal before some effects are given up. */
const SLOW_SECONDS = 4;
/**
 * A screen of 30 Hz never gives a frame shorter than this. A slow game in a
 * faster screen gives some, at least while it loads and draws little.
 */
const SHORT_MS = 25;
const SHORT_FRAMES = 3;
const LATE_AT_30_HZ_MS = 40;
/** Loading and compiling are not the game running. */
const WARM_UP_MS = 800;
/** A longer frame is a hidden tab or a stop of the computer. */
const STOP_MS = 1000;

/** 0 has everything; the last level draws as before the effects. */
export const LOWEST_QUALITY = 2;

export class Quality {
  level = 0;
  private warmMs = 0;
  private windowMs = 0;
  private frames = 0;
  private late = 0;
  private short = 0;
  private slowSeconds = 0;

  /** Call on every frame with its length. True when the level has changed. */
  frame(lengthMs: number): boolean {
    if (this.level >= LOWEST_QUALITY || lengthMs > STOP_MS) return false;
    if (lengthMs < SHORT_MS) this.short++;
    if (this.warmMs < WARM_UP_MS) {
      this.warmMs += lengthMs;
      return false;
    }
    this.windowMs += lengthMs;
    this.frames++;
    const limit = this.short < SHORT_FRAMES ? LATE_AT_30_HZ_MS : LATE_MS;
    if (lengthMs > limit) this.late++;
    if (this.windowMs < 1000) return false;
    const slow = this.late > this.frames * LATE_SHARE;
    this.slowSeconds = slow ? this.slowSeconds + 1 : 0;
    this.windowMs = 0;
    this.frames = 0;
    this.late = 0;
    if (this.slowSeconds < SLOW_SECONDS) return false;
    this.level++;
    this.slowSeconds = 0;
    this.warmMs = 0;
    return true;
  }
}
