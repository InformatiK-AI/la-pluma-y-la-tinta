// Soft shadows: what stands on the ground stops the light of the fires near it,
// and its shape falls on the shelves behind, larger and with no hard edge. It is
// drawn in a small picture, which softens it again when it grows.
import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { effectOn } from './effects';
import { LIGHT_SIZE, MAP } from './haze';
import type { Lights } from './Lights';

export const SHADOW_MAP = 'shadow-map';
/** Fires that leave a shadow of each thing. More would only be a stain. */
const FIRES = 2;
/** How far from the middle each copy goes: a flame is not a point. */
const COPIES = [
  [0, 0],
  [-0.55, 0.35],
  [0.55, -0.35],
  [1, 0.7],
  [-1, -0.7],
] as const;
/** The shelves are this much behind, and no shadow leaves its owner. */
const BEHIND_SHARE = 0.55;
const THIN = { most: 165, soft: 12, dark: 0.44, fires: FIRES } as const;
/** A block is wide and never moves: a dark shadow of it looks like spilt ink. */
const BLOCK = { most: 80, soft: 16, dark: 0.18, fires: 1 } as const;

/** Around the mouse, in pixels. */
const CLEAR = 150;

type Body = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
interface Caster {
  body: Body;
  /** Shadow on the ground, for what moves. */
  contact?: { image: Phaser.GameObjects.Image; wide: number };
  wide: number;
  block?: boolean;
}

export class Shadows {
  private readonly map: Phaser.Textures.DynamicTexture | null;
  private readonly image: Phaser.GameObjects.Image | null = null;
  private readonly casters: Caster[] = [];
  /** Made before what stands on them. */
  private readonly free: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    const { textures } = scene;
    this.map = null;
    if (scene.renderer.type !== Phaser.WEBGL) return;
    this.map = textures.exists(SHADOW_MAP)
      ? (textures.get(SHADOW_MAP) as Phaser.Textures.DynamicTexture)
      : textures.addDynamicTexture(SHADOW_MAP, MAP.width, MAP.height);
    this.image = scene.add
      .image(SCREEN.width / 2, SCREEN.height / 2, SHADOW_MAP)
      .setScale(MAP.scale * 1.02)
      .setAlpha(0.92)
      .setScrollFactor(0);
  }

  /** The shadows on the ground go under its edge, which has to be clear. */
  addContacts(): void {
    for (let i = 0; i < 2; i++) {
      this.free.push(this.scene.add.image(0, 0, 'contact').setVisible(false));
    }
  }

  /**
   * `wide` is for what moves: how much ground it covers. The mouse goes last.
   */
  add(body: Body, wide = 0): void {
    const image = wide > 0 ? this.free.pop() : undefined;
    this.casters.push({ body, wide, contact: image && { image, wide } });
  }

  /** A block to stand on: its shadow is paler. */
  addBlock(body: Body): void {
    this.casters.push({ body, wide: 0, block: true });
  }

  draw(lights: Lights, floorAt: (x: number) => number): void {
    const { map, image } = this;
    const on = effectOn('shadows');
    image?.setVisible(on);
    for (const { body, contact } of this.casters) {
      if (!contact) continue;
      // Smaller and paler as its owner goes up.
      const floor = floorAt(body.x);
      const near = Phaser.Math.Clamp(1 - (floor - body.y) / 190, 0, 1);
      contact.image
        .setVisible(on && near > 0)
        .setPosition(body.x, floor + 7)
        .setDisplaySize(contact.wide * (0.75 + 0.75 * near), 34)
        .setAlpha(near ** 1.5);
    }
    if (!map) return;
    const { scrollX } = this.scene.cameras.main;
    map.clear();
    // The mist reads it too, and then it has to be empty.
    if (!on) {
      map.render();
      return;
    }
    for (const { body, block } of this.casters) {
      const cast = block ? BLOCK : THIN;
      if (!body.visible) continue;
      const { left, right, centerX, centerY } = body.getBounds();
      if (right < scrollX - 160 || left > scrollX + SCREEN.width + 160)
        continue;
      const middle = { x: centerX - scrollX, y: centerY };
      const fires = lights.reaching(middle.x, middle.y).slice(0, cast.fires);
      for (const fire of fires) {
        const away = Math.hypot(middle.x - fire.x, middle.y - fire.y);
        const grow = Math.min(BEHIND_SHARE, cast.most / away);
        const put = (value: number, from: number) =>
          from + (value - from) * (1 + grow);
        const x = put(body.x - scrollX, fire.x);
        const y = put(body.y, fire.y);
        const alpha = cast.dark * Math.min(1, fire.power * 3.2);
        for (const [dx, dy] of COPIES) {
          map.stamp(
            body.texture.key,
            body.frame.name,
            (x + dx * cast.soft) / MAP.scale,
            (y + dy * cast.soft) / MAP.scale,
            {
              ...{ alpha: alpha * body.alpha, tint: 0 },
              ...{ originX: body.originX, originY: body.originY },
              scaleX:
                ((body.flipX ? -1 : 1) * body.scaleX * (1 + grow)) / MAP.scale,
              scaleY: (body.scaleY * (1 + grow)) / MAP.scale,
            },
          );
        }
      }
    }
    // The mouse is dark: what is right behind it has to stay pale.
    const { body: mouse } = this.casters[this.casters.length - 1];
    const size = (2 * CLEAR) / MAP.scale / LIGHT_SIZE;
    for (let i = 0; i < 2; i++) {
      map.stamp(
        'light-bone',
        undefined,
        (mouse.x - scrollX) / MAP.scale,
        (mouse.y - 62) / MAP.scale,
        { scale: size, blendMode: Phaser.BlendModes.ERASE },
      );
    }
    map.render();
  }
}
