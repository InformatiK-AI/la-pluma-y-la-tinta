import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import type { GameEvent } from '../reglas/events';
import { MAX_PUDDLES } from '../reglas/fight';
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
  PUDDLES,
} from '../reglas/level';
import type { Puddle } from '../reglas/mouse';
import { assetUrl } from './assets';
import { effectOn } from './effects';
import { addFlame, flicker, liveFlame } from './fire';
import {
  COBWEB_SIZE,
  COBWEB_SPAN,
  COBWEB_SPAN_WIDTH,
  COBWEBS,
  createContour,
  FOG,
  some,
} from './haze';
import { coldAt, LIGHT_MAP, Lights, type Source } from './Lights';
import {
  AIR,
  BEAMS,
  BEAMS_OF_WOOD,
  CRACK_LEAN,
  CRACKS,
  DEPTHS,
  FAR,
  FRONT,
  FURNITURE,
  fireAt,
  HALL,
  HANGINGS,
  LAMPS,
  LEAKS,
  LITTER,
  NEAR,
  type Placed,
  SHELF_CANDLES,
  THREADS,
  WATCHERS,
  WATER_LINE,
  WEBS,
  WINDOWS,
} from './libraryMap';
import { Mirror, type Surface } from './Mirrors';
import { Mist } from './Mist';
import { letLightThrough, Materials } from './materials';
import { Particles } from './Particles';
import { Rain } from './Rain';
import { Shadows } from './Shadows';
import { createSheets, NAIL, SHEET_DETAIL } from './sheets';
import { addPanes, FROM_ABOVE, FROM_WINDOW, SLANT } from './skyLight';

const PIECES = 'biblioteca';
const WALL = 'biblioteca-fondo';
const FLOOR = 'biblioteca-suelo';

/** Murky water: green and grey, as blue is only for what can be absorbed. */
const WATER = 0x66745c;
const WATER_DEEP = 0x252b22;
const WATER_LIGHT = 0xb9c2a4;
const INK_LIGHT = 0xa9cdec;
/** The gaps, from the surface of the water to the bottom. */
const GAP_WALL = 0x454b3e;
const DEEP = [0x8d997e, 0x7b876f, 0x66725d, 0x525d4c, 0x3e483b];
/** Surface of the water in the gaps: a standing mouse keeps its head out. */
const WATER_TOP = 634;
/** The red light stays over the place where the monster will move. */
const RED_ENDS = 392;
/** The upper face of the ground, in its texture, goes back this much. */
const FACE = 9;
/** What nobody picked up stands on that face, behind the way of the mouse. */
const LITTER_LINE = GROUND - 2;
const EDGE = 0xeee3c5;
const HIT_FEEDBACK_MS = 160;
const PUDDLE_FADE_MS = 260;
const GATE_FALL_MS = 260;
const FLAME_GROW_MS = 500;
const INKWELL_FLAMES = [
  { x: 0, y: 0, size: 0.98, alpha: 0.72, seed: 2 },
  { x: -5, y: 1, size: 0.66, alpha: 0.9, seed: 5 },
  { x: 5, y: 1, size: 0.52, alpha: 1, seed: 8 },
] as const;
const MOTES = 64;
const PAGES = 3;
const GLINTS = 30;

/** Far and flooded, deep in a gap, wet ink and damp stone. */
const FLOOD: Surface = {
  ...{ line: WATER_LINE, top: WATER_LINE, height: GROUND - WATER_LINE + 4 },
  ...{ bend: 0.04, wave: 4, cover: 0.9, tint: [1, 1.02, 0.96, 0.85] },
};
const DEPTH_OF_GAP: Surface = {
  ...{ line: WATER_TOP, top: WATER_TOP, height: SCREEN.height - WATER_TOP },
  ...{ bend: 0.014, wave: 4, cover: 0.85, tint: [0.76, 0.84, 0.74, 0.5] },
};
const WET_INK: Surface = {
  ...{ line: GROUND - 8, top: GROUND - 8, height: 24, round: true },
  ...{ bend: 0.2, wave: 2.5, cover: 0.75, tint: [0.5, 0.86, 1.3, 0.72] },
};
const DAMP: Surface = {
  ...{ line: GROUND, top: GROUND + 4, height: 84, fade: 84 },
  ...{ bend: 0.006, wave: 2, cover: 0.5, tint: [0.94, 0.94, 0.9, 0.72] },
};

const { DegToRad, Linear } = Phaser.Math;
/** Drawing of each block of the level, in their order. */
const SOLIDS = [
  { name: 'fallen-b', flip: false },
  { name: 'tomes-low', flip: false },
  { name: 'tomes-high', flip: false },
  { name: 'tomes-low', flip: true },
  { name: 'fallen-b', flip: true },
  { name: 'fallen-a', flip: false },
  { name: 'pedestal', flip: false },
] as const;
const GAPS = FLOORS.filter(({ top }) => top > GROUND);
const BLOT_NAMES = Object.keys(BLOTS) as BlotName[];
const wrap = (value: number, span: number): number =>
  ((value % span) + span) % span;

