import Phaser from 'phaser';
import {
  type Action,
  type Controls,
  type Device,
  key,
  padControls,
} from '../reglas/actions';
import { type Difficulty, SCREEN } from '../reglas/contract';
import { type Item, nextItem, PAGES, type Page } from '../reglas/menu';
import {
  ACTIONS,
  assign,
  type Channel,
  canAssign,
  MAX_VOLUME,
} from '../reglas/settings';
import { controlList, TEXTS, type TextId } from '../reglas/texts';
import { animationKey, createAnimations } from './characters';
import { Devices } from './devices';
import { tell, tellScreen } from './gameEvents';
import { signalReady, writeText } from './grey';
import {
  changeControls,
  changeVolume,
  resetSettings,
  settings,
} from './settings';

/** What the menus ask of the game that waits behind them. */
export interface Journey {
  readonly difficulty: Difficulty;
  /** From the entrance. */
  begin(difficulty: Difficulty): void;
  /** From the inkwell, after a defeat. */
  retry(difficulty: Difficulty): void;
  resume(): void;
}

export const MENU = 'Menu';
export interface MenuData {
  page: Page;
  journey: Journey;
}

type MenuAction = 'up' | 'down' | 'confirm' | 'back' | 'start';
const { button, axis } = padControls;
/** Never change, so that no assignment can leave the menus without a way out. */
const MOVES = {
  up: [key('ArrowUp'), key('KeyW'), button(12), axis(1, -1)],
  down: [key('ArrowDown'), key('KeyS'), button(13), axis(1, 1)],
  left: [key('ArrowLeft'), key('KeyA'), button(14), axis(0, -1)],
  right: [key('ArrowRight'), key('KeyD'), button(15), axis(0, 1)],
};
const CONFIRM = [key('Enter'), key('NumpadEnter'), key('Space'), button(0)];

const PAPER = { ink: '#1b1712', soft: '#6b5638', fill: 0x1b1712 } as const;
const NIGHT = { ink: '#f3ead0', soft: '#c3b694', fill: 0xf3ead0 } as const;
type Colours = typeof PAPER | typeof NIGHT;
const PAPER_COLOUR = 0xe8dcc0;
const NIGHT_COLOUR = 0x12110e;
const FADE_MS = 250;
const MIDDLE = SCREEN.width / 2;
const GROUND = 640;

const TITLES: Partial<Record<Page, TextId>> = {
  title: 'title',
  difficulty: 'diff_title',
  options: 'menu_options',
  pause: 'pause_title',
  defeat: 'defeat_title',
  win: 'win_title',
};
/** Darkness over the game: more of it behind more text, and over the fires. */
const SHADES: Partial<Record<Page, number>> = {
  options: 0.97,
  difficulty: 0.92,
  defeat: 0.82,
  win: 0.82,
};
/** Middle of the first row and distance to the next one. */
const ROWS: Record<Page, { y: number; gap: number; size: number }> = {
  title: { y: 330, gap: 70, size: 44 },
  difficulty: { y: 236, gap: 104, size: 44 },
  options: { y: 182, gap: 46, size: 28 },
  pause: { y: 316, gap: 70, size: 40 },
  defeat: { y: 360, gap: 70, size: 40 },
  win: { y: 400, gap: 70, size: 40 },
};
/** Left and right edge of each column of controls. */
const COLUMNS = {
  key: { left: 90, right: 590 },
  pad: { left: 690, right: 1190 },
} as const;
const VOLUME = { left: MIDDLE - 250, bars: MIDDLE - 60, right: MIDDLE + 250 };

interface Entry {
  item: Item;
  label: Phaser.GameObjects.Text;
  value?: Phaser.GameObjects.Text;
  area: Phaser.Geom.Rectangle;
}

declare global {
  /** Read by the browser tests. The game never uses it. */
  var gameMenu: { page: Page; item: Item; waiting: Item | null } | undefined;
}

