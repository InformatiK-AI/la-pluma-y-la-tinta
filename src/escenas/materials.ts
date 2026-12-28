// Relief and shine of the drawings. A map with the slope of each point comes
// from the drawing itself when the game starts, and the shader compares it with
// where the light of the map of `Lights` comes from. A single cost, however many
// candles there are.
import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';
import { GROUND } from '../reglas/level';
import { effectOn } from './effects';
import { MAP } from './haze';

/** How much each piece shines: stone is dull, and metal and wet ink are not. */
const SHINE: Record<string, number> = {
  'biblioteca-suelo': 0.12,
  ...{ column: 0.1, 'arcade-a': 0.1, 'arcade-b': 0.1, reader: 0.12 },
  ...{ pedestal: 0.15, post: 0.14, 'lip-a': 0.12, 'lip-b': 0.12 },
  ...{ truss: 0.2, ladder: 0.2, 'fallen-a': 0.34, 'fallen-b': 0.34 },
  ...{ 'near-a': 0.27, 'near-b': 0.27, 'near-c': 0.27, 'near-d': 0.27 },
  ...{ 'near-e': 0.27, 'near-f': 0.27, 'near-g': 0.27, desk: 0.45 },
  ...{ 'tomes-low': 0.42, 'tomes-high': 0.42, portrait: 0.5, globe: 0.6 },
  ...{ stair: 0.75, gate: 0.95, chandelier: 0.9, candelabra: 0.9 },
  ...{ lantern: 0.9, brazier: 0.95, inkwell: 1 },
  ...{ 'blot-thin': 1, 'blot-big': 1, 'web-a': 1, 'web-b': 1 },
};
/** The map of slopes is smaller than the drawing: it has to be soft. */
const SHRINK = 2;
const STEEP = 1300;
/** Drawings with a foot on the floor. */
const STANDING = /^(near|tomes|fallen|column|pedestal|desk|stair|reader|post)/;

/** What each way to draw does with the light. */
const HEADER = `
uniform sampler2D uSlopes;
uniform sampler2D uLightMap;
uniform vec2 uScreen;
uniform float uLit;
/* Relief, water and shade of the corners, each from 0 to 1. */
uniform vec3 uOn;
/* Place of the camera, for what repeats along the ground; or less than 0. */
uniform float uMoved;
float wetAt (vec2 uv)
{
    vec2 p = uMoved < 0.0 ? uv * vec2(34.0, 21.0)
        : vec2(gl_FragCoord.x + uMoved, uv.y * 40.0) * vec2(0.0105, 0.05);
    float patch_ = sin(p.x * 1.7 + 1.9 * sin(p.y * 1.3)) + sin(p.x * 0.73 + p.y * 0.9 + 2.0);
    // It runs down in threads from where it gathers.
    float run = sin(p.x * 13.0 + 1.5 * sin(p.y * 2.1)) + 0.7 * sin(p.x * 29.0);
    return smoothstep(-0.1, 0.55, patch_ + 0.3 * run);
}
vec4 applyMaterial (vec4 color, vec2 uv)
{
    vec4 slope = texture2D(uSlopes, uv);
    vec2 seen = (gl_FragCoord.xy / uScreen - 0.5) / 1.02 + 0.5;
    vec2 far = vec2(4.0) / vec2(${MAP.width}.0, ${MAP.height}.0);
    vec3 right = texture2D(uLightMap, seen + vec2(far.x, 0.0)).rgb;
    vec3 left = texture2D(uLightMap, seen - vec2(far.x, 0.0)).rgb;
    vec3 up = texture2D(uLightMap, seen + vec2(0.0, far.y)).rgb;
    vec3 down = texture2D(uLightMap, seen - vec2(0.0, far.y)).rgb;
    vec3 light = 0.25 * (right + left + up + down);
    const vec3 grey = vec3(0.3, 0.59, 0.11);
    float power = dot(light, grey);
    vec2 to = vec2(dot(right - left, grey), dot(up - down, grey));
    to *= 5.0 / (power + 0.06);
    to /= max(1.0, length(to));
    // The slope turns, shrinks and flips with the drawing.
    vec2 slant = (slope.xy * 255.0 - 128.0) / 127.0;
    vec2 across = dFdx(uv);
    vec2 along = dFdy(uv);
    vec2 bump = -vec2(dot(slant, across / max(length(across), 1e-6)),
        dot(slant, along / max(length(along), 1e-6)));
    float side = dot(bump, to);
    vec3 normal = normalize(vec3(bump * 1.1, 1.0));
    vec3 half_ = normalize(normalize(vec3(to, 0.75)) + vec3(0.0, 0.0, 1.0));
    float shine = slope.b;
    // Neither metal nor living ink soaks.
    float wet = shine > 0.0 && shine < 0.8 ? wetAt(uv) * uOn.y : 0.0;
    float sharp = mix(mix(6.0, 40.0, shine), 46.0, wet);
    float gleam = pow(max(dot(normal, half_), 0.0), sharp);
    // What is flat does not shine: only edges and round things do.
    gleam *= smoothstep(0.1, 0.5, length(bump)) * length(to);
    // Dry things lose their shine, and water gives it to any of them.
    gleam *= mix(shine * mix(1.0, 0.3, uOn.y), 1.5, wet);
    vec3 glow = mix(vec3(1.0), light * 1.25, uLit);
    color.rgb *= mix(1.0, clamp(1.0 + 1.25 * side, 0.38, 2.3), uOn.x);
    // Where little light can enter: cracks, joints and what is under a board.
    color.rgb *= mix(1.0, slope.a * sqrt(slope.a), uOn.z);
    // Wet stone and wood are darker, under a film that gives back the light.
    color.rgb *= 1.0 - 0.42 * wet;
    float film = wet * smoothstep(0.35, 0.9, power)
        * (0.25 + 0.75 * smoothstep(0.0, 0.5, side + 0.12));
    if (uMoved >= 0.0 && wet > 0.0)
    {
        // The ground is a dark mirror for the fire that stands on it.
        float deep = ${GROUND}.0 - (1.0 - seen.y) * ${SCREEN.height}.0;
        float wave = sin(gl_FragCoord.y * 0.9 + 3.0 * sin((gl_FragCoord.x + uMoved) * 0.03));
        vec2 back = vec2(seen.x + 0.004 * wave, 1.0 - (${GROUND}.0 - 26.0 + 0.45 * deep) / ${SCREEN.height}.0);
        vec3 fire = texture2D(uLightMap, back).rgb;
        float lines = 0.45 + 0.55 * smoothstep(-0.2, 0.9, wave);
        // The darkness that comes later would take most of it.
        color.rgb += fire * smoothstep(0.35, 1.0, dot(fire, grey)) * wet * lines
            * smoothstep(-120.0, 0.0, deep) * 0.5 / max(power, 0.3);
    }
    color.rgb += glow * (0.12 * color.a + 1.1 * color.rgb) * film;
    color.rgb += glow * color.a * (gleam * smoothstep(0.05, 0.5, power) * 1.5 * max(uOn.x, wet));
    return min(color, vec4(color.a));
}`;

