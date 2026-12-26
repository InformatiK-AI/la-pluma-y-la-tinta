import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import {
  BLOCKS,
  BLOTS,
  type BlotName,
  CHECKPOINT_X,
  cracksOf,
  FLOORS,
  GATE,
  GROUND,
  type Level,
  MONSTER_BOX,
  PUDDLES,
} from '../reglas/level';
import { assetUrl } from './assets';
import {
  AIR,
  BEAMS,
  DEPTHS,
  FAR,
  FRONT,
  LAMPS,
  LITTER,
  NEAR,
  type Placed,
  WATCHERS,
  WATER_LINE,
  WEBS,
} from './libraryMap';

const PIECES = 'biblioteca';
const WALL = 'biblioteca-fondo';
const FLOOR = 'biblioteca-suelo';

/** Murky water: green and grey, as blue is only for what can be absorbed. */
const WATER = 0x66745c;
const WATER_DEEP = 0x252b22;
const WATER_LIGHT = 0xb9c2a4;
const INK_LIGHT = 0xa9cdec;
/** Behind the mouse that falls: lighter than it, so that it can be seen. */
const GAP_WALL = 0x4c5143;
const GAP_WATER = 0x7c8870;
/** Surface of the water in the gaps: a standing mouse keeps its head out. */
const WATER_TOP = 634;
const HIT_FEEDBACK_MS = 160;
const PUDDLE_FADE_MS = 260;
const GATE_FALL_MS = 260;
const FLAME_GROW_MS = 500;
const MIST_SPAN = 2300;
const MIST = [0, 1, 2, 3, 4];
const MOTES = 38;
const PAGES = 3;
const GLINTS = 30;

const { DegToRad, Linear } = Phaser.Math;
const GAPS = FLOORS.filter(({ top }) => top > GROUND);
const BLOT_NAMES = Object.keys(BLOTS) as BlotName[];
/** Fixed value from 0 to 1, so that the place is always the same. */
const some = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const wrap = (value: number, span: number): number =>
  ((value % span) + span) % span;

type Image = Phaser.GameObjects.Image;
interface BlotView {
  body: Image;
  cracks: Image[];
  flash: Image;
}

/** The sunken library: draws the state of the level and never changes it. */
export class Library {
  private readonly scene: Phaser.Scene;
  private readonly scales: Record<string, number>;
  private readonly blots: Record<BlotName, BlotView>;
  private readonly beams: Image[];
  private readonly mist: Image[];
  private readonly motes: Image[];
  private readonly pages: Image[];
  /** With the space that each one takes in its layer. */
  private readonly standing: { image: Image; left: number; right: number }[] =
    [];
  private readonly watchers: Image[];
  private readonly cocoon: Image;
  private readonly backWater: Phaser.GameObjects.Graphics;
  private readonly gate: Image;
  private readonly flame: Image[];
  private readonly flameLight: Image;
  private puddles: { wet: Image; dry: Image }[] = [];
  private water?: Phaser.GameObjects.Graphics;
  private drops?: Phaser.GameObjects.Particles.ParticleEmitter;
  private splashes?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Time since the door began to fall, or null while it is open. */
  private gateMs: number | null = null;
  private wasWet = false;
  private readonly health: Record<BlotName, number> = { thin: 0, big: 0 };

  static preload(scene: Phaser.Scene): void {
    scene.load.atlas(
      PIECES,
      assetUrl(`arte/${PIECES}.webp`),
      assetUrl(`arte/${PIECES}.json`),
    );
    for (const name of [WALL, FLOOR]) {
      scene.load.image(name, assetUrl(`arte/${name}.webp`));
    }
  }

  /** Everything that goes behind the mouse. */
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const data = scene.textures.get(PIECES).customData as {
      meta: { scales: Record<string, number> };
    };
    this.scales = data.meta.scales;

