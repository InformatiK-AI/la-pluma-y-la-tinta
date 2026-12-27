import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import {
  type AnimationInfo,
  animationKey,
  createAnimations,
  loadCharacter,
  loadPagedCharacter,
} from './characters';
import { signalReady } from './grey';

const INK = 0x1b1712;
const SEPIA = 0x6b5638;
const SHADE = 0xc9b88f;
const COLUMNS = 3;
const PANEL = { x: 1000, ground: 500, width: 500 };
const LOOP_PAUSE_MS = 500;
const SLOW = 0.25;
const MARK_GAP = 80;
/** How each one fits in the page. `tall` is its height in its frame. */
const CHARACTERS = {
  raton: {
    title: 'Ratón: nueve animaciones (M: monstruo)',
    cell: { width: 232, height: 214, left: 24, top: 66, ground: 184 },
    ...{ tall: 125, scale: 1, big: 2.4 },
  },
  monstruo: {
    title: 'Monstruo: diez animaciones (M: ratón)',
    cell: { width: 232, height: 162, left: 24, top: 60, ground: 154 },
    ...{ tall: 325, scale: 0.36, big: 1.1 },
  },
} as const;
type Character = keyof typeof CHARACTERS;

/** Internal page at ?ver=arte: every animation in a loop, to be rated. */
export class ArtScene extends Phaser.Scene {
  private character: Character = 'raton';
  private infos: [string, AnimationInfo][] = [];
  private sprites: Phaser.GameObjects.Sprite[] = [];
  private big!: Phaser.GameObjects.Sprite;
  private small!: Phaser.GameObjects.Sprite;
  private frame!: Phaser.GameObjects.Rectangle;
  private marks!: Phaser.GameObjects.Graphics;
  private title!: Phaser.GameObjects.Text;
  private details!: Phaser.GameObjects.Text;
  private selected = 0;
  private slow = false;
  private paused = false;
  private travelled = 0;

  constructor() {
    super('Art');
  }

  preload(): void {
    loadCharacter(this, 'raton');
    loadPagedCharacter(this, 'monstruo');
  }

  create({ character = 'raton' }: { character?: Character }): void {
    this.character = character;
    this.sprites = [];
    const { title, tall, scale, big, cell } = CHARACTERS[character];
    this.infos = Object.entries(createAnimations(this, character));
    this.write(24, 14, title, 32);

    this.infos.forEach(([name], index) => {
      const x = cell.left + (index % COLUMNS) * cell.width;
      const y = cell.top + Math.floor(index / COLUMNS) * cell.height;
      const ground = y + cell.ground;
      this.add
        .zone(x, y, cell.width, cell.height)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () =>
          this.select(index),
        );
      this.add.rectangle(x + cell.width / 2, ground, 196, 2, SHADE);
      this.write(x + 10, y + 4, name, 20);
      const sprite = this.add
        .sprite(x + cell.width / 2, ground, character)
        .setScale(scale);
      this.sprites.push(sprite);
      this.loop(sprite, name);
    });

    this.frame = this.add
      .rectangle(0, 0, cell.width - 8, cell.height - 6)
      .setOrigin(0)
      .setStrokeStyle(2, SEPIA);
    this.add.rectangle(PANEL.x, PANEL.ground, PANEL.width, 2, SHADE);
    this.marks = this.add.graphics();
    this.title = this.write(PANEL.x - PANEL.width / 2, 14, '', 32);
    this.details = this.write(PANEL.x - PANEL.width / 2, 54, '', 20);
    this.big = this.add.sprite(PANEL.x, PANEL.ground, character).setScale(big);
    this.small = this.add
      .sprite(PANEL.x - PANEL.width / 2 + 60, 626, character)
      .setScale(64 / tall)
      .setTint(INK)
      .setTintMode(Phaser.TintModes.FILL);
    this.write(PANEL.x - PANEL.width / 2, 634, 'Silueta a 64 píxeles', 18);
    this.write(
      PANEL.x - 60,
      548,
      'Clic o flechas: elegir\nL: velocidad lenta\nEspacio: pausar\nCon pausa, A y D: cuadro a cuadro',
      20,
    );

