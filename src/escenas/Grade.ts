// Colour of each stretch: shadows, lights, contrast and dark corners. It is a
// filter of the camera of the world; the texts have a camera of their own, so
// their colour never changes.
import Phaser from 'phaser';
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

const FRAGMENT = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec3 uShadow;
uniform vec3 uLight;
/* Contrast, colour and corners. */
uniform vec3 uLook;
varying vec2 outTexCoord;
void main ()
{
    vec4 pixel = texture2D(uMainSampler, outTexCoord);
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

    override setupUniforms({ look }: GradeController): void {
      const { programManager } = this;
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

  draw(x: number): void {
    const { controller } = this;
    if (!controller) return;
    controller.setActive(effectOn('grade'));
    controller.look = lookAt(x);
  }
}