    const wall = scene.add.image(0, 0, WALL).setOrigin(0);
    wall.setScale(SCREEN.height / wall.height).setScrollFactor(DEPTHS.wall, 1);
    for (const placed of FAR) this.stand(placed, DEPTHS.far, WATER_LINE - 6);
    this.beams = BEAMS.map(({ x, size }) =>
      this.piece('beam', x, -30, size)
        .setScrollFactor(DEPTHS.far, 1)
        .setBlendMode(Phaser.BlendModes.ADD),
    );
    for (const placed of NEAR) {
      const air = AIR.find(({ until }) => placed.x < until);
      const tint = air?.near ?? 0xffffff;
      this.reflect(placed).setTint(tint);
      this.stand(placed, DEPTHS.near, WATER_LINE).setTint(tint);
    }
    // Over the shelves, whose feet are under it.
    this.backWater = scene.add.graphics().setScrollFactor(DEPTHS.near, 1);
    this.watchers = WATCHERS.map(({ x, y }) =>
      this.piece('watcher', x, y).setScrollFactor(DEPTHS.near, 1),
    );
    for (const placed of [...LAMPS, ...WEBS]) {
      this.stand(placed, DEPTHS.near, 0);
    }
    this.mist = MIST.map((i) =>
      this.piece('mist', 0, 548 + 14 * (i % 3), 1 + 0.25 * (i % 2))
        .setScrollFactor(0)
        .setAlpha(0.55),
    );
    this.pages = Array.from({ length: PAGES }, () =>
      this.piece('page', 0, 0).setScrollFactor(0),
    );