    this.bindKeys();
    this.select(0);

    signalReady(this);
  }

  /** Moves the ground under the big mouse, which shows whether the feet slide. */
  override update(_time: number, delta: number): void {
    const speed = this.infos[this.selected]?.[1].groundSpeed ?? 0;
    if (!this.paused) {
      this.travelled += (speed * (this.slow ? SLOW : 1) * delta) / 1000;
    }
    this.drawMarks();
  }

  private drawMarks(): void {
    const { big } = CHARACTERS[this.character];
    const gap = MARK_GAP * big;
    const left = PANEL.x - PANEL.width / 2;
    this.marks.clear().fillStyle(SEPIA);
    const offset = Phaser.Math.Wrap(-this.travelled * big, 0, gap);
    for (let x = offset; x < PANEL.width; x += gap) {
      this.marks.fillRect(left + x, PANEL.ground + 2, 4, 12);
    }
  }

  private bindKeys(): void {
    const { KEY_DOWN } = Phaser.Input.Keyboard.Events;
    const total = this.infos.length;
    const on = (key: string, action: () => void) =>
      this.input.keyboard?.on(KEY_DOWN + key, action);
    const move = (step: number) =>
      this.select(Phaser.Math.Wrap(this.selected + step, 0, total));
    on('RIGHT', () => move(1));
    on('LEFT', () => move(-1));
    on('DOWN', () => move(COLUMNS));
    on('UP', () => move(-COLUMNS));
    on('L', () => {
      this.slow = !this.slow;
      this.refresh();
    });
    on('SPACE', () => {
      this.paused = !this.paused;
      this.refresh();
    });
    on('M', () =>
      this.scene.restart({
        character: this.character === 'raton' ? 'monstruo' : 'raton',
      }),
    );
    on('D', () => this.step(1));
    on('A', () => this.step(-1));
  }

  /** Single plays rest for a moment, so that their end can be judged. */
  private loop(sprite: Phaser.GameObjects.Sprite, name: string): void {
    const once = this.infos.find(([key]) => key === name)?.[1].repeat === 0;
    sprite.play({
      key: animationKey(this.character, name),
      repeat: -1,
      repeatDelay: once ? LOOP_PAUSE_MS : 0,
    });
  }

  private select(index: number): void {
    this.selected = index;
    const { cell } = CHARACTERS[this.character];
    const [name] = this.infos[index];
    this.frame.setPosition(
      cell.left + (index % COLUMNS) * cell.width,
      cell.top + Math.floor(index / COLUMNS) * cell.height,
    );
    this.loop(this.big, name);
    this.loop(this.small, name);
    this.travelled = 0;
    this.refresh();
  }

  private step(direction: number): void {
    if (!this.paused) return;
    const [, info] = this.infos[this.selected];
    for (const { anims } of [this.big, this.small]) {
      if (direction > 0) anims.nextFrame();
      else anims.previousFrame();
    }
    this.travelled += (direction * (info.groundSpeed ?? 0)) / info.frameRate;
    this.refresh();
  }

  private refresh(): void {
    const [name, info] = this.infos[this.selected];
    for (const { anims } of [...this.sprites, this.big, this.small]) {
      anims.timeScale = this.slow ? SLOW : 1;
      if (this.paused) anims.pause();
      else anims.resume();
    }
    const state = [
      this.slow ? 'lenta' : '',
      this.paused
        ? `en pausa, cuadro ${this.big.anims.getFrameName().slice(-2)}`
        : '',
    ].filter(Boolean);
    this.title.setText(name);
    const rhythm = `${info.frames} cuadros, ${info.frameRate} por segundo`;
    const repeats =
      info.repeat === 0 ? 'se repite aquí tras una pausa' : 'en bucle';
    this.details.setText(`${rhythm} · ${repeats}\n${state.join(' · ')}`);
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
      color: '#1b1712',
      resolution: SCREEN.width > window.innerWidth ? 1 : 2,
    });
  }
}
