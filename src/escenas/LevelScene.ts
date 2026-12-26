import Phaser from 'phaser';
import {
  type Action,
  type Controls,
  DEFAULT_CONTROLS,
  key,
  padControls,
} from '../reglas/actions';
import { StepClock } from '../reglas/clock';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, SCREEN } from '../reglas/contract';
import {
  ARENA_X,
  CHECKPOINT_TEXT_MS,
  createLevel,
  followX,
  type Level,
  MONSTER_BOX,
  stepLevel,
} from '../reglas/level';
import { type Mouse, STEP_MS } from '../reglas/mouse';
import { type TextId, textFor } from '../reglas/texts';
import { Devices } from './devices';
import { INK, PUDDLE_INK, PUDDLE_LIGHT, signalReady, writeText } from './grey';
import { Library } from './Library';
import { MouseView } from './MouseView';

/** Events of the game, heard by whoever measures the journey. */
export const JOURNEY = {
  finished: 'journey-finished',
  restarted: 'journey-restarted',
} as const;

/** Light texts: the top of the library is dark. */
const BONE = '#f3ead0';
const CARVED = '#b3a88a';
const LIFE = 0xf3ead0;
const LIFE_LOST = 0x3a372f;
const OUTLINE = 0x12110e;
const CAMERA_CLOSE_MS = 600;
const TEXT_FADE_MS = 250;
const STRETCHES = [
  [160, 'Tramo 1: entrada'],
  [3260, 'Tramo 2: primer charco'],
  [5820, 'Tramo 3: la mancha que cierra el paso'],
  [7740, 'Tramo 4: sala silenciosa'],
  [9020, 'Tramo 5: sala final'],
] as const;

/** Enter is not another action, so nobody restarts by accident. */
const CONTROLS: Controls<Action | 'restart'> = {
  ...DEFAULT_CONTROLS,
  restart: [key('Enter'), padControls.button(9)],
};

declare global {
  /** Read by the browser tests. The game never uses it. */
  var greyLevel:
    | { level: Level; frame: () => string; text: () => string }
    | undefined;
}

/** The whole level, in the sunken library. */
export class LevelScene extends Phaser.Scene {
  private level!: Level;
  private clock!: StepClock;
  private devices!: Devices<'restart'>;
  private view!: MouseView;
  private library!: Library;
  private plate!: Phaser.GameObjects.Image;
  private endingPlate!: Phaser.GameObjects.Image;
  private hud!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Text;
  private ending!: Phaser.GameObjects.Text;
  private previous!: { mouse: Mouse; x: number; y: number };
  /** From 0, following the mouse, to 1, fixed in the final room. */
  private closing = 0;

  constructor() {
    super('Level');
  }

  preload(): void {
    MouseView.preload(this);
    Library.preload(this);
  }

  create(): void {
    this.clock = new StepClock(STEP_MS);
    this.devices = new Devices(this, CONTROLS);

    this.library = new Library(this);
    this.view = new MouseView(this);
    this.library.addFront();
    this.writeSigns();

    this.hud = this.add.graphics().setScrollFactor(0);
    this.plate = this.library.addPlate(SCREEN.width / 2, 106, 1000, 150);
    this.text = writeText(this, SCREEN.width / 2, 104, '', 40)
      .setColor(BONE)
      .setStroke(INK, 5)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setAlpha(0);
    this.endingPlate = this.library.addPlate(480, 152, 900, 230);
    this.ending = writeText(this, 480, 150, '', 40)
      .setColor(BONE)
      .setStroke(INK, 5)
      .setOrigin(0.5)
      .setAlign('center')
      .setScrollFactor(0);

    this.begin();
    signalReady(this);
  }

  override update(time: number, delta: number): void {
    const { pressed, move } = this.devices.read();
    if (this.level.arenaClosed && pressed.has('restart')) {
      this.begin();
      this.game.events.emit(JOURNEY.restarted);
    }
    const { level } = this;
    const wasClosed = level.arenaClosed;
    const steps = this.clock.advance(delta, pressed.size > 0);
    for (let i = 0; i < steps; i++) {
      this.remember();
      // A press belongs to the first step only.
      const now = i === 0;
      stepLevel(level, {
        move,
        jump: now && pressed.has('jump'),
        hit: now && pressed.has('hit'),
        absorb: now && pressed.has('absorb'),
      });
    }
    if (level.arenaClosed && !wasClosed) {
      this.game.events.emit(JOURNEY.finished);
    }
    this.draw(time, delta);
  }