/** Paper and cloth: the light behind them goes through. */
const SHEET_HEADER = `
uniform sampler2D uLightMap;
uniform vec2 uScreen;
uniform float uThrough;
vec4 applySheet (vec4 color)
{
    vec2 seen = (gl_FragCoord.xy / uScreen - 0.5) / 1.02 + 0.5;
    vec3 light = texture2D(uLightMap, seen).rgb;
    float power = dot(light, vec3(0.3, 0.59, 0.11));
    vec3 paper = color.rgb / max(color.a, 0.001);
    // Old paper and cloth are grey: red and gold are only for the mouse.
    vec3 pale = mix(light, vec3(power), 0.8);
    vec3 plain = paper * pale * 0.4;
    float thin = dot(paper, vec3(0.3, 0.59, 0.11));
    float warm = smoothstep(-0.1, 0.25, (light.r - light.b) / (power + 0.01));
    // Beside the red fire it stays grey too.
    warm *= smoothstep(0.35, 0.7, light.g / (light.r + 0.01));
    vec3 through = mix(vec3(0.8, 0.87, 0.84), vec3(0.93, 0.85, 0.71), warm)
        * smoothstep(0.05, 0.7, thin) * smoothstep(0.14, 0.75, power);
    vec3 lit = plain * 0.8 + 0.56 * through;
    // Never as bright as the mouse.
    lit *= 0.52 / max(0.52, max(lit.r, max(lit.g, lit.b)));
    return vec4(mix(plain, lit, uThrough) * color.a, color.a);
}`;

type Lit = Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite;
type Nodes = typeof Phaser.Renderer.WebGL.RenderNodes;
type Wrapper = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
type Manager = Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager;
type Options =
  Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerQuadRenderOptions;

/** Slopes of each texture, and the map of light. They are of the game. */
const slopesOf = new Map<Wrapper, Wrapper>();
let lightMap: Wrapper | undefined;
let moved = 0;
const SHEET = 'MaterialSheet';

