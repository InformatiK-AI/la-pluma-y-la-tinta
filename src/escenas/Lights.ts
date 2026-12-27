import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { effectOn } from './effects';
import { addFlame, createFire, flicker, liveFlame } from './fire';
import { createHaze, LIGHT_SIZE, MAP, some, type Tone } from './haze';
import { WATER_LINE } from './libraryMap';

export const LIGHT_MAP = 'light-map';
const { ADD, MULTIPLY } = Phaser.BlendModes;
/** From this place of the camera the air is as cold as in the final room. */
const COLD = { from: 5200, to: 7600 } as const;

/** From 0 to 1, for a place of the camera. */
export const coldAt = (scrollX: number): number =>
  Phaser.Math.Clamp((scrollX - COLD.from) / (COLD.to - COLD.from), 0, 1);

export interface Source {
  x: number;
  y: number;
  /** How much it moves with the camera. */
  depth: number;
  radius: number;
  /** More than 1 for a light that is wider than high. */
  wide?: number;
  /** 1 lights completely what is next to it. */
  power: number;
  tone: Tone;
  /** Light in the air around it: 0 for none. */
  halo?: number;
  /** Points where a flame burns, from (x, y), and its size. */
  flames?: readonly (readonly [number, number])[];
  size?: number;
  /** Fire of a bowl instead of candles. */
  large?: boolean;
  sparks?: number;
}

/** A light in its place of the screen, and what is left of it. */
export interface Reaching {
  x: number;
  y: number;
  power: number;
}

type Image = Phaser.GameObjects.Image;
interface Burning {
  source: Source;
  seed: number;
  halo?: Image;
  flames: Image[];
  sparks: Image[];
  smoke?: Image;
  glint?: Image;
}

/** Colour that a flame loses here comes back with its glow. */
const DEEPER: Partial<Record<Tone, number>> = {
  warm: 0xffc988,
  teal: 0xb8f0e4,
};

/** Light on the water of the back, for each colour that may reach it. */
const GLINT = { top: WATER_LINE + 3, height: 34 } as const;
/** How much light of others arrives where a flame is seen. */
function crowd(source: Source, all: readonly Source[]): number {
  const middle = SCREEN.width / 2;
  const scroll = (source.x - middle) / source.depth;
  let sum = 0;
  for (const other of all) {
    if (other === source || !other.flames) continue;
    const dx = other.x - scroll * other.depth - middle;
    const away = Math.hypot(dx, other.y - source.y) / (0.95 * other.radius);
    sum += other.power * Math.max(0, 1 - away);
  }
  return sum;
}

/**
 * Darkness with holes: a small picture of all the light of the screen, which
 * multiplies what is behind the mouse, and over it what shines by itself.
 */
export class Lights {
  /** Light of this frame that is not in a fixed place. */
  readonly extra: Source[] = [];
  /** Things beside the way of the mouse that hide the fire behind them. */
  readonly covers: { left: number; right: number }[] = [];
  private readonly scene: Phaser.Scene;
  private readonly map: Phaser.Textures.DynamicTexture | null;
  private readonly burning: Burning[];

  static preload(scene: Phaser.Scene): void {
    createHaze(scene);
    createFire(scene);
  }

  static createMap(scene: Phaser.Scene): Phaser.Textures.DynamicTexture | null {
    const { textures } = scene;
    return textures.exists(LIGHT_MAP)
      ? (textures.get(LIGHT_MAP) as Phaser.Textures.DynamicTexture)
      : textures.addDynamicTexture(LIGHT_MAP, MAP.width, MAP.height);
  }

  constructor(scene: Phaser.Scene, sources: readonly Source[]) {
    this.scene = scene;
    this.map = Lights.createMap(scene);
    // A little larger than the screen, which shakes sometimes.
    scene.add
      .image(SCREEN.width / 2, SCREEN.height / 2, LIGHT_MAP)
      .setScale(MAP.scale * 1.02)
      .setScrollFactor(0)
      .setBlendMode(MULTIPLY);
    this.burning = sources.map((source, i) => this.light(source, i, sources));
  }

