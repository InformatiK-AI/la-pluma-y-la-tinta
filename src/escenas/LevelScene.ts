import Phaser from 'phaser';
import { StepClock } from '../reglas/clock';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  type Difficulty,
  SCREEN,
} from '../reglas/contract';
import { isWon } from '../reglas/fight';
import {
  ARENA_X,
  CHECKPOINT_TEXT_MS,
  createLevel,
  fightTextOf,
  followX,
  isDefeated,
  type Level,
  retryLevel,
  stepLevel,
} from '../reglas/level';
import type { Page } from '../reglas/menu';
import { isStriking, type Mouse, STEP_MS } from '../reglas/mouse';
import { type TextId, textFor } from '../reglas/texts';
import { Bloom, findEyes } from './Bloom';
import { Devices } from './devices';
import { FightView } from './FightView';
import { Grade } from './Grade';
import { tell } from './gameEvents';
import { INK, PUDDLE_INK, PUDDLE_LIGHT, writeText } from './grey';
import { Library } from './Library';
import { type Journey, MENU, type MenuData } from './MenuScene';
import { LastFrame } from './Mirrors';
import { MouseView } from './MouseView';
import { playControls as CONTROLS } from './settings';
import { Trail } from './Trail';

/** Events of the game. `restarted` comes with the new Level. */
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

declare global {
  /** Read by the browser tests. The game never uses it. */
  var greyLevel:
    | { level: Level; frame: () => string; text: () => string }
    | undefined;
}

/**
 * The whole level in the sunken library, and the fight at its end. The menus go
 * over it.
 */
export class LevelScene extends Phaser.Scene implements Journey {
  private level!: Level;
  private clock!: StepClock;
  private devices!: Devices<'pause'>;
  private view!: MouseView;
  private library!: Library;
  private fight!: FightView;
  private lastFrame!: LastFrame;
  private trails!: { mouse: Trail; monster: Trail };
  private bloom!: Bloom;
  private grade!: Grade;
  private eyes!: ReturnType<typeof findEyes>;
  private plate!: Phaser.GameObjects.Image;
  private hud!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Text;
  private previous!: { mouse: Mouse; x: number; y: number };
  /** From 0, following the mouse, to 1, fixed in the final room. */
  private closing = 0;

  constructor() {
    super('Level');
  }

  preload(): void {
    MouseView.preload(this);
    Library.preload(this);
    FightView.preload(this);
  }

  create(): void {
    this.clock = new StepClock(STEP_MS);
    this.devices = new Devices(this, CONTROLS);

    // The camera shakes, and what is out of the drawing must not be paper.
    this.cameras.main.setBackgroundColor(OUTLINE);
    this.library = new Library(this);
    this.fight = new FightView(this);
    this.view = new MouseView(this);
    this.library.shade(this.fight.sprite, 330);
    this.library.shade(this.view.sprite, 96);
    this.trails = {
      mouse: new Trail(this, this.view.sprite, 0.42),
      monster: new Trail(this, this.fight.sprite, 0.3),
    };
    this.library.addFront();
    // Under the health bar of the monster and its attacks.
    this.plate = this.library.addPlate(SCREEN.width / 2, 106, 1000, 150);
    this.fight.addFront();
    this.addGlow();
    this.lastFrame = new LastFrame(this);
    this.writeSigns();

    this.hud = this.add.graphics().setScrollFactor(0);
    this.text = writeText(this, SCREEN.width / 2, 104, '', 40)
      .setColor(BONE)
      .setStroke(INK, 5)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setAlpha(0);
    // Keep it the last one: its second camera, the one of the texts, ignores
    // only what exists by now. What is made later would be drawn twice.
    this.grade = new Grade(this, [this.fight.bar, this.hud, this.text]);

    this.begin(DEFAULT_DIFFICULTY);
    this.listen();
    this.openMenu('title');
  }

