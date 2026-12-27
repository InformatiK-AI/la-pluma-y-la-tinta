import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { createHaze, LIGHT_SIZE, MAP, some, type Tone } from './haze';

const LIGHT_MAP = 'light-map';
const { ADD, MULTIPLY } = Phaser.BlendModes;
/** From this place of the camera the air is as cold as in the final room. */
const COLD = { from: 5200, to: 7600 } as const;

export interface Source {
  x: number;
  y: number;
  /** How much it moves with the camera. */
  depth: number;
  radius: number;
  /** 1 lights completely what is next to it. */
  power: number;
  tone: Tone;
  /** Light in the air around it: 0 for none. */
  halo?: number;
  /** Points where a flame burns, from (x, y), and its size. */
  flames?: readonly (readonly [number, number])[];
  size?: number;
}

type Image = Phaser.GameObjects.Image;
interface Burning {
  source: Source;
  seed: number;
  halo?: Image;
  flames: Image[];
}

/** Several slow and quick waves together never look like a loop. */
const flicker = (seed: number, time: number): number => {
  const t = time + seed * 977;
  const gust = Math.max(0, Math.sin(t / 1730) - 0.86) * 1.6;
  return (
    1 +
    0.05 * Math.sin(t / 97) +
    0.045 * Math.sin(t / 41 + seed) +
    0.05 * Math.sin(t / 263) -
    gust
  );
};

/**
 * Darkness with holes: a small picture of all the light of the screen, which
 * multiplies what is behind the mouse, and over it what shines by itself.
 */
export class Lights {
  /** Light of this frame that is not in a fixed place. */
  readonly extra: Source[] = [];
  private readonly scene: Phaser.Scene;
  private readonly map: Phaser.Textures.DynamicTexture | null;
  private readonly burning: Burning[];

  static preload(scene: Phaser.Scene): void {
    createHaze(scene);
  }

  constructor(scene: Phaser.Scene, sources: readonly Source[]) {
    this.scene = scene;
    const { textures } = scene;
    this.map = textures.exists(LIGHT_MAP)
      ? (textures.get(LIGHT_MAP) as Phaser.Textures.DynamicTexture)
      : textures.addDynamicTexture(LIGHT_MAP, MAP.width, MAP.height);
    // A little larger than the screen, which shakes sometimes.
    scene.add
      .image(SCREEN.width / 2, SCREEN.height / 2, LIGHT_MAP)
      .setScale(MAP.scale * 1.02)
      .setScrollFactor(0)
      .setBlendMode(MULTIPLY);
    this.burning = sources.map((source, i) => {
      const { x, y, depth, radius, tone, halo = 0, flames = [] } = source;
      return {
        source,
        seed: some(i + 3) * 10,
        halo: halo
          ? scene.add
              .image(x, y, `light-${tone}`)
              .setDisplaySize(radius * 1.3, radius * 1.3)
              .setScrollFactor(depth, 1)
              .setBlendMode(ADD)
          : undefined,
        flames: flames.map(([dx, dy]) =>
          scene.add
            .image(x + dx, y + dy, 'candle-flame')
            .setOrigin(0.5, 0.9)
            .setScrollFactor(depth, 1),
        ),
      };
    });
  }

  draw(time: number): void {
    const { scrollX } = this.scene.cameras.main;
    const { map } = this;
    if (!map) return;
    const cold = Phaser.Math.Clamp(
      (scrollX - COLD.from) / (COLD.to - COLD.from),
      0,
      1,
    );
    const corner = { originX: 0, originY: 0 };
    map.stamp('dark-warm', undefined, 0, 0, corner);
    if (cold > 0) {
      map.stamp('dark-cold', undefined, 0, 0, { ...corner, alpha: cold });
    }
    for (const { source, seed, halo, flames } of this.burning) {
      const { x, y, depth, radius, power, size = 1 } = source;
      const middle = x - scrollX * depth;
      const seen = middle > -radius && middle < SCREEN.width + radius;
      halo?.setVisible(seen);
      const alive = flames.length > 0;
      const strength = alive ? flicker(seed, time) : 1;
      for (const [i, flame] of flames.entries()) {
        flame.setVisible(seen);
        if (!seen) continue;
        const lick = flicker(seed + i * 3.1, time);
        flame
          .setScale(size * (1.35 - 0.35 * lick), size * lick ** 2)
          .setRotation(0.09 * Math.sin(time / 210 + seed + i * 1.7));
      }
      if (!seen) continue;
      halo?.setAlpha((source.halo ?? 0) * strength ** 2);
      this.stamp(map, source, middle, y, power * strength, radius * strength);
    }
    for (const source of this.extra) {
      const { x, y, depth, power, radius } = source;
      this.stamp(map, source, x - scrollX * depth, y, power, radius);
    }
    this.extra.length = 0;
    map.render();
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
    { tone }: Source,
    x: number,
    y: number,
    power: number,
    radius: number,
  ): void {
    map.stamp(`light-${tone}`, undefined, x / MAP.scale, y / MAP.scale, {
      alpha: Math.min(1, power),
      scale: (radius * 2) / MAP.scale / LIGHT_SIZE,
      blendMode: ADD,
    });
  }
}
