import type Phaser from 'phaser';
import { assetUrl } from './assets';

/** Written by herramientas/hojas.mjs in the atlas metadata. */
export interface AnimationInfo {
  frames: number;
  frameRate: number;
  repeat: number;
  /** Pixels per second at which the feet do not slide. */
  groundSpeed?: number;
}

/** The mouse and the monster share names such as `quieto`, hence the prefix. */
export const animationKey = (character: string, animation: string): string =>
  `${character}/${animation}`;

export function loadCharacter(scene: Phaser.Scene, character: string): void {
  scene.load.atlas(
    character,
    assetUrl(`arte/${character}.png`),
    assetUrl(`arte/${character}.json`),
  );
}

/** Creates the animations of a loaded character. Safe to call again. */
export function createAnimations(
  scene: Phaser.Scene,
  character: string,
): Record<string, AnimationInfo> {
  const { meta } = scene.textures.get(character).customData as {
    meta: { animations: Record<string, AnimationInfo> };
  };
  for (const [name, info] of Object.entries(meta.animations)) {
    const key = animationKey(character, name);
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNames(character, {
        prefix: `${name}_`,
        end: info.frames - 1,
        zeroPad: 2,
      }),
      frameRate: info.frameRate,
      repeat: info.repeat,
    });
  }
  return meta.animations;
}
