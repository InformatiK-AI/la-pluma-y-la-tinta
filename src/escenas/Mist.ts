// Mist with depth, crossed by the light of the windows and of the cracks of the
// roof. Both layers are drawn in a small picture: mist has no edges to lose.
import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { effectOn } from './effects';
import { MAP } from './haze';
import { SHADOW_MAP } from './Shadows';

const MAX_SHAFTS = 6;
/** The two pictures: behind the shelves, and the light in the air. */
const BACK = 'mist-back';
const LIGHT = 'mist-light';

const COMMON = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform float uTime;
uniform float uScroll;
uniform float uCold;
varying vec2 outTexCoord;
float dice (vec2 p)
{
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float soft (vec2 p)
{
    vec2 cell = floor(p);
    vec2 t = fract(p);
    t = t * t * (3.0 - 2.0 * t);
    return mix(mix(dice(cell), dice(cell + vec2(1.0, 0.0)), t.x),
        mix(dice(cell + vec2(0.0, 1.0)), dice(cell + vec2(1.0, 1.0)), t.x), t.y);
}
float clouds (vec2 p)
{
    return 0.55 * soft(p) + 0.29 * soft(p * 2.1 + 7.3) + 0.16 * soft(p * 4.3 + 19.1);
}
/* Place of the screen, from the top left. */
vec2 place ()
{
    return vec2(outTexCoord.x, 1.0 - outTexCoord.y) * vec2(${SCREEN.width}.0, ${SCREEN.height}.0);
}`;

const BACK_FRAGMENT = `${COMMON}
/* Two banks, one behind the other, that part and close again. */
void main ()
{
    vec2 at = place();
    float all = 0.0;
    vec3 color = vec3(0.0);
    for (int i = 0; i < 2; i++)
    {
        float k = float(i);
        float depth = 0.36 + 0.14 * k;
        vec2 p = vec2(at.x + uScroll * depth + uTime * (7.0 - 15.0 * k), at.y * 2.3);
        p = p / (300.0 - 90.0 * k) + 11.0 * k;
        p.y += 0.7 * soft(p * 0.6 + uTime * 0.04) - uTime * 0.012;
        float low = smoothstep(90.0 + 130.0 * k, 540.0, at.y);
        float bank = smoothstep(0.36, 0.78, clouds(p) + 0.22 * low) * low;
        bank *= 0.78 - 0.1 * k;
        vec3 tone = mix(vec3(0.80, 0.76, 0.66), vec3(0.62, 0.71, 0.69), uCold) * (0.86 + 0.14 * k);
        color = mix(color, tone, bank);
        all = all + bank * (1.0 - all);
    }
    gl_FragColor = vec4(color * min(1.0, all * 1.2), all);
}`;

const LIGHT_FRAGMENT = `${COMMON}
uniform sampler2D uLightMap;
uniform sampler2D uShadowMap;
/* Where each shaft enters, half its width, how much it leans, its power. */
uniform vec4 uShafts[${MAX_SHAFTS}];
/* Colour of each one. Black for the usual one. */
uniform vec3 uTones[${MAX_SHAFTS}];
void main ()
{
    vec2 at = place();
    vec2 p = vec2(at.x + uScroll * 0.8 - uTime * 11.0, at.y * 1.9) / 230.0;
    p.y += 0.6 * soft(p * 0.7 - uTime * 0.05);
    float thick = smoothstep(0.3, 0.8, clouds(p));
    float low = smoothstep(120.0, 560.0, at.y) * (1.0 - smoothstep(588.0, 604.0, at.y));
    // Fire lights the mist around it: more where it is thick.
    vec3 light = texture2D(uLightMap, outTexCoord).rgb;
    light = max(light - 0.42, 0.0);
    vec3 color = light * light * thick * (0.2 + 0.6 * low);
    // Next to a big fire it stays short of white, so the flame still reads.
    color = color / (1.0 + 4.0 * max(color.r, max(color.g, color.b)));
    vec3 sky = mix(vec3(0.86, 0.88, 0.74), vec3(0.72, 0.88, 0.84), uCold);
    // The air behind what stops the light is dark too.
    color *= 1.0 - 0.88 * texture2D(uShadowMap, outTexCoord).a;
    vec3 beams = vec3(0.0);
    for (int i = 0; i < ${MAX_SHAFTS}; i++)
    {
        vec4 shaft = uShafts[i];
        if (shaft.w <= 0.0) continue;
        float wide = shaft.y * (1.0 + at.y / 640.0);
        float side = (at.x - shaft.x + shaft.z * at.y) / wide;
        if (abs(side) > 1.0) continue;
        // Threads of light that open and close, as the leaves of a crack.
        float threads = 0.45 + 0.75 * soft(vec2(side * 3.2 + 40.0 * shaft.y, uTime * 0.16))
            * (0.6 + 0.8 * soft(vec2(side * 9.0 + shaft.y, 9.0 - uTime * 0.11)));
        float body = pow(1.0 - side * side, 1.6);
        float end = 1.0 - smoothstep(330.0, 606.0, at.y);
        vec3 tone = dot(uTones[i], vec3(1.0)) > 0.0 ? uTones[i] : sky;
        // Where two of them cross it does not burn.
        beams += (1.0 - min(beams * 1.6, 1.0)) * tone * shaft.w * body * threads * (0.3 + 0.7 * end) * (0.34 + 0.95 * thick)
            * (1.0 - smoothstep(592.0, 606.0, at.y));
    }
    color += min(beams, vec3(0.62));
    gl_FragColor = vec4(color, 1.0);
}`;

export interface Shaft {
  /** Place of the screen where it enters, at the top. */
  x: number;
  /** Half of its width there. */
  wide: number;
  /** How much it goes to the left for each pixel that it falls. */
  lean: number;
  power: number;
  /** Its colour, from 0 to 1. */
  tone?: readonly [number, number, number];
}

type Image = Phaser.GameObjects.Image;

export class Mist {
  private readonly images: Image[] = [];
  private readonly shaders: Phaser.GameObjects.Shader[] = [];
  private shafts: readonly Shaft[] = [];
  private cold = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** Behind the shelves: the darkness covers it later. */
  addBack(): void {
    this.add(BACK, BACK_FRAGMENT, []);
  }

  /** Over the darkness, as it is light. */
  addLight(lightMap: string, flames: readonly Image[]): void {
    const light = this.add(LIGHT, LIGHT_FRAGMENT, [lightMap, SHADOW_MAP]);
    if (!light) return;
    light.setBlendMode(Phaser.BlendModes.SCREEN);
    // A flame is brighter than the air around it, never washed out by it.
    for (const flame of flames) {
      this.scene.children.moveAbove(flame, light);
    }
  }

  private add(
    key: string,
    fragmentSource: string,
    textures: string[],
  ): Image | null {
    const { scene } = this;
    if (scene.renderer.type !== Phaser.WEBGL) return null;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const shader = scene.add.shader(
      {
        ...{ name: key, fragmentSource },
        initialUniforms: { uLightMap: 0, uShadowMap: 1 },
        setupUniforms: (set: (name: string, value: unknown) => void) => {
          set('uTime', (scene.time.now / 1000) % 3600);
          set('uScroll', scene.cameras.main.scrollX);
          set('uCold', this.cold);
          if (key !== LIGHT) return;
          const all = Array.from({ length: MAX_SHAFTS }, (_, i) => {
            const {
              x = 0,
              wide = 1,
              lean = 0,
              power = 0,
            } = this.shafts[i] ?? {};
            return [x, wide, lean, power];
          });
          set('uShafts[0]', all.flat());
          const tones = all.map((_, i) => this.shafts[i]?.tone ?? [0, 0, 0]);
          set('uTones[0]', tones.flat());
        },
      },
      ...([0, 0, MAP.width, MAP.height, textures] as const),
    );
    shader.setRenderToTexture(key);
    const image = scene.add
      .image(SCREEN.width / 2, SCREEN.height / 2, key)
      .setScale(MAP.scale * 1.02)
      .setScrollFactor(0);
    this.shaders.push(shader);
    this.images.push(image);
    return image;
  }

  /** `cold` goes from 0, at the entrance, to 1. */
  draw(shafts: readonly Shaft[], cold: number): void {
    const on = effectOn('fog');
    for (const thing of [...this.shaders, ...this.images]) {
      thing.setVisible(on);
    }
    this.cold = cold;
    this.shafts = shafts
      .filter(({ x, wide }) => x > -wide && x < SCREEN.width + wide + 300)
      .slice(0, MAX_SHAFTS);
  }
}
