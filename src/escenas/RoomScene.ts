import Phaser from 'phaser';
import { DEFAULT_CONTROLS, key } from '../reglas/actions';
import { StepClock } from '../reglas/clock';
import { SCREEN } from '../reglas/contract';
import { type Mouse, type Rect, STEP_MS } from '../reglas/mouse';
import {
  BLOCK,
  BLOCK_HEALTH,
  createRoom,
  FLOORS,
  PUDDLE_AREA,
  ROOM_HEALTH,
  type Room,
  STEP_BLOCK,
  stepRoom,
} from '../reglas/room';
import { Devices } from './devices';
import { MouseView } from './MouseView';

const INK = '#1b1712';
const STONE = 0x8d8a84;
const STONE_LIGHT = 0xf3efe6;
const STONE_DARK = 0x5f5c57;
const PUDDLE_INK = 0x2f5d8a;
const PUDDLE_LIGHT = 0xa9cdec;
const HIT_FEEDBACK_MS = 160;

const CONTROL_ROWS = [
  ['', 'Teclado', 'Mando'],
  ['Moverse', 'A y D, o flechas', 'Palanca o cruceta'],
  ['Saltar', 'Espacio', 'Botón de abajo (A o cruz)'],
  ['Golpear', 'J', 'Botón izquierdo (X o cuadrado)'],
  ['Absorber', 'K', 'Botón derecho (B o círculo)'],
  ['Recibir daño', 'H', 'Solo teclado'],
];

/** One line per step, filled only when a test asks for it. */
export interface TraceLine extends Mouse {
  stepMs: number;
  realMs: number;
}

declare global {
  /** Read by herramientas/prueba-sala.mjs. The game never uses it. */
  var greyRoom:
    | { room: Room; frame: () => string; trace: TraceLine[] | null }
    | undefined;
}

/** Grey room of F1-03: the place to try the mouse and rate how it feels. */
export class RoomScene extends Phaser.Scene {
  private room!: Room;
  private clock!: StepClock;
  private devices!: Devices<'hurt'>;
  private view!: MouseView;
  private puddle!: Phaser.GameObjects.Graphics;
  private block!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private previous!: { mouse: Mouse; x: number; y: number };
  private steps = 0;

  constructor() {
    super('Room');
  }

  preload(): void {
    MouseView.preload(this);
  }

