// Rain behind the windows and through the cracks of the roof. It is thin, pale
// and quick: the ink that can be absorbed is blue and lies still, and the drop
// of the monster is large, black and has a shadow.
import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { effectOn } from './effects';
import { some } from './haze';
import { CRACK_LEAN, CRACKS, DEPTHS, PANES } from './libraryMap';

const STREAK = 'rain-streak';
const PALE = 0xc6cdb4;
const PER_CRACK = 30;
const PER_PANE = 18;
const { ADD } = Phaser.BlendModes;
type Image = Phaser.GameObjects.Image;

function createStreak(scene: Phaser.Scene): void {
  if (scene.textures.exists(STREAK)) return;
  const canvas = scene.textures.createCanvas(STREAK, 4, 64);
  if (!canvas) return;
  const { context } = canvas;
  const shine = context.createLinearGradient(0, 0, 0, 64);
  shine.addColorStop(0, 'rgba(226, 232, 210, 0)');
  shine.addColorStop(0.75, 'rgba(226, 232, 210, .55)');
  shine.addColorStop(1, 'rgba(240, 244, 226, .95)');
  context.fillStyle = shine;
  context.fillRect(1, 0, 2, 64);
  canvas.refresh();
}

export class Rain {
  private readonly panes: Image[][] = [];
  private readonly falls: Image[][] = [];

  constructor(private readonly scene: Phaser.Scene) {
    createStreak(scene);
  }

  /** Right over the wall: everything else hides it. */
  addToWindows(): void {
    for (const _ of PANES) {
      this.panes.push(
        Array.from({ length: PER_PANE }, () =>
          this.scene.add
            .image(0, 0, STREAK)
            .setScrollFactor(DEPTHS.wall, 1)
            .setRotation(0.16),
        ),
      );
    }
  }

  /** Behind the mouse and over the darkness, to be seen in the dark. */
  addToCracks(): void {
    for (const _ of CRACKS) {
      this.falls.push(
        Array.from({ length: PER_CRACK }, () =>
          this.scene.add
            .image(0, 0, STREAK)
            .setOrigin(0.5, 1)
            .setBlendMode(ADD)
            .setRotation(CRACK_LEAN),
        ),
      );
    }
  }

  /** `floorAt` is what stops the rain at a place, and `rings` where it hits. */
  draw(
    time: number,
    floorAt: (x: number) => number,
    rings: Phaser.GameObjects.Graphics | undefined,
  ): void {
    const on = effectOn('rain');
    const { scrollX } = this.scene.cameras.main;
    for (const [i, streaks] of this.panes.entries()) {
      const { x, y, wide, high, round } = PANES[i];
      const place = x - scrollX * DEPTHS.wall;
      const seen = on && place > -wide && place < SCREEN.width + wide;
      for (const [k, streak] of streaks.entries()) {
        streak.setVisible(seen);
        if (!seen) continue;
        const own = i * 31 + k;
        const life = time / (340 + 190 * some(own)) + some(own + 7);
        const side = 2 * some(own + 3.7 * Math.floor(life)) - 1;
        // As much height as the window has at this side.
        const tall = round ? high * Math.sqrt(1 - side * side * 0.94) : high;
        const down = (life % 1) * 2 - 1;
        streak
          .setPosition(x + side * wide - down * tall * 0.16, y + down * tall)
          .setScale(1.2, 0.7 + 0.4 * some(own + 11))
          .setAlpha(0.95 * (1 - down * down));
      }
    }
    for (const [i, streaks] of this.falls.entries()) {
      const { x, wide } = CRACKS[i];
      const seen = on && x > scrollX - 120 && x < scrollX + SCREEN.width + 120;
      for (const [k, streak] of streaks.entries()) {
        streak.setVisible(seen);
        if (seen) this.fall(streak, i * 47 + k, x, wide, time, floorAt, rings);
      }
    }
  }

  private fall(
    streak: Image,
    own: number,
    middle: number,
    wide: number,
    time: number,
    floorAt: (x: number) => number,
    rings: Phaser.GameObjects.Graphics | undefined,
  ): void {
    // One part of its life falling, and the rest as a splash.
    const life = time / (620 + 260 * some(own)) + some(own + 5);
    const share = (some(own + 2.3 * Math.floor(life)) - 0.5) * 2;
    const x = middle + share * wide * 0.9;
    const floor = floorAt(x);
    const age = life % 1;
    const down = Math.min(1, age / 0.7);
    const y = -20 + (floor + 20) * down;
    const falling = age < 0.7;
    streak
      .setVisible(falling)
      .setPosition(x + CRACK_LEAN * (floor - y), y)
      .setScale(0.8, 0.9 + 0.6 * some(own + 9))
      .setAlpha(0.6 + 0.4 * some(own + 13));
    if (falling || !rings) return;
    const open = (age - 0.7) / 0.3;
    rings
      .lineStyle(1.5, PALE, 0.7 * (1 - open))
      .strokeEllipse(x, floor + 2, 4 + 22 * open, 1 + 4 * open, 14)
      .fillStyle(PALE, 0.8 * (1 - open));
    for (const way of [-1, 1]) {
      rings.fillCircle(
        x + way * (3 + 11 * open),
        floor - 13 * Math.sin(Math.PI * Math.min(1, 0.2 + open * 0.8)),
        1.4,
      );
    }
  }
}
