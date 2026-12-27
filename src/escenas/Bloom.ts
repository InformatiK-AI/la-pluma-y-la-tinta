// The glow of what burns or watches. Only what shines by itself is drawn in a
// small picture, which is blurred and added over the world: neither the paper
// nor the texts can glow.
import Phaser from 'phaser';
import { effectOn } from './effects';
import { MAP } from './haze';

const GLOW_MAP = 'glow-map';
const STRENGTH = 0.5;
const { ADD, SCREEN } = Phaser.BlendModes;

type Image = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** An eye of a character in one of its frames, from the point of its feet. */
interface Eye {
  x: number;
  y: number;
  size: number;
}

export class Bloom {
  private readonly map: Phaser.Textures.DynamicTexture | null = null;
  private image: Phaser.GameObjects.Image | null = null;
  private readonly shining: { image: Image; power: number }[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    if (scene.renderer.type !== Phaser.WEBGL) return;
    const { textures } = scene;
    this.map = textures.exists(GLOW_MAP)
      ? (textures.get(GLOW_MAP) as Phaser.Textures.DynamicTexture)
      : textures.addDynamicTexture(GLOW_MAP, MAP.width, MAP.height);
  }

  /** Puts the glow here: over what is behind, and under what comes later. */
  addTo(): void {
    if (!this.map) return;
    const { scene } = this;
    const image = scene.add
      .image(scene.scale.width / 2, scene.scale.height / 2, GLOW_MAP)
      .setScale(MAP.scale)
      .setScrollFactor(0)
      // Adding would take a flame, and what is around it, to plain white.
      .setBlendMode(SCREEN)
      .setVisible(false)
      .enableFilters();
    const filters = image.filters?.internal;
    if (!filters) return;
    // Each turn spreads the light of the one before, so that the wide halo
    // keeps enough steps of grey.
    filters.addThreshold(0.25, 1);
    for (const [reach, amount] of [
      [1, 1.5],
      [2.5, 1.5],
      [7, 2.4],
    ]) {
      const wider = filters.addParallelFilters();
      wider.top.addBlur(1, reach, reach, 1, 0xffffff, 3);
      wider.blend.blendMode = ADD;
      wider.blend.amount = amount;
    }
    image.setAlpha(STRENGTH);
    this.image = image;
  }

  /** Something that glows whenever it is seen. */
  add(image: Image, power = 1): void {
    this.shining.push({ image, power });
  }

  draw({
    sprite,
    eyes = [],
  }: {
    sprite: Image;
    eyes: Eye[] | undefined;
  }): void {
    const { map, image } = this;
    if (!map || !image) return;
    const on = effectOn('bloom');
    image.setVisible(on);
    if (!on) return;
    map.clear();
    const { scrollX } = this.scene.cameras.main;
    const { scale, width } = MAP;
    for (const { image: one, power } of this.shining) {
      if (!one.visible || one.alpha < 0.02) continue;
      const x = (one.x - scrollX * one.scrollFactorX) / scale;
      if (x < -20 || x > width + 20) continue;
      map.stamp(one.texture.key, one.frame.name, x, one.y / scale, {
        ...{ alpha: Math.min(1, one.alpha * power), rotation: one.rotation },
        ...{ originX: one.originX, originY: one.originY },
        scaleX: ((one.flipX ? -1 : 1) * one.scaleX) / scale,
        scaleY: one.scaleY / scale,
        blendMode: ADD,
      });
    }
    for (const eye of eyes) {
      const x = (sprite.x - scrollX + eye.x) / scale;
      if (x < 0 || x > width) continue;
      map.stamp('mote', undefined, x, (sprite.y + eye.y) / scale, {
        ...{ scale: eye.size / scale / 4, tint: 0x9cff70, blendMode: ADD },
      });
    }
    map.render();
  }
}

/** Finds the green eyes in every frame of a character, once. */
export function findEyes(scene: Phaser.Scene, key: string): Map<string, Eye[]> {
  const eyes = new Map<string, Eye[]>();
  if (scene.renderer.type !== Phaser.WEBGL) return eyes;
  const SHRINK = 4;
  const GROUP = 8;
  const MAX_EYE = 13;
  const texture = scene.textures.get(key);
  const pages = texture.source.map(({ image, width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width / SHRINK);
    canvas.height = Math.ceil(height / SHRINK);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(
      image as CanvasImageSource,
      ...([0, 0, width / SHRINK, height / SHRINK] as const),
    );
    const { width: wide } = canvas;
    const data = context?.getImageData(0, 0, wide, canvas.height).data;
    return { data, wide };
  });
  for (const name of texture.getFrameNames()) {
    const frame = texture.get(name);
    const page = pages[frame.sourceIndex];
    if (!page?.data) continue;
    const { cutX, cutY, cutWidth, cutHeight, realWidth, realHeight } = frame;
    // One light for each group of pixels, so that none jumps between frames.
    const groups = new Map<string, [number, number, number]>();
    for (let y = 0; y < cutHeight / SHRINK; y++) {
      for (let x = 0; x < cutWidth / SHRINK; x++) {
        const at =
          (Math.floor(cutY / SHRINK + y) * page.wide +
            Math.floor(cutX / SHRINK + x)) *
          4;
        const [r, g, b] = page.data.subarray(at, at + 3);
        // Its throat and belly are green too, but most of it dark.
        if (g < 84 || g - Math.max(r, b) < 22) continue;
        const group = `${Math.floor(x / GROUP)},${Math.floor(y / GROUP)}`;
        const [sumX, sumY, count] = groups.get(group) ?? [0, 0, 0];
        groups.set(group, [sumX + x, sumY + y, count + 1]);
      }
    }
    eyes.set(
      name,
      [...groups.values()].map(([sumX, sumY, count]) => ({
        x: (sumX / count) * SHRINK + frame.x - frame.pivotX * realWidth,
        y: (sumY / count) * SHRINK + frame.y - frame.pivotY * realHeight,
        size: Math.min(MAX_EYE, Math.sqrt(count) * SHRINK),
      })),
    );
  }
  return eyes;
}
