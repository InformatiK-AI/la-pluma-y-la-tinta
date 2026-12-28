// Blur of the mouse when it moves fast: its last poses, each one fainter, are
// left behind it for a few hundredths of a second. The monster has none: its
// poses are so far apart that they would be seen as a second monster.
import type Phaser from 'phaser';
import { effectOn } from './effects';

const GHOSTS = 5;
const STRONGEST = 0.42;
/** Time between two poses, and how far apart they are when it is fast. */
const EVERY_MS = 17;
const FAR = { from: 3.5, to: 11 } as const;

interface Pose {
  x: number;
  y: number;
  frame: string;
  flip: boolean;
}

export class Trail {
  private readonly ghosts: Phaser.GameObjects.Image[];
  private poses: Pose[] = [];
  private wait = 0;
  private strength = 0;

  /** Right behind the sprite. */
  constructor(
    scene: Phaser.Scene,
    private readonly sprite: Phaser.GameObjects.Sprite,
  ) {
    this.ghosts = Array.from({ length: GHOSTS }, () => {
      const ghost = scene.add
        .image(0, 0, sprite.texture.key, sprite.frame.name)
        .setVisible(false);
      scene.children.moveBelow(ghost, sprite);
      return ghost;
    });
  }

  /** `striking` is for a blow, whose body stays where it is. */
  draw(delta: number, striking: boolean): void {
    const { sprite, poses } = this;
    const [last] = poses;
    const moved = last
      ? Math.hypot(sprite.x - last.x, sprite.y - last.y) /
        Math.max(1, this.wait / EVERY_MS)
      : 0;
    // It has been taken to another place.
    if (moved > 90) this.poses = [];
    const fast = Math.min(
      1,
      Math.max(0, (moved - FAR.from) / (FAR.to - FAR.from)),
    );
    const wanted = striking ? 1 : fast;
    this.strength += (wanted - this.strength) * Math.min(1, delta / 45);
    this.wait += delta;
    if (!last || this.wait >= EVERY_MS) {
      this.wait = 0;
      this.poses.unshift({
        ...{ x: sprite.x, y: sprite.y, frame: sprite.frame.name },
        flip: sprite.flipX,
      });
      this.poses.length = Math.min(this.poses.length, GHOSTS + 1);
    }
    const on = effectOn('motion') && this.strength > 0.05;
    for (const [i, ghost] of this.ghosts.entries()) {
      const pose = this.poses[i + 1];
      ghost.setVisible(on && pose !== undefined);
      if (!on || !pose) continue;
      ghost
        .setFrame(pose.frame)
        .setPosition(pose.x, pose.y)
        .setFlipX(pose.flip)
        .setAlpha(STRONGEST * this.strength * (1 - i / GHOSTS));
    }
  }
}