    for (const placed of LITTER) this.stand(placed, 1, GROUND + 4);
    this.drawGround();
    this.cocoon = this.piece(
      'cocoon',
      (MONSTER_BOX.left + MONSTER_BOX.right) / 2,
      MONSTER_BOX.bottom + 2,
    );
    this.flameLight = this.piece('glow', CHECKPOINT_X, GROUND - 120)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    this.piece('inkwell', CHECKPOINT_X, GROUND + 2);
    this.flame = [1, 0.62].map((size) =>
      this.piece('flame', CHECKPOINT_X, GROUND - 90, size).setVisible(false),
    );
    this.blots = { thin: this.blot('thin'), big: this.blot('big') };
    this.gate = this.piece('gate', (GATE.left + GATE.right) / 2 + 6, 0);
    this.motes = Array.from({ length: MOTES }, (_, i) =>
      this.piece('splash', 0, 0, 0.12 + 0.2 * some(i))
        .setScrollFactor(0)
        .setAlpha(0.2 + 0.5 * some(i + 50)),
    );
  }

  /** What covers the mouse. Call it after creating the mouse. */
  addFront(): void {
    const { scene } = this;
    this.puddles = PUDDLES.map(({ left, right }) => {
      const x = (left + right) / 2;
      return {
        dry: this.piece('puddle-dry', x, GROUND + 4),
        wet: this.piece('puddle', x, GROUND + 4),
      };
    });
    this.water = scene.add.graphics();
    this.drops = scene.add.particles(0, 0, PIECES, {
      frame: 'drop',
      speed: { min: 90, max: 460 },
      angle: { min: 180, max: 360 },
      gravityY: 1100,
      scale: { start: 1.3, end: 0.2 },
      rotate: { min: -40, max: 40 },
      lifespan: { min: 380, max: 900 },
      emitting: false,
    });
    this.splashes = scene.add.particles(0, 0, PIECES, {
      frame: 'splash',
      speed: { min: 60, max: 260 },
      angle: { min: 215, max: 325 },
      gravityY: 900,
      scale: { start: 0.5, end: 0.05 },
      alpha: { start: 0.9, end: 0.2 },
      lifespan: { min: 260, max: 620 },
      emitting: false,
    });
    for (const placed of FRONT) this.stand(placed, DEPTHS.front, 0);
    this.piece(
      'shade',
      SCREEN.width / 2,
      SCREEN.height / 2,
      1.02,
    ).setScrollFactor(0);
  }

  /** Dark brush stroke under a text of the screen. */
  addPlate(x: number, y: number, width: number, height: number): Image {
    return this.piece('plate', x, y)
      .setDisplaySize(width, height)
      .setScrollFactor(0);
  }

  /** Forgets what was moving when the journey starts again. */
  restart(level: Level): void {
    this.gateMs = null;
    this.wasWet = false;
    for (const name of BLOT_NAMES) {
      this.health[name] = level.blots[name].health;
    }
  }

  draw(level: Level, time: number, delta: number): void {
    this.hideFar();
    this.drawAir(time);
    this.drawWatchers(time);
    this.drawBackWater(time);
    for (const name of BLOT_NAMES) this.drawBlot(name, level, time);
    this.drawPuddles(level, time);
    this.drawWater(level, time);
    this.drawFlame(level.checkpointMs, time);
    this.drawGate(level.arenaClosed, delta);
  }

  private piece(name: string, x: number, y: number, size = 1): Image {
    return this.scene.add
      .image(x, y, PIECES, name)
      .setScale(size / this.scales[name]);
  }

  private stand(placed: Placed, depth: number, ground: number): Image {
    const { name, x, y = ground, turn = 0, flip = false } = placed;
    const image = this.piece(name, x, y)
      .setScrollFactor(depth, 1)
      .setRotation(DegToRad(turn))
      .setFlipX(flip);
    const { left, right } = image.getBounds();
    this.standing.push({ image, left, right });
    return image;
  }

  /** The same drawing upside down in the water, up to where the ground is. */
  private reflect(placed: Placed): Image {
    const image = this.stand(placed, DEPTHS.near, WATER_LINE);
    return image
      .setRotation(-image.rotation)
      .setScale(image.scaleX, -image.scaleY)
      .setAlpha(0.75);
  }

  private drawGround(): void {
    const { scene } = this;
    const back = scene.add.graphics();
    for (const { left, right } of GAPS) {
      const width = right - left;
      back
        .fillStyle(GAP_WALL)
        .fillRect(left, GROUND, width, WATER_TOP - GROUND)
        .fillStyle(GAP_WATER)
        .fillRect(left, WATER_TOP, width, SCREEN.height - WATER_TOP);
    }
    for (const { left, right } of GAPS) {
      // The same stones in the dark, without their lit edge.
      scene.add
        .tileSprite(left, GROUND, right - left, 100, FLOOR)
        .setOrigin(0)
        .setTilePosition(left + 400, 14)
        .setAlpha(0.3);
    }
    for (const { left, right, top } of FLOORS) {
      scene.add
        .tileSprite(left, top, right - left, SCREEN.height - top, FLOOR)
        .setOrigin(0)
        .setTilePosition(left, 0);
    }
    for (const { left, right } of GAPS) {
      this.piece('lip', left, GROUND);
      this.piece('lip', right, GROUND).setFlipX(true);
    }
    for (const [i, { left, right, top, bottom }] of BLOCKS.entries()) {
      const tomes = bottom - top > 100 ? 'tomes-high' : 'tomes-low';
      const fallen = i % 2 ? 'fallen-a' : 'fallen-b';
      this.piece(right - left > 200 ? fallen : tomes, left, top);
    }
  }

  private blot(name: BlotName): BlotView {
    const { left, top } = BLOTS[name].box;
    const at = (frame: string) => this.piece(frame, left, top);
    return {
      body: at(`blot-${name}`),
      cracks: BLOTS[name].cracksAt.map((_, i) => at(`blot-${name}-${i + 1}`)),
      flash: at(`blot-${name}`).setBlendMode(Phaser.BlendModes.ADD),
    };
  }

  private drawBlot(name: BlotName, level: Level, time: number): void {
    const { body, cracks, flash } = this.blots[name];
    const { health, sinceHitMs } = level.blots[name];
    const { left, right, top, bottom } = BLOTS[name].box;
    const lost = this.health[name] - health;
    this.health[name] = health;
    if (lost > 0) {
      const broken = health <= 0;
      const area = new Phaser.Geom.Rectangle(
        broken ? left : left - 6,
        broken ? top : bottom - 130,
        broken ? right - left : 20,
        broken ? bottom - top : 100,
      );
      for (let i = broken ? 70 : 9 * lost; i > 0; i--) {
        const { x, y } = area.getRandomPoint();
        this.drops?.emitParticleAt(x, y, 1);
      }
      if (broken) this.scene.cameras.main.shake(180, 0.005);
    }
    const shock = Math.max(0, 1 - sinceHitMs / HIT_FEEDBACK_MS);
    // Before the first hit the time is infinite, which has no cosine.
    const x = left + (shock > 0 ? shock * 6 * Math.cos(sinceHitMs / 12) : 0);
    // A broken blot never returns.
    const whole = health > 0;
    const breath = 1 + 0.006 * Math.sin(time / 900);
    body.setVisible(whole).setX(x).setScale(1, breath);
    flash
      .setVisible(whole && shock > 0)
      .setX(x)
      .setScale(1, breath)
      .setAlpha(shock);
    const stage = cracksOf(name, health);
    for (const [i, crack] of cracks.entries()) {
      crack
        .setVisible(whole && i < stage)
        .setX(x)
        .setScale(1, breath);
    }
  }

  /** Only what is on the screen is drawn. */
  private hideFar(): void {
    const { scrollX } = this.scene.cameras.main;
    for (const { image, left, right } of this.standing) {
      const start = scrollX * image.scrollFactorX;
      // A mirrored drawing turns the other way, hence the margin.
      image.setVisible(right > start - 90 && left < start + SCREEN.width + 90);
    }
  }

  /** They blink at different times, and the cocoon breathes. */
  private drawWatchers(time: number): void {
    for (const [i, eyes] of this.watchers.entries()) {
      const cycle = wrap(time / 1000 + i * 2.7, 5.5 + i * 0.6);
      const open = Phaser.Math.Clamp(Math.abs(cycle - 1.1) / 0.09 - 1, 0, 1);
      const awake = Phaser.Math.Clamp((cycle - 0.2) * 3, 0, 1);
      eyes.setScale(1, Math.max(0.05, open)).setAlpha(awake);
    }
    const scale = 1 / this.scales.cocoon;
    this.cocoon.setScale(scale * (1 + 0.012 * Math.sin(time / 640)), scale);
  }

  /** Beams, mist, dust and loose pages. All of it wraps around the screen. */
  private drawAir(time: number): void {
    const { scrollX } = this.scene.cameras.main;
    for (const [i, beam] of this.beams.entries()) {
      beam.setAlpha(0.62 + 0.2 * Math.sin(time / 2300 + i * 1.9));
    }
    for (const [i, bank] of this.mist.entries()) {
      const drift = (i % 2 ? 9 : -7) * (time / 1000);
      const x = i * (MIST_SPAN / MIST.length) + drift - scrollX * 0.8;
      bank.setX(wrap(x, MIST_SPAN) - 510);
    }
    const [width, height] = [SCREEN.width + 40, 620];
    for (const [i, mote] of this.motes.entries()) {
      const depth = 0.5 + 0.7 * some(i);
      const sway = 22 * Math.sin(time / 1900 + i * 2.3);
      const x = some(i + 9) * width + sway - scrollX * depth;
      const y = some(i + 23) * height - (time / 1000) * (3 + 7 * some(i + 4));
      mote.setPosition(wrap(x, width) - 20, wrap(y, height));
    }
    for (const [i, page] of this.pages.entries()) {
      const fall = time / 1000 / (21 + 6 * i) + i / PAGES;
      const swing = Math.sin(time / 1100 + i * 2);
      const x = some(i + 80) * width + 46 * swing + 60 * i - scrollX * 0.75;
      page
        .setPosition(wrap(x, width) - 20, Linear(-30, WATER_LINE, fall % 1))
        .setRotation(0.5 * Math.cos(time / 1100 + i * 2))
        .setScale(0.8, 0.8 * (0.55 + 0.45 * Math.abs(swing)))
        .setAlpha(Math.min(1, (1 - (fall % 1)) * 9));
    }
  }

  /** Flooded floor in the back, with light that slides on it. */
  private drawBackWater(time: number): void {
    const { scrollX } = this.scene.cameras.main;
    const start = scrollX * DEPTHS.near;
    this.backWater
      .clear()
      .fillStyle(WATER, 0.45)
      .fillRect(start, WATER_LINE, SCREEN.width, GROUND - WATER_LINE + 4)
      .fillStyle(WATER_LIGHT, 0.55)
      .fillRect(start, WATER_LINE - 1, SCREEN.width, 1.5);
    for (let i = 0; i < GLINTS; i++) {
      const depth = some(i + 3);
      const y = WATER_LINE + 4 + 33 * depth;
      const wave = Math.sin(time / 760 + i * 1.7);
      const wide = (30 + 80 * depth) * (0.6 + 0.4 * wave);
      const x = some(i + 40) * 1500 + 14 * wave - start * 1;
      this.backWater
        .fillStyle(WATER_LIGHT, 0.25 + 0.4 * (0.5 + 0.5 * wave))
        .fillEllipse(start + wrap(x, 1500) - 110, y, wide, 1.6 + 2 * depth, 12);
    }
  }

  private drawPuddles(level: Level, time: number): void {
    const { water } = this;
    if (!water) return;
    water.clear();
    for (const [i, { wet, dry }] of this.puddles.entries()) {
      const ready = level.puddles[i] === null;
      const change = this.scene.game.loop.delta / PUDDLE_FADE_MS;
      const alpha = Phaser.Math.Clamp(
        wet.alpha + (ready ? change : -change),
        0.001,
        1,
      );
      wet.setAlpha(alpha).setScale(1, 1 + 0.05 * Math.sin(time / 480 + i));
      dry.setVisible(!ready);
      if (!ready) continue;
      const { left, right } = PUDDLES[i];
      // The light moves, so the ink can be told apart without its colour.
      for (const [k, share] of [0.2, 0.5, 0.78].entries()) {
        const wave = Math.sin(time / 420 + k * 2);
        const long = 26 + 12 * Math.cos(time / 510 + k);
        const x = Linear(left, right, share) + 11 * wave;
        water
          .fillStyle(INK_LIGHT, alpha)
          .fillEllipse(x, GROUND + 3 + (k % 2) * 6, long, 3, 12);
      }
      for (let k = 0; k < 6; k++) {
        const life = wrap(time / 1500 + some(k + i * 7), 1);
        const x = Linear(left + 14, right - 14, some(k * 3 + i));
        water
          .fillStyle(INK_LIGHT, 0.85 * (1 - life) * alpha)
          .fillCircle(x + 5 * Math.sin(life * 9 + k), GROUND - 46 * life, 2.4);
      }
    }
  }

  /** Water of the gaps, in front of the mouse that falls into it. */
  private drawWater({ mouse }: Level, time: number): void {
    const { water } = this;
    if (!water) return;
    const gap = GAPS.find(
      ({ left, right }) => mouse.x > left && mouse.x < right,
    );
    const wet = gap !== undefined && mouse.y > WATER_TOP;
    if (wet !== this.wasWet) {
      this.splashes?.emitParticleAt(mouse.x, WATER_TOP, wet ? 26 : 14);
    }
    this.wasWet = wet;
    for (const { left, right } of GAPS) {
      const top: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 16; i++) {
        const x = Linear(left, right, i / 16);
        const near = wet ? Math.max(0, 1 - Math.abs(x - mouse.x) / 60) : 0;
        const y =
          WATER_TOP +
          2.4 * Math.sin(x / 17 + time / 420) +
          1.6 * Math.sin(x / 9 - time / 300) +
          near * 4 * Math.sin(time / 90 + x / 8);
        top.push(new Phaser.Math.Vector2(x, y));
      }
      const corner = (x: number) => new Phaser.Math.Vector2(x, SCREEN.height);
      water
        .fillStyle(WATER, 0.36)
        .fillPoints([...top, corner(right), corner(left)], true)
        .fillStyle(WATER_DEEP, 0.3)
        .fillRect(left, 692, right - left, SCREEN.height - 692);
      // Broken and thin, unlike the edge of the ground.
      for (let i = 0; i < 16; i++) {
        const shine = 0.5 + 0.5 * Math.sin(i * 1.3 + time / 600);
        water
          .lineStyle(2, WATER_LIGHT, 0.15 + 0.6 * shine)
          .lineBetween(top[i].x, top[i].y, top[i + 1].x, top[i + 1].y);
      }
      for (let i = 0; i < 4; i++) {
        const wave = Math.sin(time / 700 + i * 2.1);
        water
          .fillStyle(WATER_LIGHT, 0.16 + 0.1 * wave)
          .fillEllipse(
            Linear(left + 26, right - 26, some(i + left)) + 8 * wave,
            WATER_TOP + 13 + 11 * i,
            34 + 12 * wave,
            2.4,
            12,
          );
      }
    }
  }

  private drawFlame(litMs: number | null, time: number): void {
    const lit = litMs !== null;
    const grown = lit ? Math.min(1, litMs / FLAME_GROW_MS) : 0;
    const size = Phaser.Math.Easing.Back.Out(grown);
    // It moves, so the change is not only a colour.
    const lick = Math.sin(time / 110) + 0.5 * Math.sin(time / 47);
    for (const [i, flame] of this.flame.entries()) {
      const share = i === 0 ? 1 : 0.62;
      flame
        .setVisible(lit)
        .setScale(
          size * share * (1 - 0.05 * lick),
          size * share * (1 + 0.09 * lick),
        )
        .setRotation(0.05 * Math.sin(time / 170 + i));
    }
    this.flameLight
      .setVisible(lit)
      .setScale((size * (3.6 + 0.12 * lick)) / this.scales.glow)
      .setAlpha(0.55 * grown);
  }

  private drawGate(closed: boolean, delta: number): void {
    const before = this.gateMs;
    this.gateMs = closed ? (before ?? 0) + delta : null;
    const share = Math.min(1, (this.gateMs ?? 0) / GATE_FALL_MS);
    this.gate.setVisible(closed).setY(Linear(-20, GROUND + 3, share ** 2));
    if (share === 1 && (before ?? 0) < GATE_FALL_MS) {
      this.scene.cameras.main.shake(160, 0.006);
      this.splashes?.emitParticleAt(this.gate.x + 20, GROUND - 4, 24);
    }
  }
}