/** The usual way to draw, for what lets the light through. */
function withSheet() {
  const { BatchHandlerQuad } = Phaser.Renderer.WebGL.RenderNodes;
  return class extends BatchHandlerQuad {
    constructor(manager: Manager) {
      super(manager, { name: SHEET } as ConstructorParameters<
        Nodes['BatchHandlerQuad']
      >[1]);
      this.programManager.addAddition({
        name: SHEET,
        additions: {
          fragmentHeader: SHEET_HEADER,
          fragmentProcess: 'fragColor = applySheet(fragColor);',
        },
      } as unknown as Parameters<typeof this.programManager.addAddition>[0]);
      this.programManager.setUniform('uLightMap', 1);
    }

    override setupUniforms(
      context: Phaser.Renderer.WebGL.DrawingContext,
    ): void {
      super.setupUniforms(context);
      const set = (key: string, value: unknown) =>
        this.programManager.setUniform(key, value as number);
      set('uScreen', [context.width, context.height]);
      set('uThrough', +effectOn('translucency'));
    }

    override updateRenderOptions(options: Options): void {
      super.updateRenderOptions({ ...options, multiTexturing: false });
    }

    override finalizeTextureCount(): void {
      super.finalizeTextureCount(1);
    }

    override batchTextures(texture: Wrapper): number {
      if (this.currentBatchEntry.texture[0] !== texture) {
        this.pushCurrentBatchEntry();
        const entry = this.currentBatchEntry;
        entry.texture = [texture, lightMap] as Wrapper[];
        entry.unit = 2;
      }
      return 0;
    }
  };
}

/** The usual way to draw, plus two textures: slopes and light. */
function withMaterial(
  name: string,
  Base: Nodes['BatchHandlerQuad'] | Nodes['BatchHandlerTileSprite'],
  lit: number,
) {
  return class extends (Base as Nodes['BatchHandlerQuad']) {
    constructor(manager: Manager) {
      super(manager, { name } as ConstructorParameters<
        Nodes['BatchHandlerQuad']
      >[1]);
      this.programManager.addAddition({
        name: 'Material',
        additions: {
          extensions: '#extension GL_OES_standard_derivatives : enable',
          fragmentHeader: HEADER,
          fragmentProcess: 'fragColor = applyMaterial(fragColor, texCoord);',
        },
      } as unknown as Parameters<typeof this.programManager.addAddition>[0]);
      this.programManager.setUniform('uSlopes', 1);
      this.programManager.setUniform('uLightMap', 2);
      this.programManager.setUniform('uLit', lit);
    }

    override setupUniforms(
      context: Phaser.Renderer.WebGL.DrawingContext,
    ): void {
      super.setupUniforms(context);
      const set = (key: string, value: unknown) =>
        this.programManager.setUniform(key, value as number);
      set('uScreen', [context.width, context.height]);
      set('uOn', [
        +effectOn('materials'),
        +effectOn('roughness'),
        +effectOn('occlusion'),
      ]);
      set('uMoved', name === 'MaterialTile' ? moved : -1);
    }

    override updateRenderOptions(options: Options): void {
      super.updateRenderOptions({ ...options, multiTexturing: false });
    }

    override finalizeTextureCount(): void {
      super.finalizeTextureCount(1);
    }

    override batchTextures(texture: Wrapper): number {
      const slopes = slopesOf.get(texture);
      if (this.currentBatchEntry.texture[0] !== texture) {
        this.pushCurrentBatchEntry();
        const entry = this.currentBatchEntry;
        entry.texture = [texture, slopes, lightMap] as Wrapper[];
        entry.unit = 3;
      }
      return 0;
    }
  };
}

/** `thing` is over the darkness. Without WebGL it stays as it is. */
export function letLightThrough(thing: Phaser.GameObjects.Image): void {
  const { renderer } = thing.scene;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const { renderNodes } = renderer;
  if (!renderNodes.hasNode(SHEET)) {
    renderNodes.addNodeConstructor(SHEET, withSheet());
  }
  thing.setRenderNodeRole('BatchHandler', SHEET);
}

const wrapperOf = (scene: Phaser.Scene, key: string): Wrapper =>
  scene.textures.get(key).source[0].glTexture as Wrapper;

/**
 * Reads the drawing as if what is lighter were also higher. Red and green have
 * the slope, blue the shine and alpha how much open air each point has.
 */