  private light(given: Source, index: number, all: readonly Source[]): Burning {
    const { scene } = this;
    // Candles that are together share their light, so that it never burns out.
    const near = given.flames ? crowd(given, all) : 0;
    const source = {
      ...given,
      power: given.power / (1 + 0.95 * near),
      halo: (given.halo ?? 0) / (1 + 1.3 * near),
    };
    const { x, y, depth, tone, halo, flames = [] } = source;
    const { large = false, sparks = 0 } = source;
    const fire = tone === 'teal' || tone === 'red' ? tone : 'warm';
    const shining = (key: string) =>
      scene.add.image(x, y, key).setScrollFactor(depth, 1).setBlendMode(ADD);
    const burns = flames.length > 0;
    return {
      ...{ source, seed: some(index + 3) * 10 },
      glint:
        burns && tone !== 'red'
          ? shining(`glint-${fire}`).setY(GLINT.top).setOrigin(0.5, 0)
          : undefined,
      halo: halo > 0 ? shining(`light-${tone}`) : undefined,
      smoke:
        sparks > 0
          ? scene.add
              .image(x, y, 'smoke')
              .setOrigin(0.5, 1)
              .setScrollFactor(depth, 1)
          : undefined,
      flames: flames.map(([dx, dy]) =>
        addFlame(
          ...([
            scene,
            large ? 'large' : 'small',
            fire,
            x + dx,
            y + dy,
          ] as const),
        ).setScrollFactor(depth, 1),
      ),
      sparks: Array.from({ length: sparks }, () =>
        shining(fire === 'red' ? 'spark-red' : 'spark-warm'),
      ),
    };
  }

  /** Everything that burns, for who makes it glow. */
  get fire(): Image[] {
    return this.burning.flatMap(({ flames, sparks }) => [...flames, ...sparks]);
  }

  get flames(): Image[] {
    return this.burning.flatMap(({ flames }) => flames);
  }

  draw(time: number): void {
    const { scrollX } = this.scene.cameras.main;
    const { map } = this;
    if (!map) return;
    const cold = coldAt(scrollX);
    const corner = { originX: 0, originY: 0 };
    map.stamp('dark-warm', undefined, 0, 0, corner);
    if (cold > 0) {
      map.stamp('dark-cold', undefined, 0, 0, { ...corner, alpha: cold });
    }
    if (effectOn('sky')) {
      map.stamp('dark-sky', undefined, 0, 0, { ...corner, alpha: 0.8 });
    }
    const glows = effectOn('bloom');
    for (const burning of this.burning) {
      const { source, seed, halo, flames } = burning;
      const { x, y, depth, radius, power, size = 1 } = source;
      const middle = x - scrollX * depth;
      const seen = middle > -radius && middle < SCREEN.width + radius;
      const { smoke, glint, sparks } = burning;
      for (const image of [halo, smoke, glint, ...flames, ...sparks]) {
        image?.setVisible(seen);
      }
      if (!seen) continue;
      // The light and the flames grow and shrink together.
      const strength = flames.length > 0 ? flicker(seed, time) : 1;
      const shown = depth < 1 ? this.shown(middle + scrollX) : 1;
      for (const [i, flame] of flames.entries()) {
        liveFlame(flame, seed + i * 3.1, time, size, strength);
        flame
          .setAlpha(shown)
          .setTint((glows && DEEPER[source.tone]) || 0xffffff);
      }
      const reach = radius * (0.55 + 0.45 * strength);
      halo
        ?.setAlpha((source.halo ?? 0) * strength ** 2 * shown)
        .setDisplaySize(reach * 1.3, reach * 1.3);
      const sway = 0.5 + 0.5 * Math.sin(time / 370 + seed);
      glint
        ?.setAlpha(Math.min(1, 0.75 * power * strength ** 3))
        .setDisplaySize(radius * (0.42 + 0.06 * sway), GLINT.height);
      this.drawSparks(burning, time, shown);
      this.stamp(map, source, middle, y, power * strength, reach);
    }
    for (const source of this.extra) {
      const { x, y, depth, power, radius } = source;
      this.stamp(map, source, x - scrollX * depth, y, power, radius);
    }
    this.extra.length = 0;
    map.render();
  }

  /** 0 for a fire right behind something of the ground of the mouse. */
  private shown(x: number): number {
    let least = 1;
    for (const { left, right } of this.covers) {
      const out = Math.max(left - x, x - right);
      least = Math.min(least, Phaser.Math.Clamp(out / 26, 0, 1));
    }
    return least;
  }

