import Phaser from 'phaser';
import { DEFAULT_CONTROLS, key } from '../reglas/actions';
import { StepClock } from '../reglas/clock';
import { type Mouse, STEP_MS } from '../reglas/mouse';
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
import {
  drawBreakable,
  drawPuddle,
  drawStone,
  STONE_DARK,
  signalReady,
  writeText,
} from './grey';
import { MouseView } from './MouseView';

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

/** Grey room of F1-03 (?ver=sala): the place to try the mouse and rate how it feels. */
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
    this.status = writeText(this, 24, 18, '', 24);
    this.writeControls();
    writeText(this, 656, 626, 'Charco: frena y se absorbe', 20).setOrigin(
      0.5,
      0,
    );
    writeText(this, 1136, 626, 'Bloque para golpear', 20).setOrigin(0.5, 0);

    globalThis.greyRoom = {
      room: this.room,
      frame: () => this.view.sprite.frame.name,
      trace: null,
    };
    signalReady(this);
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
    this.puddle.clear();
    drawPuddle(
      this.puddle,
      PUDDLE_AREA,
      FLOORS[0].top,
      this.room.puddle.ready,
      time,
    );
    const { health, sinceHitMs } = this.room.block;
    const cracks = health <= 2 ? 2 : health <= 4 ? 1 : 0;
    drawBreakable(this.block, BLOCK, {
      health,
      sinceHitMs,
      cracks,
    });
    if (health > 0) this.drawPips(health);
    this.status.setText([
      `Vida: ${mouse.health} de ${ROOM_HEALTH}`,
      `Pluma: ${mouse.charged ? 'cargada' : 'sin carga'}`,
      `Animación: ${mouse.animation}`,
    ]);
  }

  /** What is left of the block, one mark for each point. */
  private drawPips(health: number): void {
    const { left, right, top } = BLOCK;
    const pip = (right - left - 16) / BLOCK_HEALTH;
    for (let i = 0; i < BLOCK_HEALTH; i++) {
      this.block.fillStyle(STONE_DARK, i < health ? 1 : 0.25);
      this.block.fillRect(left + 8 + i * pip + 2, top - 16, pip - 4, 8);
    }
  }

  private writeControls(): void {
    const columns = [560, 700, 880];
    CONTROL_ROWS.forEach((row, line) => {
      row.forEach((text, column) => {
        const label = writeText(
          this,
          columns[column],
          18 + line * 28,
          text,
          22,
        );
        if (line === 0) label.setColor('#6b5638');
      });
    });
  }
}
