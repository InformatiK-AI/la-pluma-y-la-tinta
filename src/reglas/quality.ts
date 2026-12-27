// Which effects a slow computer can afford. It only looks at the length of the
// frames, and nothing of it changes how the game is played.

/** Below this, for that many seconds in a row, some effects are given up. */
const MIN_FPS = 45;
const SLOW_SECONDS = 3;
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
  private slowSeconds = 0;

  /** Call on every frame with its length. True when the level has changed. */
  frame(lengthMs: number): boolean {
    if (this.level >= LOWEST_QUALITY || lengthMs > STOP_MS) return false;
    if (this.warmMs < WARM_UP_MS) {
      this.warmMs += lengthMs;
      return false;
    }
    this.windowMs += lengthMs;
    this.frames++;
    if (this.windowMs < 1000) return false;
    const slow = (this.frames * 1000) / this.windowMs < MIN_FPS;
    this.slowSeconds = slow ? this.slowSeconds + 1 : 0;
    this.windowMs = 0;
    this.frames = 0;
    if (this.slowSeconds < SLOW_SECONDS) return false;
    this.level++;
    this.slowSeconds = 0;
    this.warmMs = 0;
    return true;
  }
}