  /** They go up, bend with the air and go out: none of them falls. */
  private drawSparks(
    { source, seed, sparks, smoke }: Burning,
    time: number,
    shown: number,
  ): void {
    const { x, y, large, flames = [] } = source;
    for (const [i, spark] of sparks.entries()) {
      const life = time / (1500 + 900 * some(seed + i)) + some(seed + i + 20);
      const [turn, age] = [Math.floor(life), life % 1];
      const own = seed + i * 7 + turn * 3.3;
      const [dx, dy] = flames[Math.floor(some(own) * flames.length)];
      const wave = 9 * Math.sin(age * 7 + own) * age;
      const side = (some(own + 2) - 0.5) * (large ? 26 + 60 * age : 26 * age);
      const high = (large ? 46 : 14) + (large ? 105 : 60) * age ** 0.8;
      spark
        .setPosition(x + dx + side + wave, y + dy - high)
        .setScale((0.2 + 0.26 * some(own + 4)) * (1 - 0.6 * age))
        .setAlpha(
          some(own + 6) < 0.7 ? shown * Math.min(1, 6 * age) * (1 - age) : 0,
        );
    }
    if (!smoke) return;
    const age = (time / 5200 + some(seed + 31)) % 1;
    smoke
      .setPosition(x + 10 * Math.sin(age * 4 + seed), y - 30 - 70 * age)
      .setScale(0.8 + 0.9 * age, 1 + 0.7 * age)
      .setAlpha(shown * (large ? 0.3 : 0.18) * Math.sin(Math.PI * age));
  }

  /** One of the flames of the screen, by chance, and where its smoke begins. */
  someFlame() {
    const seen = this.burning.filter(({ flames }) => flames[0]?.visible);
    const one = seen[Math.floor(Math.random() * seen.length)];
    if (!one) return null;
    const { tone, depth } = one.source;
    const flame = one.flames[Math.floor(Math.random() * one.flames.length)];
    return {
      place: { x: flame.x, y: flame.y - flame.displayHeight * 0.8, depth },
      tone: tone === 'teal' || tone === 'red' ? tone : ('warm' as const),
    };
  }

  /** Fires and lights that reach a place of the screen, the strongest first. */
  reaching(x: number, y: number): Reaching[] {
    const { scrollX } = this.scene.cameras.main;
    const found: Reaching[] = [];
    for (const source of [
      ...this.burning.map((one) => one.source),
      ...this.extra,
    ]) {
      if (!source.flames && source.tone !== 'teal') continue;
      const from = { x: source.x - scrollX * source.depth, y: source.y };
      const away = Math.hypot(from.x - x, from.y - y) / (source.radius * 1.5);
      // What burns right in front of it leaves no shadow behind.
      const power = source.power * (1 - away) * Math.min(1, away * 6);
      if (power > 0.05) found.push({ ...from, power });
    }
    return found.sort((a, b) => b.power - a.power);
  }

  /** From 0 to 1, how much of the light of the candles reaches a place. */
  at(x: number, y: number): number {
    const { scrollX } = this.scene.cameras.main;
    let sum = 0;
    for (const { source } of this.burning) {
      const reach = source.radius * 0.75;
      const dx = source.x - scrollX * source.depth - x;
      if (Math.abs(dx) > reach) continue;
      const away = Math.hypot(dx, source.y - y) / reach;
      if (away < 1) sum += source.power * (1 - away);
    }
    return Math.min(1, sum);
  }

  private stamp(
    map: Phaser.Textures.DynamicTexture,
    { tone, wide = 1 }: Source,
    x: number,
    y: number,
    power: number,
    radius: number,
  ): void {
    const scale = (radius * 2) / MAP.scale / LIGHT_SIZE;
    // What enters by the windows has the colour of the sky.
    const light = tone === 'cold' && effectOn('sky') ? 'sky' : tone;
    map.stamp(`light-${light}`, undefined, x / MAP.scale, y / MAP.scale, {
      alpha: Math.min(1, power),
      scaleX: wide * scale,
      scaleY: scale,
      blendMode: ADD,
    });
  }
}
