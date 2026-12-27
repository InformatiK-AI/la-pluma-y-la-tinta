// The glow of what burns or watches. Only what shines by itself is drawn in a
// small picture, which is blurred and added over the world: neither the paper
// nor the texts can glow.
import Phaser from 'phaser';
import { effectOn } from './effects';
import { MAP } from './haze';

const GLOW_MAP = 'glow-map';
const STRENGTH = 0.38;
const { ADD } = Phaser.BlendModes;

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
      .setBlendMode(ADD)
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

  draw(eyes: { sprite: Image; eye: Eye | undefined }): void {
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
    const { sprite, eye } = eyes;
    const x = (sprite.x - scrollX + (eye?.x ?? 0)) / scale;
    if (eye && x > 0 && x < width) {
      map.stamp('mote', undefined, x, (sprite.y + eye.y) / scale, {
        ...{ scale: eye.size / scale / 4, tint: 0x9cff70, blendMode: ADD },
      });
    }
    map.render();
  }
}

/** Finds the green eyes in every frame of a character, once. */
export function findEyes(scene: Phaser.Scene, key: string): Map<string, Eye> {
  const eyes = new Map<string, Eye>();
  if (scene.renderer.type !== Phaser.WEBGL) return eyes;
  const SHRINK = 4;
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
    let [sumX, sumY, count] = [0, 0, 0];
    for (let y = 0; y < cutHeight / SHRINK; y++) {
      for (let x = 0; x < cutWidth / SHRINK; x++) {
        const at =
          (Math.floor(cutY / SHRINK + y) * page.wide +
            Math.floor(cutX / SHRINK + x)) *
          4;
        const [r, g, b] = page.data.subarray(at, at + 3);
        if (g - Math.max(r, b) < 12) continue;
        sumX += x;
        sumY += y;
        count++;
      }
    }
    if (count === 0) continue;
    eyes.set(name, {
      x: (sumX / count) * SHRINK + frame.x - frame.pivotX * realWidth,
      y: (sumY / count) * SHRINK + frame.y - frame.pivotY * realHeight,
      size: Math.sqrt(count) * SHRINK,
    });
  }
  return eyes;
}