/** What stops something that falls: water, the ground or a block. */
function floorAt(x: number): number {
  const over = ({ left, right }: { left: number; right: number }) =>
    x > left && x < right;
  if (GAPS.some(over)) return WATER_TOP;
  return BLOCKS.find(over)?.top ?? GROUND;
}

type Image = Phaser.GameObjects.Image;
interface Meta {
  scales: Record<string, number>;
  /** Tips of the candles, from the point where the drawing stands. */
  flames: Record<string, [number, number][]>;
  boards: Record<string, { reach: number; heights: number[] }>;
}
/** Bank of mist: how fast it moves by itself and with the camera. */
interface Bank {
  image: Phaser.GameObjects.TileSprite;
  drift: number;
  depth: number;
}
interface BlotView {
  body: Image;
  contour: Image;
  cracks: Image[];
  flash: Image;
}

/** The sunken library: draws the state of the level and never changes it. */
export class Library {
  private readonly scene: Phaser.Scene;
  private readonly meta: Meta;
  private readonly lights: Lights;
  private readonly materials: Materials;
  private readonly fog: Bank[] = [];
  private readonly mist: Mist;
  private readonly rain: Rain;
  private readonly shadows: Shadows;
  private readonly particles: Particles;
  /** The sky behind the glass of the windows. */
  private readonly panes: Image[];
  private readonly blots: Record<BlotName, BlotView>;
  private readonly beams: Image[];
  private readonly motes: Image[];
  private readonly pages: Image[];
  /** With the space that each one takes in its layer. */
  private readonly standing: { image: Image; left: number; right: number }[] =
    [];
  private readonly hangings: Image[];
  private readonly watchers: Image[];
  /** Shade where a thing touches another. */
  private readonly contacts: Image[] = [];
  private readonly backWater: Phaser.GameObjects.Graphics;
  /** Painted reflections, for when there are no real ones. */
  private readonly painted: Image[] = [];
  private readonly flood: Mirror;
  private gapMirrors: Mirror[] = [];
  private dampStone: Mirror[] = [];
  private inkMirrors: Mirror[] = [];
  private readonly gate: Image;
  private readonly flame: Image[];
  private readonly flameLight: Image;
  private readonly flameSmoke: Image;
  private puddles: { wet: Image; dry: Image }[] = [];
  /** Ink that the attacks of the monster leave on the ground. */
  private spilt: Image[] = [];
  private water?: Phaser.GameObjects.Graphics;
  private drops?: Phaser.GameObjects.Particles.ParticleEmitter;
  private splashes?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Time since the door began to fall, or null while it is open. */
  private gateMs: number | null = null;
  private wasWet = false;
  /** What is made from now on goes over the darkness. */
  private overDark = false;
  private readonly health: Record<BlotName, number> = { thin: 0, big: 0 };