  create(): void {
    this.room = createRoom();
    this.clock = new StepClock(STEP_MS);
    this.devices = new Devices(this, {
      ...DEFAULT_CONTROLS,
      hurt: [key('KeyH')],
    });
    this.steps = 0;
    this.remember();

    const stone = this.add.graphics();
    for (const rect of [...FLOORS, STEP_BLOCK]) drawStone(stone, rect);
    this.block = this.add.graphics();
    this.view = new MouseView(this);
    this.puddle = this.add.graphics();
    this.status = this.write(24, 18, '', 24);
    this.writeControls();
    this.write(656, 626, 'Charco: frena y se absorbe', 20).setOrigin(0.5, 0);
    this.write(1136, 626, 'Bloque para golpear', 20).setOrigin(0.5, 0);

    globalThis.greyRoom = {
      room: this.room,
      frame: () => this.view.sprite.frame.name,
      trace: null,
    };
    // Read by herramientas/captura.mjs once the first frame is on screen.
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      document.documentElement.dataset.renderer =
        this.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
    });
  }

  override update(time: number, delta: number): void {
    const { pressed, move } = this.devices.read();
    const steps = this.clock.advance(delta, pressed.size > 0);
    for (let i = 0; i < steps; i++) {
      this.remember();
      // A press belongs to the first step only.
      const now = i === 0;
      stepRoom(this.room, {
        move,
        jump: now && pressed.has('jump'),
        hit: now && pressed.has('hit'),
        absorb: now && pressed.has('absorb'),
        hurt: now && pressed.has('hurt'),
      });
      this.steps++;
      globalThis.greyRoom?.trace?.push({
        ...this.room.mouse,
        stepMs: this.steps * STEP_MS,
        realMs: performance.now(),
      });
    }
    this.draw(time);
  }

  private remember(): void {
    const { mouse } = this.room;
    this.previous = { mouse, x: mouse.x, y: mouse.y };
  }

  private draw(time: number): void {
    const { mouse } = this.room;
    const { previous } = this;
    // A mouse that has just come back does not slide from its old place.
    const blend = previous.mouse === mouse ? this.clock.blend : 1;
    const { Linear } = Phaser.Math;
    this.view.draw(
      mouse,
      Linear(previous.x, mouse.x, blend),
      Linear(previous.y, mouse.y, blend),
      time,
    );
    this.drawPuddle(time);
    this.drawBlock();
    this.status.setText([
      `Vida: ${mouse.health} de ${ROOM_HEALTH}`,
      `Pluma: ${mouse.charged ? 'cargada' : 'sin carga'}`,
      `Animación: ${mouse.animation}`,
    ]);
  }

  private drawPuddle(time: number): void {
    const { left, right } = PUDDLE_AREA;
    const middle = (left + right) / 2;
    const width = right - left;
    const top = FLOORS[0].top;
    this.puddle.clear();
    if (!this.room.puddle.ready) {
      this.puddle.lineStyle(2, PUDDLE_INK, 0.35);
      this.puddle.strokeEllipse(middle, top + 3, width, 10);
      return;
    }
    this.puddle.fillStyle(PUDDLE_INK).fillEllipse(middle, top + 3, width, 16);
    // The light moves, so the ink can be told apart without its colour.
    this.puddle.fillStyle(PUDDLE_LIGHT);
    for (const [i, share] of [0.2, 0.5, 0.78].entries()) {
      const wave = Math.sin(time / 420 + i * 2);
      const length = 26 + 10 * Math.cos(time / 510 + i);
      const x = left + share * width + 10 * wave;
      this.puddle.fillEllipse(x, top + 1 + (i % 2) * 4, length, 3);
    }
  }

  private drawBlock(): void {
    const { health, sinceHitMs } = this.room.block;
    const { left, right, top, bottom } = BLOCK;
    this.block.clear();
    if (health <= 0) {
      this.block.lineStyle(2, STONE_DARK, 0.4);
      this.block.strokeRect(left, top, right - left, bottom - top);
      return;
    }
    const shock = Math.max(0, 1 - sinceHitMs / HIT_FEEDBACK_MS);
    // Before the first hit the time is infinite, which has no cosine.
    this.block.x = shock > 0 ? shock * 6 * Math.cos(sinceHitMs / 12) : 0;
    drawStone(this.block, BLOCK);
    if (health <= 4) this.crack(left + 30, top, 1);
    if (health <= 2) this.crack(right - 34, bottom - 14, -1);
    if (shock > 0) {
      this.block.fillStyle(STONE_LIGHT, 0.6 * shock);
      this.block.fillRect(left, top, right - left, bottom - top);
    }
    const pip = (right - left - 16) / BLOCK_HEALTH;
    for (let i = 0; i < BLOCK_HEALTH; i++) {
      this.block.fillStyle(STONE_DARK, i < health ? 1 : 0.25);
      this.block.fillRect(left + 8 + i * pip + 2, top - 16, pip - 4, 8);
    }
  }

  private crack(x: number, y: number, down: number): void {
    const turns = [14, -18, 22, -12, 16, -20, 10];
    this.block.lineStyle(5, STONE_DARK).beginPath().moveTo(x, y);
    let [cx, cy] = [x, y];
    for (const turn of turns) {
      cx += turn * down;
      cy += 28 * down;
      this.block.lineTo(cx, cy);
    }
    this.block.strokePath();
  }

  private writeControls(): void {
    const columns = [560, 700, 880];
    CONTROL_ROWS.forEach((row, line) => {
      row.forEach((text, column) => {
        const label = this.write(columns[column], 18 + line * 28, text, 22);
        if (line === 0) label.setColor('#6b5638');
      });
    });
  }

  private write(
    x: number,
    y: number,
    text: string,
    size: number,
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, text, {
      fontFamily: '"EB Garamond", serif',
      fontSize: `${size}px`,
      color: INK,
      resolution: SCREEN.width > window.innerWidth ? 1 : 2,
    });
  }
}

/** What can be stepped on has a light edge. */
function drawStone(
  graphics: Phaser.GameObjects.Graphics,
  { left, right, top, bottom }: Rect,
): void {
  graphics.fillStyle(STONE).fillRect(left, top, right - left, bottom - top);
  graphics.fillStyle(STONE_LIGHT).fillRect(left, top, right - left, 4);
}