/** Every screen of docs/diseno.md, section 4, over the game that waits. */
export class MenuScene extends Phaser.Scene {
  private journey!: Journey;
  /** Open pages: going back returns to the one before. */
  private pages: Page[] = [];
  private item!: Item;
  /** Control that is waiting for its new key or button. */
  private waiting: Item | null = null;
  private devices!: Devices<MenuAction>;
  private entries: Entry[] = [];
  private layer!: Phaser.GameObjects.Container;
  private marks!: Phaser.GameObjects.Graphics;
  private hint: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(MENU);
  }

  create({ page, journey }: MenuData): void {
    this.journey = journey;
    this.pages = [];
    this.waiting = null;
    this.devices = new Devices(this, menuControls(page));
    this.open(page);
    if (page !== 'title') {
      this.layer.setAlpha(0);
      this.tweens.add({ targets: this.layer, alpha: 1, duration: FADE_MS });
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      globalThis.gameMenu = undefined;
    });
    tellScreen(this.game, page);
    signalReady(this);
  }

  override update(time: number): void {
    const { pressed, controls } = this.devices.read();
    if (this.waiting) {
      this.listen(controls);
    } else if (pressed.has('up') || pressed.has('down')) {
      this.move(pressed.has('up') ? 'up' : 'down');
    } else if (pressed.has('left') || pressed.has('right')) {
      this.move(pressed.has('left') ? 'left' : 'right');
    } else if (
      // After a defeat a swing assigned to the back button still chooses.
      (pressed.has('back') &&
        !(this.page === 'defeat' && pressed.has('confirm'))) ||
      (pressed.has('start') && this.page === 'pause')
    ) {
      this.goBack();
    } else if (pressed.has('confirm')) {
      this.choose(this.item);
    }
    this.drawMarks(time);
  }

  private get page(): Page {
    return this.pages[this.pages.length - 1];
  }

  /** The screens of the title are paper; the ones over the game, night. */
  private get colours(): Colours {
    return this.pages[0] === 'title' ? PAPER : NIGHT;
  }

  private open(page: Page): void {
    this.pages.push(page);
    this.item = PAGES[page][0][0];
    if (page === 'difficulty') this.item = `diff_${this.journey.difficulty}`;
    this.build();
  }

  private goBack(): void {
    if (this.pages.length > 1) {
      const closed = this.pages.pop();
      this.item =
        closed === 'options'
          ? 'menu_options'
          : this.page === 'defeat'
            ? 'defeat_change'
            : 'menu_play';
      this.build();
    } else if (this.page === 'pause') {
      this.leave();
    } else {
      return;
    }
    tell(this.game, 'ui_back');
  }

  private move(to: 'up' | 'down' | 'left' | 'right'): void {
    const channel = channelOf(this.item);
    if (channel && (to === 'left' || to === 'right')) {
      this.turnVolume(channel, to === 'left' ? -1 : 1);
      return;
    }
    this.select(nextItem(this.page, this.item, to));
  }

  private select(item: Item): void {
    if (item === this.item) return;
    this.item = item;
    tell(this.game, 'ui_move');
    this.refresh();
  }

  private turnVolume(channel: Channel, step: number): void {
    changeVolume(this.game, channel, step);
    tell(this.game, 'ui_move');
    this.refresh();
  }

  private choose(item: Item): void {
    if (channelOf(item)) return;
    if (item === 'menu_back') {
      this.goBack();
      return;
    }
    tell(this.game, 'ui_confirm');
    switch (item) {
      case 'menu_play':
      case 'defeat_change':
        this.open('difficulty');
        break;
      case 'menu_options':
        this.open('options');
        break;
      case 'menu_resume':
        this.leave();
        break;
      case 'menu_quit':
      case 'win_menu':
        // The game goes back to its start now, behind the title.
        this.journey.begin(this.journey.difficulty);
        this.scene.restart({ page: 'title', journey: this.journey });
        break;
      case 'diff_easy':
      case 'diff_normal':
      case 'diff_hard': {
        const mode = item.replace('diff_', '') as Difficulty;
        if (this.pages[0] === 'defeat') this.journey.retry(mode);
        else this.journey.begin(mode);
        this.leave();
        break;
      }
      case 'defeat_retry':
        this.journey.retry(this.journey.difficulty);
        this.leave();
        break;
      case 'win_again':
        this.journey.begin(this.journey.difficulty);
        this.leave();
        break;
      case 'opt_reset':
        resetSettings(this.game);
        this.refresh();
        break;
      default:
        this.waiting = item;
        this.refresh();
    }
  }

  private leave(): void {
    tellScreen(this.game, null);
    this.journey.resume();
    this.scene.stop();
  }

  /** Takes the next key or button for the control that is waiting. */
  private listen(controls: ReadonlySet<string>): void {
    const target = targetOf(this.waiting);
    if (!target) return;
    // A gamepad alone must be able to leave. While it waits for a gamepad button
    // every button can be assigned, except Start.
    const cancelled =
      controls.has(key('Escape')) ||
      controls.has(button(9)) ||
      (target.device === 'key' && controls.has(button(1)));
    const chosen = [...controls].find(
      (control) =>
        control.startsWith(`${target.device}:`) && canAssign(control),
    );
    if (!cancelled && !chosen) return;
    if (chosen && !cancelled) {
      changeControls(assign(settings.controls, target.action, chosen));
    }
    tell(this.game, cancelled ? 'ui_back' : 'ui_confirm');
    this.waiting = null;
    this.refresh();
  }

  private build(): void {
    const { page, colours } = this;
    this.layer?.destroy();
    this.layer = this.add.container();
    this.entries = [];
    this.hint = null;
    const paper = this.pages[0] === 'title';
    const shade = SHADES[page] ?? 0.72;
    this.layer.add(
      this.add
        .rectangle(0, 0, SCREEN.width, SCREEN.height)
        .setOrigin(0)
        .setFillStyle(paper ? PAPER_COLOUR : NIGHT_COLOUR, paper ? 1 : shade),
    );
    if (page === 'title') this.drawCharacters();
    this.marks = this.add.graphics();
    this.layer.add(this.marks);

    const title = TITLES[page];
    const [y, size] =
      page === 'title' ? [150, 96] : page === 'options' ? [58, 48] : [130, 64];
    const lower = page === 'defeat' || page === 'win' ? 80 : 0;
    if (title) this.write(MIDDLE, y + lower, TEXTS[title], size);
    if (page === 'win') this.write(MIDDLE, 290, TEXTS.win_text, 34);
    if (page === 'options') {
      for (const [text, { left }] of [
        ['opt_controls_keyboard', COLUMNS.key],
        ['opt_controls_gamepad', COLUMNS.pad],
      ] as const) {
        this.write(left, 128, TEXTS[text], 28)
          .setOrigin(0, 0.5)
          .setColor(colours.soft);
      }
      this.hint = this.write(MIDDLE, 676, '', 28);
    }
    PAGES[page].forEach((row, index) => {
      for (const item of row) this.addEntry(item, index);
    });
    this.refresh();
  }

  private addEntry(item: Item, row: number): void {
    const { page, colours } = this;
    const { y: first, gap, size } = ROWS[page];
    const afterControls = page === 'options' && row >= ACTIONS.length ? 22 : 0;
    const y = first + row * gap + afterControls;
    const target = targetOf(item);
    const channel = channelOf(item);
    let entry: Entry;
    if (target || channel) {
      const { left, right } = target ? COLUMNS[target.device] : VOLUME;
      const text = target ? (`opt_${target.action}` as const) : item;
      entry = {
        item,
        label: this.write(left, y, TEXTS[text as TextId], size),
        value: this.write(right, y, '', size),
        area: new Phaser.Geom.Rectangle(
          left - 40,
          y - 20,
          right - left + 60,
          40,
        ),
      };
      entry.label.setOrigin(0, 0.5);
      entry.value?.setOrigin(1, 0.5);
    } else {
      const label = this.write(MIDDLE, y, TEXTS[item as TextId], size);
      const height = page === 'options' ? 40 : 60;
      entry = {
        item,
        label,
        area: new Phaser.Geom.Rectangle(MIDDLE - 240, y - 30, 480, height),
      };
      if (page === 'options') entry.area.y = y - 20;
      if (item.startsWith('diff_')) {
        const phrase = TEXTS[`${item}_text` as TextId];
        this.write(MIDDLE, y + 46, phrase, 26).setColor(colours.soft);
        entry.area.height = 90;
      }
    }
    this.entries.push(entry);
    const { x, y: top, width, height } = entry.area;
    const { GAMEOBJECT_POINTER_MOVE, GAMEOBJECT_POINTER_UP } =
      Phaser.Input.Events;
    this.layer.add(
      this.add
        .zone(x, top, width, height)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        // Moving, not being over: a still pointer never takes the selection.
        .on(GAMEOBJECT_POINTER_MOVE, () => {
          if (!this.waiting) this.select(item);
        })
        .on(GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
          if (this.waiting) return;
          this.select(item);
          if (channel) {
            this.turnVolume(channel, pointer.x < VOLUME.bars + 110 ? -1 : 1);
          } else {
            this.choose(item);
          }
        }),
    );
  }

  /** Puts the values up to date and marks what is selected. */
  private refresh(): void {
    const { colours } = this;
    for (const { item, value } of this.entries) {
      const target = targetOf(item);
      const channel = channelOf(item);
      if (target) {
        const list = settings.controls[target.action];
        const waiting = item === this.waiting;
        value?.setText(waiting ? '…' : controlList(list, target.device));
        value?.setColor(waiting ? colours.ink : colours.soft);
        // Two long names do not fit beside their action.
        value?.setScale(Math.min(1, 300 / Math.max(1, value.width)));
      }
      if (channel) value?.setText(String(settings.volumes[channel]));
    }
    const asked = targetOf(this.waiting);
    this.hint?.setText(
      asked
        ? TEXTS[asked.device === 'key' ? 'opt_press_key' : 'opt_press_button']
        : '',
    );
    globalThis.gameMenu = {
      page: this.page,
      item: this.item,
      waiting: this.waiting,
    };
  }

  /** The selection is seen by its shape and movement, not only by colour. */
  private drawMarks(time: number): void {
    const { marks, colours } = this;
    marks.clear();
    for (const { item, label, area, value } of this.entries) {
      const channel = channelOf(item);
      if (channel) this.drawVolume(channel, area.centerY);
      if (item !== this.item) continue;
      const left = label.x - label.displayWidth * label.originX;
      const right = value ? value.x : left + label.displayWidth;
      const y = label.y;
      const size = ROWS[this.page].size;
      const sway = 3 * Math.sin(time / 180);
      const x = left - size * 0.55 - 6 + sway;
      const r = size * 0.17;
      marks
        .fillStyle(colours.fill)
        .fillCircle(x - r, y + 2, r)
        .fillTriangle(x - r, y + 2 - r, x - r, y + 2 + r, x + r * 1.6, y + 2);
      // A stroke of ink that gets thinner.
      const under = y + size * 0.5;
      marks.fillPoints(
        [
          new Phaser.Math.Vector2(left - 6, under - 2),
          new Phaser.Math.Vector2(right + 10, under),
          new Phaser.Math.Vector2(left - 6, under + 2.5),
        ],
        true,
      );
    }
  }

  private drawVolume(channel: Channel, y: number): void {
    const { marks, colours } = this;
    const value = settings.volumes[channel];
    for (let i = 0; i < MAX_VOLUME; i++) {
      const height = 8 + i * 1.6;
      const x = VOLUME.bars + i * 22;
      marks
        .fillStyle(colours.fill, i < value ? 1 : 0.22)
        .fillRect(x, y + 11 - height, 14, height);
    }
    const arrow = (x: number, way: number, on: boolean) =>
      marks
        .fillStyle(colours.fill, on ? 1 : 0.22)
        .fillTriangle(x, y - 8, x, y + 8, x + 10 * way, y);
    arrow(VOLUME.bars - 14, -1, value > 0);
    arrow(VOLUME.bars + MAX_VOLUME * 22 + 6, 1, value < MAX_VOLUME);
  }

  /** The two of the story, face to face over a line of ink. */
  private drawCharacters(): void {
    createAnimations(this, 'raton');
    createAnimations(this, 'monstruo');
    const ink = this.add.graphics().fillStyle(PAPER.fill);
    ink.fillEllipse(MIDDLE, GROUND + 4, 1180, 9);
    const mouse = this.add
      .sprite(230, GROUND, 'raton')
      .setScale(1.5)
      .play(animationKey('raton', 'quieto'));
    const monster = this.add
      .sprite(1010, GROUND, 'monstruo')
      .play(animationKey('monstruo', 'quieto'));
    this.layer.add([ink, mouse, monster]);
  }

  private write(
    x: number,
    y: number,
    text: string,
    size: number,
  ): Phaser.GameObjects.Text {
    const label = writeText(this, x, y, text, size)
      .setOrigin(0.5)
      .setColor(this.colours.ink);
    this.layer.add(label);
    return label;
  }
}

/** After a defeat, the controls of the game also choose. */
function menuControls(page: Page): Controls<MenuAction | Action> {
  const { jump, hit } = settings.controls;
  const moves = Object.values(MOVES).flat();
  const also = [...jump, ...hit].filter((control) => !moves.includes(control));
  return {
    ...MOVES,
    confirm: page === 'defeat' ? [...CONFIRM, ...also] : CONFIRM,
    back: [key('Escape'), button(1)],
    start: [button(9)],
    ...{ jump: [], hit: [], absorb: [] },
  };
}

const channelOf = (item: Item): Channel | null =>
  item === 'opt_music' ? 'music' : item === 'opt_sfx' ? 'sfx' : null;

function targetOf(
  item: Item | null,
): { device: Device; action: Action } | null {
  const [device, action] = item?.split(':') ?? [];
  return action ? { device: device as Device, action: action as Action } : null;
}