  static preload(scene: Phaser.Scene): void {
    Lights.preload(scene);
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
    const data = scene.textures.get(PIECES).customData as { meta: Meta };
    this.meta = data.meta;

    // The map has to exist before what answers to it.
    Lights.createMap(scene);
    this.materials = new Materials(scene, [PIECES, FLOOR], LIGHT_MAP);
    const wall = scene.add.image(0, 0, WALL).setOrigin(0);
    // The ground hides the rest of it.
    wall
      .setScale(SCREEN.height / wall.height)
      .setScrollFactor(DEPTHS.wall, 1)
      .setCrop(0, 0, wall.width, (wall.height * (GROUND + 4)) / SCREEN.height);
    this.panes = addPanes(scene, WALL);
    this.rain = new Rain(scene);
    this.rain.addToWindows();
    for (const placed of FAR) this.stand(placed, DEPTHS.far, WATER_LINE - 6);
    this.addFog('fog-a', 190, 400, {
      alpha: 0.75,
      drift: 6,
      depth: DEPTHS.haze,
    });
    for (const placed of HALL) {
      this.stand(placed, DEPTHS.hall, WATER_LINE + 2);
    }
    this.mist = new Mist(scene);
    this.mist.addBack();
    for (const [i, placed] of NEAR.entries()) {
      const air = AIR.find(({ until }) => placed.x < until);
      const tint = air?.near ?? 0xffffff;
      this.painted.push(this.reflect(placed).setTint(tint));
      this.stand(placed, DEPTHS.near, WATER_LINE).setTint(tint);
      this.age(placed, i);
    }
    for (const placed of FURNITURE) {
      this.stand(placed, DEPTHS.near, WATER_LINE + 2);
    }
    for (const { name, x } of NEAR) {
      const { width } = scene.textures.getFrame(PIECES, name);
      const wide = (width * 1.25) / this.meta.scales[name];
      this.darken(x, WATER_LINE + 2, wide, 120, DEPTHS.near);
      // Between one shelf and the next.
      for (const side of [-0.4, 0.4]) {
        this.darken(x + side * wide, 330, 150, 620, DEPTHS.near, 0.6);
      }
    }
    // Between the shelves and the roof.
    for (let x = 0; x < 6800; x += 420) {
      this.darken(x, 0, 760, 330, DEPTHS.near);
    }
    for (const placed of [...BEAMS_OF_WOOD, ...WEBS, ...LAMPS]) {
      this.stand(placed, DEPTHS.near, 0);
    }
    this.hangWebs();
    const candles = this.shelfCandles();
    // Over the shelves, whose feet are under it.
    this.backWater = scene.add.graphics().setScrollFactor(DEPTHS.near, 1);
    this.addFog('fog-b', 380, 250, { alpha: 0.95, drift: -11, depth: 0.8 });
    // The mist would hide it.
    this.flood = new Mirror(scene, FLOOD);

    this.shadows = new Shadows(scene);
    this.drawGround();
    for (const placed of LITTER) {
      const image = this.stand(placed, 1, LITTER_LINE);
      if (placed.name === 'post') this.shadows.add(image);
    }
    this.soil();
    this.gate = this.piece('gate', GATE.right + 8, 0);
    this.shadows.add(this.piece('inkwell', CHECKPOINT_X, GROUND + 2));
    this.shadows.addContacts();

    this.lights = new Lights(scene, [
      ...WINDOWS.map((window) => ({
        ...window,
        ...{ depth: DEPTHS.wall, tone: 'cold' as const },
      })),
      ...LAMPS.map((placed) => this.burn(placed, DEPTHS.near, 0)),
      ...FURNITURE.filter(({ name }) => name === 'desk').map((placed) =>
        this.burn(placed, DEPTHS.near, WATER_LINE + 2),
      ),
      ...candles,
      ...LITTER.filter(({ name, out }) => name in this.meta.flames && !out).map(
        (placed) => this.burn(placed, 1, LITTER_LINE),
      ),
    ]);
    this.overDark = true;
    const post = LITTER.find(({ name }) => name === 'post');
    if (post)
      this.lights.covers.push({ left: post.x - 34, right: post.x + 34 });
    // The edge of what can be stepped on is clear also where it is dark.
    const edge = scene.add.graphics();
    for (const { left, right, top } of [...FLOORS, ...BLOCKS]) {
      // The bottom of a gap stays dim: a bright line would close it as a box.
      if (top > GROUND) edge.fillStyle(EDGE, 0.1);
      else edge.fillStyle(EDGE, 0.8);
      edge.fillRect(left, top, right - left, 4);
    }
    // What shines by itself goes over the darkness.
    this.mist.addLight(LIGHT_MAP, this.lights.flames);
    this.rain.addToCracks();
    this.beams = BEAMS.map(({ x, size }) =>
      this.piece('beam', x, -30, size)
        .setScrollFactor(DEPTHS.far, 1)
        .setBlendMode(Phaser.BlendModes.ADD),
    );
    this.hangings = this.hang();
    this.particles = new Particles(scene);
    this.watchers = WATCHERS.map(({ name, x, y }) =>
      this.piece(name, x, y).setScrollFactor(DEPTHS.near, 1),
    );
    // Over the darkness, so that they stand out from the shelves behind them.
    this.blots = { thin: this.blot('thin'), big: this.blot('big') };
    for (const { body } of Object.values(this.blots)) this.shadows.add(body);
    this.pages = Array.from({ length: PAGES }, () =>
      this.piece('page', 0, 0).setScrollFactor(0).setTint(0xe0d8bc),
    );
    for (const page of this.pages) letLightThrough(page);
    this.flameLight = scene.add
      .image(CHECKPOINT_X, GROUND - 124, 'light-teal')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    this.flameSmoke = scene.add
      .image(CHECKPOINT_X, GROUND - 170, 'smoke')
      .setOrigin(0.5, 1)
      .setVisible(false);
    // Three flames in one: a wide one behind, and two that cross in front.
    this.flame = INKWELL_FLAMES.map(({ x, y }) =>
      addFlame(scene, 'large', 'teal', CHECKPOINT_X + x, GROUND - 84 + y),
    );
    for (const flame of this.flame) flame.setVisible(false);
    this.motes = Array.from({ length: MOTES }, (_, i) =>
      scene.add
        .image(0, 0, 'mote')
        .setScale(0.22 + 0.42 * some(i) ** 2)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD),
    );
  }

  /** What covers the mouse. Call it after creating the mouse. */
  addFront(): void {
    const { scene } = this;
    this.dampStone = FLOORS.map(() => new Mirror(scene, DAMP));
    this.puddles = PUDDLES.map(({ left, right }) => {
      const x = (left + right) / 2;
      return {
        dry: this.piece('puddle-dry', x, GROUND + 4),
        wet: this.piece('puddle', x, GROUND + 4),
      };
    });
    this.spilt = Array.from({ length: MAX_PUDDLES }, () =>
      this.piece('puddle', 0, GROUND + 4).setVisible(false),
    );
    this.inkMirrors = [...PUDDLES, ...this.spilt].map(
      () => new Mirror(scene, WET_INK),
    );
    this.gapMirrors = GAPS.map(() => new Mirror(scene, DEPTH_OF_GAP));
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
    // The broken stones go in front of the water, so its sides are not straight.
    for (const { left, right } of GAPS) {
      // Two sides that do not mirror each other, as dark as the ground.
      this.piece('lip-a', left, GROUND).setTint(0x8a8272);
      this.piece('lip-b', right, GROUND).setFlipX(true).setTint(0x8a8272);
    }
    this.particles.addFront();
    this.addFog('fog-a', 512, 130, { alpha: 0.2, drift: 19, depth: 1.12 });
    // Out of focus, in the corner where the level begins.
    scene.add
      .image(-6, -14, COBWEBS[3])
      .setOrigin(0)
      .setScale(1.7)
      .setAlpha(0.42)
      .setScrollFactor(DEPTHS.front, 1);
    for (const placed of FRONT) this.stand(placed, DEPTHS.front, 0);
  }

  /** What shines by itself, and how much: the inkwell has three flames. */
  get shining(): (readonly [Image, number])[] {
    return [
      ...this.lights.fire.map((image) => [image, 0.9] as const),
      ...this.flame.map((image) => [image, 0.42] as const),
      ...this.watchers.map((image) => [image, 0.75] as const),
    ];
  }

  /** Dark brush stroke under a text of the screen. */
  addPlate(x: number, y: number, width: number, height: number): Image {
    return this.piece('plate', x, y)
      .setDisplaySize(width, height)
      .setScrollFactor(0);
  }

  /** Reacts to what happened in a step of the rules. */
  hear(event: GameEvent, level: Level): void {
    this.particles.hear(event, level, floorAt);
  }

  /** It also leaves a shadow on what is behind, and on the ground. */
  shade(sprite: Phaser.GameObjects.Sprite, wide: number): void {
    this.shadows.add(sprite, wide);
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
    this.materials.draw(this.scene.cameras.main.scrollX);
    this.hideFar();
    if (!effectOn('occlusion')) {
      for (const image of this.contacts) image.setVisible(false);
    }
    for (const pane of this.panes) pane.setVisible(effectOn('sky'));
    // They hang from their upper side, and the air moves them.
    for (const [i, sheet] of this.hangings.entries()) {
      const { turn = 0 } = HANGINGS[i];
      const sway = 1.6 * Math.sin(time / 1300 + i * 1.7);
      sheet.setRotation(DegToRad(turn + sway));
    }
    this.drawAir(time);
    this.drawWatchers(time);
    this.drawBackWater(time);
    for (const name of BLOT_NAMES) this.drawBlot(name, level, time);
    this.drawPuddles(level, time);
    this.drawWater(level, time);
    this.drawMirrors(level);
    this.drawFlame(level.checkpointMs, time);
    this.drawGate(level.arenaClosed, delta);
    this.drawLeaks(time);
    this.rain.draw(time, floorAt, this.water);
    this.lightUp(level, time);
    this.particles.draw(this.lights, floorAt, GAPS, delta);
  }

  /** Every drawing of the library is made here, whatever file it comes from. */
  private piece(name: string, x: number, y: number, size = 1): Image {
    const image = this.scene.add
      .image(x, y, PIECES, name)
      .setScale(size / this.meta.scales[name]);
    this.materials.add(image, this.overDark);
    return image;
  }

  private stand(placed: Placed, depth: number, ground: number): Image {
    const { name, x, y = ground, turn = 0, flip = false } = placed;
    const image = this.piece(name, x, y)
      .setScrollFactor(depth, 1)
      .setRotation(DegToRad(turn))
      .setFlipX(flip);
    return this.own(image);
  }

  private darken(
    x: number,
    y: number,
    width: number,
    height: number,
    depth = 1,
    alpha = 1,
  ): void {
    const image = this.scene.add
      .image(x, y, 'contact')
      .setDisplaySize(width, height)
      .setAlpha(alpha)
      .setScrollFactor(depth, 1);
    this.contacts.push(this.own(image));
  }

  /** From now on it is only drawn when it is on the screen. */
  private own(image: Image): Image {
    const { left, right } = image.getBounds();
    this.standing.push({ image, left, right });
    return image;
  }

  /** Without WebGL each bank costs too much: only the main one is left. */
  private addFog(
    key: string,
    top: number,
    height: number,
    { alpha, drift, depth }: { alpha: number; drift: number; depth: number },
  ): void {
    if (this.scene.renderer.type !== Phaser.WEBGL && depth !== 0.8) return;
    const image = this.scene.add
      .tileSprite(0, top, SCREEN.width, height, key)
      .setOrigin(0)
      .setScrollFactor(0)
      .setAlpha(alpha)
      .setTileScale(2.6, height / FOG.height);
    this.fog.push({ image, drift, depth });
  }

  /** A point of a drawing that is turned, in its layer. */
  private pointOf(placed: Placed, x: number, y: number, ground = WATER_LINE) {
    const turn = DegToRad(placed.turn ?? 0);
    const point = new Phaser.Math.Vector2(x, y).rotate(turn);
    return point.add(new Phaser.Math.Vector2(placed.x, placed.y ?? ground));
  }

  /** Light of the candles of a drawing. */
  private burn(placed: Placed, depth: number, ground: number): Source {
    const { name, x, y = ground, flip = false } = placed;
    const tips = this.meta.flames[name].map(
      ([dx, dy]) => [flip ? -dx : dx, dy] as const,
    );
    const middle = tips.reduce((sum, [dx]) => sum + dx, 0) / tips.length;
    const height = tips.reduce((sum, [, dy]) => sum + dy, 0) / tips.length;
    const many = tips.length;
    const tone = fireAt(x, depth);
    const place = { x: x + middle, y: y + height, depth, tone };
    const flames = tips.map(([dx, dy]) => [dx - middle, dy - height] as const);
    if (name === 'brazier') {
      return {
        ...{ ...place, flames, large: true, sparks: 5, size: 0.74 },
        // Wide and low: it must not reach the floor nor who stands on it.
        ...{ radius: RED_ENDS - place.y, wide: 1.7, power: 0.95, halo: 0.36 },
      };
    }
    // In the silent room the only candles of the floor are about to go out.
    const weak = place.y > 400 && x > 7680;
    return {
      ...{ ...place, flames, tone: weak ? 'warm' : tone },
      radius: weak ? 190 : many > 4 ? 410 : many > 1 ? 330 : 270,
      power: weak ? 0.42 : many > 4 ? 0.8 : 0.72,
      halo: weak ? 0.12 : many > 4 ? 0.3 : 0.26,
      size: weak ? 0.4 : many > 4 ? 0.58 : 0.54,
      sparks: many > 4 ? 2 : 0,
    };
  }

  private shelfCandles(): Source[] {
    return SHELF_CANDLES.map(([index, board, share]) => {
      const shelf = NEAR[index];
      const { reach, heights } = this.meta.boards[shelf.name];
      const { x, y } = this.pointOf(shelf, reach * share, heights[board]);
      const placed = { name: 'stub', x, y: y + 2 };
      this.stand(placed, DEPTHS.near, 0);
      return { ...this.burn(placed, DEPTHS.near, 0), radius: 200, halo: 0.22 };
    });
  }

  /** Dust, damp, mould and webs of a bookcase. */
  private age(placed: Placed, seed: number): void {
    const boards = this.meta.boards[placed.name];
    if (!boards) return;
    const { reach, heights } = boards;
    const { scene } = this;
    const top = heights[0] - (heights[1] - heights[0]);
    const put = (key: string, x: number, y: number) => {
      const point = this.pointOf(placed, x, y);
      return scene.add
        .image(point.x, point.y, key)
        .setRotation(DegToRad(placed.turn ?? 0))
        .setScrollFactor(DEPTHS.near, 1);
    };
    for (let i = 0; i < 4; i++) {
      const n = seed * 7 + i;
      const x = reach * (1.2 * some(n) - 0.6);
      const y = top * (0.15 + 0.8 * some(n + 40));
      const size = 0.7 + 0.65 * some(n + 80);
      this.own(
        put(i % 2 ? 'mould' : 'stain', x, y)
          .setScale(size, size * (1 + some(n + 120)))
          .setAlpha(0.9),
      );
    }
    // What dripped from the roof runs down from the cornice.
    this.own(
      put('runs', reach * (some(seed + 61) - 0.5), top + 8)
        .setOrigin(0.5, 0)
        .setScale(0.6 + 0.35 * some(seed + 71), 1.5 + 1.2 * some(seed + 81)),
    );
    const cornice = put('dust', 0, top - 9).setOrigin(0.5, 0.8);
    this.own(cornice.setDisplaySize(reach * 2 + 60, 30));
    for (const side of [-1, 1]) {
      const n = seed * 3 + side;
      if (some(n + 7) < 0.2) continue;
      // Inside of the case on one side, and out of it on the other.
      const out = some(n + 19) < 0.45;
      const x = side * (out ? reach + 36 : reach + 17);
      const kind = COBWEBS[(seed * 2 + side + 1) % COBWEBS.length];
      const web = put(kind, x, top + (out ? 6 : 16));
      const flip = out ? side < 0 : side > 0;
      const size = 0.6 + 0.55 * some(n + 31);
      const tall = size * (0.75 + 0.5 * some(n + 43));
      this.own(web.setOrigin(0).setScale(flip ? -size : size, tall));
    }
  }

  /** Canvas has no way to light them, and they would shine in the dark. */
  private hang(): Image[] {
    const { scene } = this;
    if (scene.renderer.type !== Phaser.WEBGL) return [];
    createSheets(scene);
    return HANGINGS.map(({ name, x, y = 0, flip = false, size = 1 }) => {
      const sheet = scene.add
        .image(x, y, name)
        // It turns around its nail.
        .setOrigin(
          0.5,
          NAIL / this.scene.textures.get(name).getSourceImage().height,
        )
        .setScale(size / SHEET_DETAIL)
        .setFlipX(flip)
        .setScrollFactor(DEPTHS.near, 1);
      letLightThrough(sheet);
      return this.own(sheet);
    });
  }

  /** Long threads that sag between two high places. */
  private hangWebs(): void {
    for (const { from, to } of THREADS) {
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const long = Math.hypot(dx, dy) / COBWEB_SPAN_WIDTH;
      this.own(
        this.scene.add
          .image(from[0], from[1], COBWEB_SPAN)
          .setOrigin(0, 0.03)
          .setScale(long, 0.55 + 0.35 * long)
          .setRotation(Math.atan2(dy, dx))
          .setScrollFactor(DEPTHS.near, 1),
      );
    }
  }

  /** Damp and mould on the front of the ground and of the blocks. */
  private soil(): void {
    const { scene } = this;
    const near = (x: number, margin: number) =>
      GAPS.some(({ left, right }) => x > left - margin && x < right + margin);
    for (let i = 0; i < 58; i++) {
      const x = i * 178 + 110 * some(i);
      const wide = 0.7 + 0.7 * some(i + 70);
      if (near(x, 128 * wide)) continue;
      // Crusts that run down from the edge, and damp under them.
      this.own(
        scene.add
          .image(x, GROUND + 7, 'runs')
          .setOrigin(0.5, 0)
          .setScale(i % 2 ? wide : -wide, 0.6 + 0.55 * some(i + 9)),
      );
      if (i % 2) continue;
      this.own(
        scene.add
          .image(x + 60, GROUND + 60 + 24 * some(i + 19), 'mould')
          .setScale(wide * 1.2, 0.6),
      );
    }
    for (let i = 0; i < 34; i++) {
      const x = i * 305 + 190 * some(i + 27);
      const wide = 0.45 + 0.6 * some(i + 37);
      if (near(x, 128 * wide)) continue;
      this.own(
        scene.add
          .image(x, GROUND + 2, 'silt')
          .setOrigin(0.5, 1)
          .setScale(i % 2 ? wide : -wide, 0.6 + 0.4 * some(i + 47)),
      );
    }
    for (const [i, { left, right, top, bottom }] of BLOCKS.entries()) {
      const web = scene.add
        .image(
          i % 2 ? right - 3 : left + 3,
          top + 16,
          COBWEBS[(i * 3 + 1) % COBWEBS.length],
        )
        .setOrigin(0)
        .setAlpha(0.75);
      const size = Math.min(0.42, (bottom - top - 20) / COBWEB_SIZE.height);
      this.own(web.setScale(i % 2 ? -size : size, size));
    }
  }

  /** The same drawing upside down in the water, up to where the ground is. */
  private reflect(placed: Placed): Image {
    const image = this.stand(placed, DEPTHS.near, WATER_LINE);
    const { width, height } = image;
    const depth = 120 * this.meta.scales[placed.name];
    return image
      .setCrop(0, height - depth, width, depth)
      .setRotation(-image.rotation)
      .setScale(image.scaleX, -image.scaleY)
      .setAlpha(0.75);
  }

  private drawGround(): void {
    const { scene } = this;
    const back = scene.add.graphics();
    for (const { left, right } of GAPS) {
      const width = right - left;
      const step = (SCREEN.height - WATER_TOP) / DEEP.length;
      back
        .fillStyle(GAP_WALL)
        .fillRect(left, GROUND, width, WATER_TOP - GROUND);
      for (const [i, colour] of DEEP.entries()) {
        back
          .fillStyle(colour)
          .fillRect(left, WATER_TOP + i * step, width, step);
      }
    }
    for (const { left, right } of GAPS) {
      // The same stones in the dark, without their lit edge.
      scene.add
        .tileSprite(left, GROUND, right - left, 100, FLOOR)
        .setOrigin(0)
        .setTilePosition(left + 400, FACE + 26)
        .setAlpha(0.3);
    }
    for (const { left, right, top } of FLOORS) {
      const low = top > GROUND;
      const back = low ? 0 : FACE;
      const floor = scene.add
        .tileSprite(
          ...([left, top - back, right - left] as const),
          ...([SCREEN.height - top + back, FLOOR] as const),
        )
        .setOrigin(0)
        .setTilePosition(left, FACE - back);
      this.materials.add(floor);
      if (low) floor.setTint(0x55584c);
    }
    for (const { left, right, top, bottom } of BLOCKS) {
      const [middle, wide] = [(left + right) / 2, right - left];
      // Behind it, and on the ground at both sides.
      this.darken(
        middle,
        (top + bottom) / 2 + 20,
        wide + 150,
        bottom - top + 90,
      );
      this.darken(middle, GROUND, wide + 110, 40);
      this.darken(middle, GROUND + 12, wide + 60, 60);
    }
    for (const [i, { left, right, top }] of BLOCKS.entries()) {
      const { name, flip } = SOLIDS[i];
      // A mirrored drawing goes to the left of its point.
      const block = this.piece(name, flip ? right : left, top);
      this.shadows.addBlock(block.setFlipX(flip));
    }
  }

  private blot(name: BlotName): BlotView {
    const { left, top } = BLOTS[name].box;
    const at = (frame: string) => this.piece(frame, left, top);
    const body = at(`blot-${name}`).setTint(0xd2d6cc);
    const contour = this.scene.add
      .image(left, top, createContour(this.scene, PIECES, `blot-${name}`))
      .setOrigin(body.originX, body.originY);
    return {
      ...{ body, contour },
      cracks: BLOTS[name].cracksAt.map((_, i) => at(`blot-${name}-${i + 1}`)),
      flash: at(`blot-${name}`).setBlendMode(Phaser.BlendModes.ADD),
    };
  }

  private drawBlot(name: BlotName, level: Level, time: number): void {
    const { body, contour, cracks, flash } = this.blots[name];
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
    for (const image of [body, contour]) {
      image.setVisible(whole).setX(x).setScale(1, breath);
    }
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

  /** They blink at different times. */
  private drawWatchers(time: number): void {
    for (const [i, eyes] of this.watchers.entries()) {
      const cycle = wrap(time / 1000 + i * 2.7, 5.5 + i * 0.6);
      const open = Phaser.Math.Clamp(Math.abs(cycle - 1.1) / 0.09 - 1, 0, 1);
      const awake = Phaser.Math.Clamp((cycle - 0.2) * 3, 0, 1);
      const { size } = WATCHERS[i];
      eyes.setScale(size, size * Math.max(0.05, open)).setAlpha(awake);
    }
  }

  /** Beams, mist, dust and loose pages. All of it wraps around the screen. */
  private drawAir(time: number): void {
    const { scrollX } = this.scene.cameras.main;
    const misty = effectOn('fog');
    this.drawMist(scrollX);
    for (const [i, beam] of this.beams.entries()) {
      beam
        .setVisible(!misty)
        .setAlpha(0.6 + 0.2 * Math.sin(time / 2300 + i * 1.9));
    }
    for (const { image, drift, depth } of this.fog) {
      const x = scrollX * depth + (time / 1000) * drift;
      image.setTilePosition(x / image.tileScaleX, 0);
      // The mist of the back takes the place of this bank.
      image.setVisible(!misty || depth !== DEPTHS.haze);
    }
    const [width, height] = [SCREEN.width + 40, 620];
    for (const [i, mote] of this.motes.entries()) {
      const depth = 0.5 + 0.6 * some(i);
      const sway = 22 * Math.sin(time / 1900 + i * 2.3);
      const rise = (time / 1000) * (3 + 8 * some(i + 4));
      const x = wrap(some(i + 9) * width + sway - scrollX * depth, width) - 20;
      const y = wrap(some(i + 23) * height - rise, height);
      // Dust is only seen where there is light.
      const beam = this.beams.some(
        ({ x: from, scaleX }, k) =>
          Math.abs(from - scrollX * DEPTHS.far - y * 0.3 - x) <
            (24 + y * 0.12) * BEAMS[k].size && scaleX > 0,
      );
      const lit = Math.max(beam ? 0.75 : 0, this.lights.at(x, y));
      const shine = 0.65 + 0.35 * Math.sin(time / 420 + i * 1.9);
      mote.setPosition(x, y).setAlpha(0.02 + 0.95 * lit * shine);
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

  private drawMist(scrollX: number): void {
    const sky = effectOn('sky');
    this.mist.draw(
      [
        ...CRACKS.map(({ x, wide }) => ({
          x: x - scrollX + CRACK_LEAN * GROUND,
          ...{ wide, lean: CRACK_LEAN, power: sky ? 0.62 : 0.5 },
          tone: sky ? FROM_ABOVE : undefined,
        })),
        ...BEAMS.map(({ x, size }) => ({
          // It turns around the middle of its height.
          x: x - scrollX * DEPTHS.far + 10 + (sky ? 260 * (SLANT - 0.3) : 0),
          ...{ wide: 62 * size, lean: sky ? SLANT : 0.3 },
          power: sky ? 0.55 : 0.36,
          tone: sky ? FROM_WINDOW : undefined,
        })),
      ],
      coldAt(scrollX),
    );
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

  /** Each surface shows what is over it, if it is on the screen. */
  private drawMirrors({ puddles, fight }: Level): void {
    const { scrollX } = this.scene.cameras.main;
    this.flood.show(0, SCREEN.width, scrollX * DEPTHS.near);
    for (const [i, { left, right }] of GAPS.entries()) {
      this.gapMirrors[i].show(left - scrollX, right - scrollX, scrollX);
    }
    for (const [i, { left, right, top }] of FLOORS.entries()) {
      const wet = top === GROUND;
      this.dampStone[i].show(left - scrollX, right - scrollX, scrollX, wet);
    }
    const ink = [...PUDDLES, ...(fight?.puddles ?? [])];
    for (const [i, mirror] of this.inkMirrors.entries()) {
      const puddle = ink[i];
      const wet = puddle !== undefined && (puddles[i] ?? null) === null;
      const [left, right] = wet ? [puddle.left, puddle.right] : [0, 0];
      mirror.show(left - 4 - scrollX, right + 4 - scrollX, scrollX, wet);
    }
    if (!effectOn('reflections')) return;
    for (const image of this.painted) image.setVisible(false);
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
      this.drawShine(water, PUDDLES[i], i, alpha, time);
    }
    const spilt = level.fight?.puddles ?? [];
    for (const [i, image] of this.spilt.entries()) {
      const puddle = spilt[i];
      image.setVisible(puddle !== undefined);
      if (!puddle) continue;
      image
        .setX((puddle.left + puddle.right) / 2)
        .setScale(1, 1 + 0.05 * Math.sin(time / 480 + i));
      this.drawShine(water, puddle, i, 1, time);
    }
  }

  /** The light moves, so the ink can be told apart without its colour. */
  private drawShine(
    water: Phaser.GameObjects.Graphics,
    { left, right }: Puddle,
    seed: number,
    alpha: number,
    time: number,
  ): void {
    for (const [k, share] of [0.2, 0.5, 0.78].entries()) {
      const wave = Math.sin(time / 420 + k * 2);
      const long = 26 + 12 * Math.cos(time / 510 + k);
      const x = Linear(left, right, share) + 11 * wave;
      water
        .fillStyle(INK_LIGHT, alpha)
        .fillEllipse(x, GROUND + 3 + (k % 2) * 6, long, 3, 12);
    }
    for (let k = 0; k < 6; k++) {
      const life = wrap(time / 1500 + some(k + seed * 7), 1);
      const x = Linear(left + 14, right - 14, some(k * 3 + seed));
      water
        .fillStyle(INK_LIGHT, 0.85 * (1 - life) * alpha)
        .fillCircle(x + 5 * Math.sin(life * 9 + k), GROUND - 46 * life, 2.4);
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
        .fillStyle(WATER, 0.24)
        .fillPoints([...top, corner(right), corner(left)], true);
      // Thicker towards the bottom, like dirty water.
      for (const [i, y] of [650, 668, 684, 696].entries()) {
        water
          .fillStyle(WATER_DEEP, 0.1 + 0.05 * i)
          .fillRect(left, y, right - left, SCREEN.height - y);
      }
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
    const strength = flicker(4, time);
    for (const [i, flame] of this.flame.entries()) {
      const { size: own, alpha, seed } = INKWELL_FLAMES[i];
      flame.setVisible(lit).setAlpha(alpha);
      liveFlame(flame, seed, time * (1 + 0.12 * i), own * size, strength);
    }
    const reach = size * 380 * strength;
    this.flameLight
      .setVisible(lit)
      .setDisplaySize(reach, reach)
      .setAlpha(0.34 * grown * strength ** 2);
    const age = (time / 4300) % 1;
    this.flameSmoke
      .setVisible(lit)
      .setPosition(
        CHECKPOINT_X + 9 * Math.sin(age * 5),
        GROUND - 165 - 80 * age,
      )
      .setScale(0.9 + 0.9 * age, 1 + 0.8 * age)
      .setAlpha(0.32 * grown * Math.sin(Math.PI * age));
    if (!lit) return;
    this.lights.extra.push({
      ...{ x: CHECKPOINT_X, y: GROUND - 130, depth: 1, tone: 'teal' },
      ...{ radius: 440 * grown * strength, power: 0.66 * strength },
    });
  }

  /** Drops from the roof, and the rings that they leave. */
  private drawLeaks(time: number): void {
    const { water } = this;
    if (!water) return;
    const { scrollX } = this.scene.cameras.main;
    for (const [i, x] of LEAKS.entries()) {
      if (x < scrollX - 40 || x > scrollX + SCREEN.width + 40) continue;
      const gap = GAPS.some(({ left, right }) => x > left && x < right);
      const end = gap ? WATER_TOP : GROUND + 3;
      const age = wrap(time + i * 830, 2300 + 310 * i) / 1000;
      const y = 40 + 900 * age * age;
      if (y < end) {
        water.fillStyle(WATER_LIGHT, 0.75).fillEllipse(x, y, 3, 11, 10);
        continue;
      }
      const wide = (age - Math.sqrt((end - 40) / 900)) * 150;
      if (wide > 60) continue;
      water
        .lineStyle(2, WATER_LIGHT, 0.8 * (1 - wide / 60))
        .strokeEllipse(x, end, wide, wide * 0.18, 20);
    }
  }

  /** The mouse is dark: some light goes with it, and with the living ink. */
  private lightUp({ mouse, puddles, fight }: Level, time: number): void {
    const { extra } = this.lights;
    extra.push({
      ...{ x: mouse.x, y: mouse.y - 56, depth: 1, tone: 'bone' },
      ...{ radius: 190, power: 0.5 },
    });
    const living = PUDDLES.filter((_, i) => puddles[i] === null);
    for (const { left, right } of [...living, ...(fight?.puddles ?? [])]) {
      const pulse = 0.5 + 0.08 * Math.sin(time / 480 + left);
      extra.push({
        ...{ x: (left + right) / 2, y: GROUND - 8, depth: 1, tone: 'blue' },
        ...{ radius: 200, power: pulse },
      });
    }
    this.shadows.draw(this.lights, floorAt);
    this.lights.draw(time);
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
