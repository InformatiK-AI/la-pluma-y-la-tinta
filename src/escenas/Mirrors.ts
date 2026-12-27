// What stands over the water, upside down on it. The picture of the last frame
// is kept, and each surface reads from it what is over its own line: flames,
// shelves, the mouse and the monster, all with their light.
import Phaser from 'phaser';
import { effectOn } from './effects';

const PICTURE = 'last-frame';

const FRAGMENT = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform sampler2D uPicture;
uniform vec2 uScreen;
/* Line of the water, how much further it looks as it comes near, waves and
   how much of what is under it gets hidden. */
uniform vec4 uWater;
uniform vec4 uTint;
uniform float uTime;
uniform float uMoved;
uniform float uRound;
uniform float uFade;
varying vec2 outTexCoord;
vec3 seen (vec2 place)
{
    return texture2D(uPicture, vec2(place.x, uScreen.y - place.y) / uScreen).rgb;
}
void main ()
{
    vec2 at = vec2(gl_FragCoord.x, uScreen.y - gl_FragCoord.y);
    float deep = max(at.y - uWater.x, 0.0);
    // Waves are wider and slower next to who looks.
    float near = 1.0 + deep * 0.05;
    float world = at.x + uMoved;
    float wave = sin(at.y * 1.9 / near + uTime * 2.6 + sin(world * 0.021) * 2.0)
        + 0.6 * sin(at.y * 0.83 / near - uTime * 1.7 + world * 0.043);
    float up = uWater.x - deep * (1.0 + uWater.y * deep) - 1.0;
    float push = wave * uWater.z * min(1.0, 0.25 + deep * 0.12);
    float smear = 1.0 + deep * uWater.y * 3.0;
    vec3 color = 0.5 * seen(vec2(at.x + push, up))
        + 0.25 * seen(vec2(at.x + push * 1.4, up - smear))
        + 0.25 * seen(vec2(at.x + push * 0.7, up + min(smear, deep)));
    // Light breaks into lines; what is dark only darkens the water.
    float power = dot(color, vec3(0.3, 0.59, 0.11));
    color *= uTint.rgb * mix(0.62, 1.25, smoothstep(0.08, 0.8, power));
    float shape = 1.0;
    if (uRound > 0.5)
    {
        vec2 out_ = outTexCoord * 2.0 - 1.0;
        shape = 1.0 - smoothstep(0.72, 1.0, dot(out_, out_));
    }
    else
    {
        shape = smoothstep(0.0, 2.0, deep);
    }
    if (uFade > 0.0)
    {
        // A wet stone: in patches, and only by the feet of what stands on it.
        float damp = 0.5 + 0.28 * sin(world * 0.013) + 0.22 * sin(world * 0.047 + 2.0);
        float gone = 1.0 - clamp(deep / uFade, 0.0, 1.0);
        shape *= gone * gone * (0.45 + 0.55 * damp);
    }
    float amount = uTint.a * shape * (0.82 + 0.18 * wave);
    gl_FragColor = vec4(color * amount, amount * uWater.w);
}`;

export interface Surface {
  /** Heights of the screen: where the mirror begins, and what it covers. */
  line: number;
  top: number;
  height: number;
  /** How fast it looks further up as it comes near: 0 is a plain mirror. */
  bend: number;
  wave: number;
  /** How much of what is under it gets hidden: 0 only adds light. */
  cover: number;
  /** Colour that the water gives to it, and how much of it is seen. */
  tint: readonly [number, number, number, number];
  round?: boolean;
  /** Distance at which nothing is seen any more, for damp stone. */
  fade?: number;
}

export class Mirror {
  private readonly shader: Phaser.GameObjects.Shader | null = null;
  private moved = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    {
      line,
      top,
      height,
      bend,
      wave,
      cover,
      tint,
      round = false,
      fade = 0,
    }: Surface,
  ) {
    if (scene.renderer.type !== Phaser.WEBGL) return;
    this.shader = scene.add
      .shader(
        {
          name: 'Mirror',
          fragmentSource: FRAGMENT,
          initialUniforms: { uPicture: 0 },
          setupUniforms: (set: (name: string, value: unknown) => void) => {
            const { width, height } = scene.scale;
            set('uScreen', [width, height]);
            set('uWater', [line, bend, wave, cover]);
            set('uTint', [...tint]);
            set('uRound', round ? 1 : 0);
            set('uFade', fade);
            set('uTime', (scene.time.now / 1000) % 600);
            set('uMoved', this.moved);
          },
        },
        ...([0, top, 16, height] as const),
      )
      .setOrigin(0)
      .setScrollFactor(0)
      .setVisible(false);
  }

  /** Covers the water between two places of the screen, from this frame on. */
  show(left: number, right: number, moved: number, seen = true): void {
    const { shader } = this;
    if (!shader) return;
    const on =
      seen &&
      right > 0 &&
      left < this.scene.scale.width &&
      effectOn('reflections') &&
      this.scene.textures.exists(PICTURE);
    shader.setVisible(on);
    if (!on) return;
    this.moved = moved;
    if (shader.textures.length === 0) {
      shader.setTextures([this.scene.textures.get(PICTURE)]);
    }
    shader.setX(left).setSize(right - left, shader.height);
  }
}

/** Keeps each frame for the next one. Create it after all that is reflected. */
export class LastFrame {
  private readonly capture: Phaser.GameObjects.CaptureFrame | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    if (scene.renderer.type !== Phaser.WEBGL) return;
    if (scene.textures.exists(PICTURE)) scene.textures.remove(PICTURE);
    this.capture = scene.add.captureFrame(PICTURE).setVisible(false);
  }

  draw(): void {
    const on = effectOn('reflections');
    this.capture?.setVisible(on);
    // The capture cannot read what goes straight to the page.
    this.scene.cameras.main.setForceComposite(on);
  }
}
