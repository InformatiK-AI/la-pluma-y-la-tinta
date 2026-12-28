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
    assetUrl(`arte/${character}.webp`),
    assetUrl(`arte/${character}.json`),
  );
}

interface PagedAtlas {
  textures: { image: string }[];
}

/** For a character whose atlas has several pages, as the monster's. */
export function loadPagedCharacter(
  scene: Phaser.Scene,
  character: string,
): void {
  // Phaser would load it again: it only knows the pages by other names.
  if (scene.textures.exists(character)) return;
  const path = `arte/${character}.json`;
  const url = assetUrl(path);
  if (url === path) {
    scene.load.multiatlas(character, path, 'arte');
    return;
  }
  // In the single-file version the pages that the atlas names are inside too.
  const [, packed] = url.split(',');
  const atlas: PagedAtlas = JSON.parse(atob(packed));
  for (const page of atlas.textures)
    page.image = assetUrl(`arte/${page.image}`);
  // Phaser also takes the atlas itself, although its types only name the path.
  scene.load.multiatlas(character, atlas as unknown as string);
}

/** What the atlas says of each animation. */
export const animationsOf = (
  scene: Phaser.Scene,
  character: string,
): Record<string, AnimationInfo> =>
  (
    scene.textures.get(character).customData as {
      meta: { animations: Record<string, AnimationInfo> };
    }
  ).meta.animations;

/** Creates the animations of a loaded character. Safe to call again. */
export function createAnimations(
  scene: Phaser.Scene,
  character: string,
): Record<string, AnimationInfo> {
  const animations = animationsOf(scene, character);
  for (const [name, info] of Object.entries(animations)) {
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
  return animations;
}