  private begin(): void {
    this.level = createLevel();
    this.closing = 0;
    this.text.setAlpha(0);
    this.library.restart(this.level);
    this.remember();
    globalThis.greyLevel = {
      level: this.level,
      frame: () => this.view.sprite.frame.name,
      text: () => this.text.text,
    };
  }

  private remember(): void {
    const { mouse } = this.level;
    this.previous = { mouse, x: mouse.x, y: mouse.y };
  }

  private draw(time: number, delta: number): void {
    const { level, previous } = this;
    const { mouse } = level;
    // A mouse that has just come back does not slide from its old place.
    const blend = previous.mouse === mouse ? this.clock.blend : 1;
    const { Linear } = Phaser.Math;
    const x = Linear(previous.x, mouse.x, blend);
    this.view.draw(mouse, x, Linear(previous.y, mouse.y, blend), time);
    this.moveCamera(x, delta);

    this.library.draw(level, time, delta);
    this.drawHud(time);
    this.writeTexts(delta);
  }

  private moveCamera(x: number, delta: number): void {
    this.closing = this.level.arenaClosed
      ? Math.min(1, this.closing + delta / CAMERA_CLOSE_MS)
      : 0;
    const share = Phaser.Math.Easing.Sine.InOut(this.closing);
    this.cameras.main.scrollX = Phaser.Math.Linear(followX(x), ARENA_X, share);
  }

  /** Provisional texts, carved in the ground and over the monster's place. */
  private writeSigns(): void {
    for (const [x, text] of STRETCHES) {
      writeText(this, x, 662, text, 24).setColor(CARVED).setAlpha(0.8);
    }
    const { left, right, top, bottom } = MONSTER_BOX;
    const [x, y] = [(left + right) / 2, Phaser.Math.Linear(top, bottom, 0.66)];
    writeText(this, x, y, 'Aquí estará\nel monstruo', 30)
      .setOrigin(0.5)
      .setAlign('center')
      .setColor(BONE);
  }

  /** Health in drops of ink, and the charge beside it. */
  private drawHud(time: number): void {
    const { mouse, healthShown } = this.level;
    this.hud.clear();
    let x = 44;
    if (healthShown) {
      const full = DIFFICULTIES[DEFAULT_DIFFICULTY].mouseHealth;
      for (let i = 0; i < full; i++) {
        drop(this.hud, x, 52, 1, OUTLINE);
        drop(this.hud, x, 53, 0.78, i < mouse.health ? LIFE : LIFE_LOST);
        x += 40;
      }
      x += 16;
    }
    if (!mouse.charged) return;
    const pulse = 1 + 0.08 * Math.sin(time / 130);
    this.hud
      .fillStyle(OUTLINE, 0.75)
      .fillCircle(x, 50, 27 * pulse)
      .lineStyle(3, PUDDLE_LIGHT)
      .strokeCircle(x, 50, 27 * pulse);
    drop(this.hud, x, 53, 0.9 * pulse, PUDDLE_INK);
    drop(this.hud, x, 56, 0.4 * pulse, PUDDLE_LIGHT);
  }

  private writeTexts(delta: number): void {
    const { tip, checkpointMs, arenaClosed } = this.level;
    const saying =
      checkpointMs !== null &&
      checkpointMs < CHECKPOINT_TEXT_MS &&
      !arenaClosed;
    const id: TextId | null = tip ?? (saying ? 'checkpoint' : null);
    const change = delta / TEXT_FADE_MS;
    if (id) this.text.setText(textFor(id, CONTROLS, this.devices.device));
    this.text.setAlpha(
      Phaser.Math.Clamp(this.text.alpha + (id ? change : -change), 0, 1),
    );
    // The ending takes its place.
    if (arenaClosed) this.text.setAlpha(0);
    this.plate.setAlpha(this.text.alpha);
    this.ending.setVisible(arenaClosed);
    this.endingPlate.setVisible(arenaClosed);
    if (!arenaClosed) return;
    this.ending.setText([
      textFor('end_title', CONTROLS, this.devices.device),
      textFor('end_restart', CONTROLS, this.devices.device),
    ]);
  }
}

/** A drop of ink centred near (x, y), about 44 px high at size 1. */
function drop(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  colour: number,
): void {
  graphics
    .fillStyle(colour)
    .fillCircle(x, y, 15 * size)
    .fillTriangle(
      x - 13.4 * size,
      y - 7 * size,
      x + 13.4 * size,
      y - 7 * size,
      x,
      y - 30 * size,
    );
}
