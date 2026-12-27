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
  BLOCKS,
  BLOTS,
  type BlotName,
  CHECKPOINT_TEXT_MS,
  CHECKPOINT_X,
  cracksOf,
  createLevel,
  FLOORS,
  fightTextOf,
  followX,
  GATE,
  GROUND,
  isDefeated,
  LEVEL_WIDTH,
  type Level,
  PUDDLES,
  retryLevel,
  stepLevel,
} from '../reglas/level';
import type { Page } from '../reglas/menu';
import { type Mouse, STEP_MS } from '../reglas/mouse';
import { type TextId, textFor } from '../reglas/texts';
import { Devices } from './devices';
import { FightView } from './FightView';
import { tell } from './gameEvents';
import {
  drawBreakable,
  drawPuddle,
  drawStone,
  PUDDLE_INK,
  PUDDLE_LIGHT,
  STONE,
  STONE_DARK,
  STONE_LIGHT,
  writeText,
} from './grey';
import { type Journey, MENU, type MenuData } from './MenuScene';
import { MouseView } from './MouseView';
import { playControls as CONTROLS } from './settings';

/** Events of the game. `restarted` comes with the new Level. */
export const JOURNEY = {
  finished: 'journey-finished',
  restarted: 'journey-restarted',
} as const;

/** Lighter than the mouse, which stands in front of it. */
const BLOT_COLOUR = 0x4f5a66;
const LIFE = 0x2b2822;
const SHELF = 0xd9ccae;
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

/** The whole level, and the fight at its end. The menus go over it. */
export class LevelScene extends Phaser.Scene implements Journey {
  private level!: Level;
  private clock!: StepClock;
  private devices!: Devices<'pause'>;
  private view!: MouseView;
  private fight!: FightView;
  private puddles!: Phaser.GameObjects.Graphics;
  private blots!: Record<BlotName, Phaser.GameObjects.Graphics>;
  private inkwell!: Phaser.GameObjects.Graphics;
  private gate!: Phaser.GameObjects.Graphics;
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
    FightView.preload(this);
  }

  create(): void {
    this.clock = new StepClock(STEP_MS);
    this.devices = new Devices(this, CONTROLS);

    this.drawPlace();
    this.inkwell = this.add.graphics();
    this.blots = { thin: this.add.graphics(), big: this.add.graphics() };
    this.gate = this.add.graphics();
    // The screen ends where the wall does, so a strip of it stays in view.
    drawStone(this.gate, { ...GATE, right: GATE.right + 12, top: 0 });
    this.fight = new FightView(this);
    this.view = new MouseView(this);
    this.puddles = this.add.graphics();
    this.fight.addFront();

    this.hud = this.add.graphics().setScrollFactor(0);
    this.text = writeText(this, SCREEN.width / 2, 104, '', 40)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setAlpha(0);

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
    const data: MenuData = { page, journey: this };
    this.scene.launch(MENU, data);
  }

  private listen(): void {
    const { HIDDEN } = Phaser.Core.Events;
    const { RESUME, SHUTDOWN } = Phaser.Scenes.Events;
    const onHidden = () => {
      if (this.scene.isActive()) this.openMenu('pause');
    };
    const onResume = () => this.devices.forget();
    this.game.events.on(HIDDEN, onHidden);
    this.events.on(RESUME, onResume);
    this.events.once(SHUTDOWN, () => {
      this.game.events.off(HIDDEN, onHidden);
      this.events.off(RESUME, onResume);
    });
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

    this.puddles.clear();
    for (const [i, puddle] of PUDDLES.entries()) {
      const ready = level.puddles[i] === null;
      drawPuddle(this.puddles, puddle, GROUND, ready, time);
    }
    for (const name of Object.keys(BLOTS) as BlotName[]) {
      const { health, sinceHitMs } = level.blots[name];
      const cracks = cracksOf(name, health);
      const state = { health, sinceHitMs, cracks };
      drawBreakable(this.blots[name], BLOTS[name].box, state, BLOT_COLOUR);
      // A broken blot never returns.
      this.blots[name].setVisible(health > 0);
    }
    this.gate.setVisible(level.arenaClosed);
    this.drawInkwell(level.checkpointMs !== null, time);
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

  /** What never changes. */
  private drawPlace(): void {
    // Faint shelves behind, so that the movement can be seen on flat ground.
    const back = this.add.graphics().setScrollFactor(0.5, 1);
    back.fillStyle(SHELF);
    for (let x = 80; x < LEVEL_WIDTH / 2 + SCREEN.width; x += 320) {
      back.fillRect(x, 180 + ((x / 320) % 3) * 30, 28, GROUND - 180);
    }
    const stone = this.add.graphics();
    for (const rect of [...FLOORS, ...BLOCKS]) drawStone(stone, rect);
    for (const [x, text] of STRETCHES) {
      writeText(this, x, 664, text, 24);
    }
  }

  private drawInkwell(lit: boolean, time: number): void {
    const x = CHECKPOINT_X;
    this.inkwell
      .clear()
      .fillStyle(STONE_DARK)
      .fillRect(x - 26, GROUND - 40, 52, 40)
      .fillRect(x - 14, GROUND - 52, 28, 12);
    if (!lit) return;
    // A flame that moves, so the change is not only a colour.
    const height = 44 + 6 * Math.sin(time / 110);
    const flame = (colour: number, size: number) =>
      drop(this.inkwell, x, GROUND - 58 - (height * size) / 3, size, colour);
    flame(PUDDLE_INK, height / 44);
    flame(PUDDLE_LIGHT, height / 88);
  }

  /** Health in drops of ink, and the charge beside it. */
  private drawHud(time: number): void {
    const { mouse, healthShown, difficulty } = this.level;
    this.hud.clear();
    let x = 44;
    if (healthShown) {
      const full = DIFFICULTIES[difficulty].mouseHealth;
      for (let i = 0; i < full; i++) {
        drop(this.hud, x, 52, 0.8, i < mouse.health ? LIFE : STONE);
        if (i >= mouse.health) drop(this.hud, x, 52, 0.6, STONE_LIGHT);
        x += 40;
      }
      x += 16;
    }
    if (!mouse.charged) return;
    const pulse = 1 + 0.08 * Math.sin(time / 130);
    this.hud.lineStyle(3, PUDDLE_INK).strokeCircle(x, 50, 27 * pulse);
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
