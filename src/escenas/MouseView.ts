import Phaser from 'phaser';
import { STRIKE_MS } from '../reglas/contract';
import { isStriking, type Mouse } from '../reglas/mouse';
import { assetUrl } from './assets';
import {
  type AnimationInfo,
  createAnimations,
  loadCharacter,
} from './characters';

const CHARACTER = 'raton';
const NIBS = 'raton-puntas';
const GLOW = 'charge-glow';
const GLOW_SIZE = 96;
const INK = 0x1b1712;
const CHARGED_INK = 0x2f5d8a;
const CHARGED_LIGHT = 0xa9cdec;
/** Phaser skips what has no opacity at all. */
const UNSEEN = 0.001;
const BLINK = { periodMs: 200, alpha: 0.35 } as const;

/**
 * Ink left by each swing: an arc of an ellipse centred at (x, y) from the feet,
 * in degrees. The outer edge touches the end of the strike zone.
 */
const STROKES = {
  golpe: { x: 16, y: -50, rx: 96, ry: 26, from: 125, to: -22, thick: 24 },
  golpe_cargado: {
    x: 20,
    y: -4,
    rx: 124,
    ry: 112,
    from: 100,
    to: 0,
    thick: 46,
  },
} as const;
type Stroke = (typeof STROKES)[keyof typeof STROKES];

/** Draws the mouse, the ink of its swings and the light of a charged quill. */
export class MouseView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly sparks: Phaser.GameObjects.Image[];
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly infos: Record<string, AnimationInfo>;
  /** Tip of the quill in each frame, from the point between the feet. */
  private readonly nibs: Record<string, [number, number][]>;

  static preload(scene: Phaser.Scene): void {
    loadCharacter(scene, CHARACTER);
    scene.load.json(NIBS, assetUrl(`arte/${NIBS}.json`));
  }

  constructor(scene: Phaser.Scene) {
    this.infos = createAnimations(scene, CHARACTER);
    this.nibs = scene.cache.json.get(NIBS);
    createGlow(scene);
    this.ink = scene.add.graphics();
    this.sprite = scene.add.sprite(0, 0, CHARACTER);
    this.glow = scene.add.image(0, 0, GLOW);
    this.sparks = [0, 1, 2].map(() =>
      scene.add.image(0, 0, GLOW).setDisplaySize(12, 12),
    );
  }

  /** The light of the charge. */
  get shining(): Phaser.GameObjects.Image[] {
    return [this.glow, ...this.sparks];
  }

  /** The frame comes from the time in the rules, so both always agree. */
  draw(mouse: Mouse, x: number, y: number, timeMs: number): void {
    const { animation, animationMs, facing } = mouse;
    const { frames, frameRate, repeat } = this.infos[animation];
    const played = Math.floor((animationMs * frameRate) / 1000 + 1e-6);
    const index = repeat < 0 ? played % frames : Math.min(played, frames - 1);
    this.sprite
      .setFrame(`${animation}_${String(index).padStart(2, '0')}`)
      .setPosition(x, y)
      .setFlipX(facing < 0)
      .setAlpha(isDim(mouse) ? BLINK.alpha : 1);

    const [nibX, nibY] = this.nibs[animation][index];
    this.drawGlow(mouse.charged, x + facing * nibX, y + nibY, timeMs);
    this.drawStroke(mouse, x, y);
  }

  private drawGlow(on: boolean, x: number, y: number, timeMs: number): void {
    const pulse = Math.sin(timeMs / 130);
    const size = 44 + 8 * pulse;
    // Without a charge it is there but cannot be seen: the first time that it is
    // drawn takes several frames, and that must happen while loading.
    this.glow
      .setAlpha(on ? 1 : UNSEEN)
      .setPosition(x, y)
      .setDisplaySize(size, size);
    // Drops of light climb from the tip, so the charge is not only a colour.
    this.sparks.forEach((spark, i) => {
      const life = (timeMs / 900 + i / this.sparks.length) % 1;
      const side = Math.sin(timeMs / 210 + i * 2.1) * 9;
      spark
        .setVisible(on)
        .setPosition(x + side, y - 8 - 34 * life)
        .setAlpha(1 - life);
    });
  }

  private drawStroke(mouse: Mouse, x: number, y: number): void {
    this.ink.clear();
    const { action, actionMs, facing } = mouse;
    if (action !== 'golpe' && action !== 'golpe_cargado') return;
    if (!isStriking(mouse)) return;
    const { from, to } = STRIKE_MS[action];
    // The far end stays until the damage ends; the ink dries from behind.
    const dried = 0.65 * ((actionMs - from) / (to - from)) ** 1.5;
    this.ink.setPosition(x, y).setScale(facing, 1);
    const stroke = STROKES[action];
    this.ink.fillStyle(INK).fillPoints(crescent(stroke, dried, 1), true);
    if (action !== 'golpe_cargado') return;
    this.ink
      .fillStyle(CHARGED_INK)
      .fillPoints(crescent(stroke, dried, 0.62), true)
      .fillStyle(CHARGED_LIGHT)
      .fillPoints(crescent(stroke, dried, 0.18), true);
  }
}

/** Dim half of the time while nothing can hurt it. */
const isDim = ({ invulnerableMs, action }: Mouse): boolean =>
  action !== 'derrota' &&
  invulnerableMs > 0 &&
  invulnerableMs % BLINK.periodMs < BLINK.periodMs / 2;

/** A curved brush stroke. `fill` narrows it, keeping its middle in place. */
function crescent(
  { x, y, rx, ry, from, to, thick }: Stroke,
  start: number,
  fill: number,
): Phaser.Math.Vector2[] {
  const parts = 48;
  const outer: Phaser.Math.Vector2[] = [];
  const inner: Phaser.Math.Vector2[] = [];
  for (let i = 0; i <= parts; i++) {
    const s = i / parts;
    const angle = Phaser.Math.DegToRad(
      Phaser.Math.Linear(from, to, Phaser.Math.Linear(start, 1, s)),
    );
    const width = thick * Math.sin(Math.PI * s ** 1.15) ** 1.2;
    const at = (inset: number) =>
      new Phaser.Math.Vector2(
        x + (rx - inset) * Math.cos(angle),
        y - (ry - inset * (ry / rx)) * Math.sin(angle),
      );
    outer.push(at((width * (1 - fill)) / 2));
    inner.push(at((width * (1 + fill)) / 2));
  }
  return [...outer, ...inner.reverse()];
}

function createGlow(scene: Phaser.Scene): void {
  if (scene.textures.exists(GLOW)) return;
  const canvas = scene.textures.createCanvas(GLOW, GLOW_SIZE, GLOW_SIZE);
  if (!canvas) return;
  const half = GLOW_SIZE / 2;
  const { context } = canvas;
  const light = context.createRadialGradient(half, half, 0, half, half, half);
  light.addColorStop(0, 'rgba(244, 250, 255, 1)');
  light.addColorStop(0.18, 'rgba(205, 230, 250, 1)');
  light.addColorStop(0.4, 'rgba(84, 148, 206, 0.85)');
  light.addColorStop(0.7, 'rgba(47, 93, 138, 0.35)');
  light.addColorStop(1, 'rgba(47, 93, 138, 0)');
  context.fillStyle = light;
  context.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  canvas.refresh();
}