  override update(time: number, delta: number): void {
    const { pressed, move } = this.devices.read();
    if (pressed.has('pause')) {
      this.openMenu('pause');
      return;
    }
    const { level } = this;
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
      for (const event of level.events) {
        tell(this.game, event);
        this.fight.hear(event, level);
        this.library.hear(event, level);
      }
    }
    this.draw(time, delta);
    if (isDefeated(level)) this.openMenu('defeat');
    if (level.fight && isWon(level.fight)) {
      this.game.events.emit(JOURNEY.finished);
      this.openMenu('win');
    }
  }

  get difficulty(): Difficulty {
    return this.level.difficulty;
  }

  begin(difficulty: Difficulty): void {
    // The attempts are of the page, not of each journey.
    this.level = createLevel(difficulty, this.level?.attempt);
    this.closing = 0;
    this.text.setAlpha(0);
    this.library.restart(this.level);
    this.remember();
    this.game.events.emit(JOURNEY.restarted, this.level);
    globalThis.greyLevel = {
      level: this.level,
      frame: () => this.view.sprite.frame.name,
      text: () => this.text.text,
    };
  }

  retry(difficulty: Difficulty): void {
    retryLevel(this.level, difficulty);
  }

  resume(): void {
    this.scene.resume();
  }

  /** Everything stops until the menu calls resume(). */
  private openMenu(page: Page): void {
    this.scene.pause();
    // The tip would show through the title of the menu.
    this.showText(false);
    const data: MenuData = { page, journey: this };
    this.scene.launch(MENU, data);
  }

  private listen(): void {
    const { HIDDEN } = Phaser.Core.Events;
    const { RESUME, SHUTDOWN } = Phaser.Scenes.Events;
    const onHidden = () => {
      if (this.scene.isActive()) this.openMenu('pause');
    };
    const onResume = () => {
      this.devices.forget();
      this.showText(true);
    };
    this.game.events.on(HIDDEN, onHidden);
    this.events.on(RESUME, onResume);
    this.events.once(SHUTDOWN, () => {
      this.game.events.off(HIDDEN, onHidden);
      this.events.off(RESUME, onResume);
    });
  }

  private showText(shown: boolean): void {
    this.text.setVisible(shown);
    this.plate.setVisible(shown);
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
    this.fight.draw(level, time, delta, this.clock.blend);

    this.library.draw(level, time, delta);
    const { sprite } = this.fight;
    this.bloom.draw({ sprite, eyes: this.eyes.get(sprite.frame.name) });
    this.lastFrame.draw();
    const { fight } = level;
    this.trails.mouse.draw(delta, isStriking(mouse));
    this.trails.monster.draw(delta, fight?.state === 'attack');
    this.grade.draw(mouse.x, this.cameras.main.scrollX, delta);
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

  private addGlow(): void {
    this.bloom = new Bloom(this);
    this.bloom.addTo();
    this.eyes = findEyes(this, this.fight.sprite.texture.key);
    for (const [image, power] of this.library.shining) {
      this.bloom.add(image, power);
    }
    for (const image of this.view.shining) this.bloom.add(image);
  }

  /** Provisional texts, carved in the ground. */
  private writeSigns(): void {
    for (const [x, text] of STRETCHES) {
      writeText(this, x, 662, text, 24).setColor(CARVED).setAlpha(0.8);
    }
  }

  /** Health in drops of ink, and the charge beside it. */
  private drawHud(time: number): void {
    const { mouse, healthShown, difficulty } = this.level;
    this.hud.clear();
    let x = 44;
    if (healthShown) {
      const full = DIFFICULTIES[difficulty].mouseHealth;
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
    const id: TextId | null =
      tip ?? fightTextOf(this.level) ?? (saying ? 'checkpoint' : null);
    const change = delta / TEXT_FADE_MS;
    if (id) this.text.setText(textFor(id, CONTROLS, this.devices.device));
    this.text.setAlpha(
      Phaser.Math.Clamp(this.text.alpha + (id ? change : -change), 0, 1),
    );
    this.plate.setAlpha(this.text.alpha);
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