function createSlopes({ textures, renderer }: Phaser.Scene, key: string): void {
  const own = textures.get(key).source[0].glTexture as Wrapper;
  if (slopesOf.has(own)) return;
  const texture = textures.get(key);
  const image = texture.getSourceImage() as CanvasImageSource & {
    width: number;
    height: number;
  };
  const width = Math.ceil(image.width / SHRINK);
  const height = Math.ceil(image.height / SHRINK);
  const heights = (share: number, own: number) => {
    // Smaller and back again is a cheap blur.
    const draw = (from: CanvasImageSource, w: number, h: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context?.drawImage(from, 0, 0, w, h);
      return { canvas, context };
    };
    const small = draw(
      image,
      Math.ceil(width / share),
      Math.ceil(height / share),
    );
    const data = draw(small.canvas, width, height).context?.getImageData(
      ...([0, 0, width, height] as const),
    ).data;
    const high = new Float32Array(width * height);
    if (!data) return high;
    for (let i = 0, p = 0; i < high.length; i++, p += 4) {
      const grey = 0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2];
      high[i] = (grey * data[p + 3]) / 65025 + (own * data[p + 3]) / 255;
    }
    return high;
  };
  const [fine, wide, broad] = [heights(1, 0), heights(5, 0.27), heights(14, 0)];
  const map = new Uint8Array(width * height * 4);
  const high = (i: number) => 0.3 * fine[i] + 1.3 * wide[i];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const p = i * 4;
      const slope = (a: number, b: number) =>
        Math.max(0, Math.min(255, 128 + STEEP * (high(a) - high(b))));
      map[p] = slope(i + 1, i - 1);
      map[p + 1] = slope(i - width, i + width);
      const over = Math.max(0, i - 7 * width);
      // Lower than what is around it, or under something that sticks out.
      const crack = Math.max(0, broad[i] - fine[i]) * 6.5;
      const under = Math.max(0, wide[over] - wide[i]) * 4;
      map[p + 3] = 255 * Math.max(0.1, 1 - crack - under);
    }
  }
  for (const frame of Object.values(texture.frames)) {
    const { cutX, cutY, cutWidth, cutHeight, name } =
      frame as Phaser.Textures.Frame;
    const base = name === '__BASE' ? key : name;
    const shine = 255 * (SHINE[base] ?? 0);
    if (shine === 0) continue;
    const right = Math.min(width, Math.ceil((cutX + cutWidth) / SHRINK));
    const bottom = Math.min(height, Math.ceil((cutY + cutHeight) / SHRINK));
    const top = Math.floor(cutY / SHRINK);
    const foot = STANDING.test(base) ? 0.85 : 0;
    for (let y = top; y < bottom; y++) {
      // What stands on the floor gets little light at its foot.
      const low = Math.max(0, (y - top) / (bottom - top) - 0.55) / 0.45;
      for (let x = Math.floor(cutX / SHRINK); x < right; x++) {
        const p = (y * width + x) * 4;
        map[p + 2] = shine;
        map[p + 3] *= 1 - foot * low ** 1.5;
      }
    }
  }
  const { gl } = renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const edge = gl.CLAMP_TO_EDGE;
  const slopes = (
    renderer as Phaser.Renderer.WebGL.WebGLRenderer
  ).createTexture2D(
    ...([0, gl.LINEAR, gl.LINEAR, edge, edge, gl.RGBA] as const),
    map as unknown as object,
    ...([width, height, false, false, true] as const),
  );
  slopesOf.set(own, slopes);
}

/** The things of a scene that answer to the light. */
export class Materials {
  private readonly things: { thing: Lit; node: string }[] = [];
  private readonly possible: boolean;
  private shown = false;

  constructor(scene: Phaser.Scene, textures: readonly string[], light: string) {
    const { renderer } = scene;
    this.possible =
      renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer &&
      Boolean(renderer.standardDerivativesExtension);
    if (renderer.type === Phaser.WEBGL) lightMap = wrapperOf(scene, light);
    if (!this.possible) return;
    const { renderNodes } = renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const { BatchHandlerQuad, BatchHandlerTileSprite } =
      Phaser.Renderer.WebGL.RenderNodes;
    for (const [name, Base, lit] of [
      ['Material', BatchHandlerQuad, 0],
      ['MaterialTile', BatchHandlerTileSprite, 0],
      ['MaterialOver', BatchHandlerQuad, 1],
    ] as const) {
      if (renderNodes.hasNode(name)) continue;
      renderNodes.addNodeConstructor(name, withMaterial(name, Base, lit));
    }
    for (const key of textures) createSlopes(scene, key);
  }

  /** `over` is for what is drawn over the darkness, already with its light. */
  add(thing: Lit, over = false): void {
    if (!this.possible) return;
    const tile = thing instanceof Phaser.GameObjects.TileSprite;
    if (!tile && !(thing.frame.name in SHINE)) return;
    const node = tile ? 'MaterialTile' : over ? 'MaterialOver' : 'Material';
    this.things.push({ thing, node });
  }

  draw(scrollX: number): void {
    moved = scrollX;
    const on =
      effectOn('materials') || effectOn('roughness') || effectOn('occlusion');
    if (on === this.shown) return;
    this.shown = on;
    for (const { thing, node } of this.things) {
      thing.setRenderNodeRole('BatchHandler', on ? node : null);
    }
  }
}
