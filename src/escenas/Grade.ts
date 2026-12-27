// The last touch of the picture. Blur of the sides when the camera runs, and
// colour of each stretch: shadows, lights, contrast and dark corners. It is a
// filter of the camera of the world; the texts have a camera of their own, so
// their colour never changes.
import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { effectOn } from './effects';

const NODE = 'FilterGrade';
type Triple = readonly [number, number, number];
interface Look {
  /** From this place of the mouse on. The change is slow. */
  from: number;
  /** Added to what is dark, and multiplied by what is light. */
  shadow: Triple;
  light: Triple;
  contrast: number;
  /** 1 keeps the colours. Never less for the red of the mouse. */
  colour: number;
  corners: number;
}

/** Warm entrance, sick green, damp grey, cold silence and red threat. */
const LOOKS: readonly Look[] = [
  {
    ...{ from: 0, contrast: 1.1, colour: 1.05, corners: 0.34 },
    ...{ shadow: [0.0, 0.004, 0.022], light: [1.05, 1.01, 0.93] },
  },
  {
    ...{ from: 3000, contrast: 1.12, colour: 1.02, corners: 0.38 },
    ...{ shadow: [0.0, 0.016, 0.018], light: [1.0, 1.03, 0.94] },
  },
  {
    ...{ from: 5400, contrast: 1.15, colour: 0.95, corners: 0.44 },
    ...{ shadow: [0.004, 0.012, 0.024], light: [1.0, 1.02, 0.96] },
  },
  {
    ...{ from: 7750, contrast: 1.1, colour: 1.1, corners: 0.4 },
    ...{ shadow: [0.0, 0.016, 0.034], light: [0.95, 1.03, 1.06] },
  },
  {
    ...{ from: 9000, contrast: 1.16, colour: 1.14, corners: 0.46 },
    ...{ shadow: [0.022, 0.0, 0.016], light: [1.07, 1.0, 0.99] },
  },
];
const CHANGE = 700;
/** Much longer than a frame, as in a film of something that runs. */
const SHUTTER_MS = 80;
/** About as fast as the mouse runs, in pixels for each millisecond. */
const FASTEST = 0.4;
const { Clamp } = Phaser.Math;

const FRAGMENT = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec3 uShadow;
uniform vec3 uLight;
/* Contrast, colour and corners. */
uniform vec3 uLook;
/* 1 with the colour, and how far the sides are blurred. */
uniform float uGrade;
uniform float uMove;
varying vec2 outTexCoord;
void main ()
{
    vec4 pixel = texture2D(uMainSampler, outTexCoord);
    // The sides run past the eye: sharp around the mouse, and blurred there.
    float far = uMove * smoothstep(0.16, 0.5, abs(outTexCoord.x - 0.5));
    if (abs(far) > 0.0006)
    {
        vec4 sum = pixel;
        for (int i = 1; i < 10; i++)
        {
            float x = outTexCoord.x + far * (float(i) / 9.0 - 0.5);
            sum += texture2D(uMainSampler, vec2(clamp(x, 0.002, 0.998), outTexCoord.y));
        }
        pixel = sum / 10.0;
    }
    if (uGrade < 0.5)
    {
        gl_FragColor = pixel;
        return;
    }
    vec3 color = pixel.rgb;
    float grey = dot(color, vec3(0.3, 0.59, 0.11));
    color = mix(vec3(grey), color, uLook.y);
    // A curve around a dark middle: black stays black and light is not lost.
    color = mix(color, color * color * (3.0 - 2.0 * color), (uLook.x - 1.0) * 2.2);
    color = color * mix(vec3(1.0), uLight, smoothstep(0.05, 0.6, grey)) * 1.05;
    color += uShadow * (1.0 - smoothstep(0.0, 0.4, grey));
    vec2 out_ = (outTexCoord - vec2(0.5, 0.47)) * vec2(1.0, 0.9);
    color *= 1.0 - uLook.z * smoothstep(0.32, 0.72, length(out_));
    gl_FragColor = vec4(color, pixel.a);
}`;

class GradeController extends Phaser.Filters.Controller {
  look: Look = LOOKS[0];
  coloured = true;
  move = 0;

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, NODE);
  }
}

type Manager = Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager;

function createNode() {
  return class extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
    constructor(manager: Manager) {
      super(NODE, manager, undefined, FRAGMENT);
    }

    override setupUniforms({ look, coloured, move }: GradeController): void {
      const { programManager } = this;
      programManager.setUniform('uGrade', +coloured);
      programManager.setUniform('uMove', move);
      programManager.setUniform('uShadow', [...look.shadow]);
      programManager.setUniform('uLight', [...look.light]);
      programManager.setUniform('uLook', [
        ...[look.contrast, look.colour, look.corners],
      ]);
    }
  };
}

/** The look of a place, between those of two stretches. */
export function lookAt(x: number): Look {
  let look = LOOKS[0];
  for (const next of LOOKS.slice(1)) {
    const share = Phaser.Math.SmoothStep(x, next.from - CHANGE, next.from);
    if (share <= 0) break;
    const mix = (a: number, b: number) => a + (b - a) * share;
    const three = (a: Triple, b: Triple): Triple => [
      ...([mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])] as const),
    ];
    look = {
      from: next.from,
      shadow: three(look.shadow, next.shadow),
      light: three(look.light, next.light),
      contrast: mix(look.contrast, next.contrast),
      colour: mix(look.colour, next.colour),
      corners: mix(look.corners, next.corners),
    };
  }
  return look;
}

export class Grade {
  private readonly controller: GradeController | null = null;
  private before = 0;
  /** Of the camera, in pixels for each millisecond. */
  private speed = 0;

  /** `texts` are drawn by a second camera, which nothing changes nor shakes. */
  constructor(
    scene: Phaser.Scene,
    texts: readonly Phaser.GameObjects.GameObject[],
  ) {
    const { renderer, cameras } = scene;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
    const { renderNodes } = renderer;
    if (!renderNodes.hasNode(NODE)) {
      renderNodes.addNodeConstructor(NODE, createNode());
    }
    const world = cameras.main;
    this.controller = new GradeController(world);
    world.filters.internal.add(this.controller);
    const front = cameras.add(0, 0, scene.scale.width, scene.scale.height);
    front.ignore(scene.children.list.filter((one) => !texts.includes(one)));
    world.ignore([...texts]);
  }

  /** `scrollX` is the place of the camera, without its shakes. */
  draw(x: number, scrollX: number, delta: number): void {
    const { controller } = this;
    if (!controller) return;
    const moved = scrollX - this.before;
    this.before = scrollX;
    // Further than this it has been taken to another place.
    const speed = Math.abs(moved) < 90 && delta > 0 ? moved / delta : 0;
    // When the final room closes, the camera is much faster than the mouse.
    this.speed +=
      (Clamp(speed, -FASTEST, FASTEST) - this.speed) * Math.min(1, delta / 90);
    const moving = effectOn('motion') && Math.abs(this.speed) > 0.05;
    controller.move = moving ? (this.speed * SHUTTER_MS) / SCREEN.width : 0;
    controller.coloured = effectOn('grade');
    controller.setActive(controller.coloured || moving);
    controller.look = lookAt(x);
  }
}
