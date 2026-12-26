/** A frame longer than this, such as a hidden tab, does not count in full. */
const MAX_FRAME_MS = 100;
const EPSILON = 1e-6;

/**
 * Turns frames of any length into fixed steps, so that the jump is the same on
 * every screen. A frame with a press always gets a step: the time is borrowed
 * from the next frames.
 */
export class StepClock {
  /** Time still to be simulated. Negative after running ahead. */
  private pending = 0;

  constructor(private readonly stepMs: number) {}

  /** Returns how many steps to run in this frame. */
  advance(frameMs: number, urgent: boolean): number {
    this.pending += Math.min(frameMs, MAX_FRAME_MS);
    let steps = 0;
    while (this.pending > EPSILON || (urgent && steps === 0)) {
      this.pending -= this.stepMs;
      steps++;
    }
    return steps;
  }

  /** Where to draw between the previous step (0) and the last one (1). */
  get blend(): number {
    return Math.max(0, Math.min(1, 1 + this.pending / this.stepMs));
  }
}
