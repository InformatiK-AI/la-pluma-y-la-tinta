// Turns the flat shapes of the monster into wet ink. The shapes of a layer melt
// together where they touch, and its bulk catches light in flat bands with
// crisp edges, like the rest of the drawings. Same input, same pixels.
import sharp from 'sharp';
import { clamp } from './trazos.mjs';

const rgb = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** Three box passes: very close to a Gaussian blur and quick at any radius. */
function blur(source, size, sigma) {
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let low = Math.floor(ideal);
  if (low % 2 === 0) low--;
  const lows = Math.round(
    (12 * sigma * sigma - 3 * low * low - 12 * low - 9) / (-4 * low - 4),
  );
  let from = source;
  let to = new Float32Array(source.length);
  const spare = new Float32Array(source.length);
  for (let pass = 0; pass < 3; pass++) {
    const r = ((pass < lows ? low : low + 2) - 1) / 2;
    const k = 1 / (2 * r + 1);
    for (const [input, output, step, jump] of [
      [from, spare, 1, size],
      [spare, to, size, 1],
    ]) {
      for (let line = 0; line < size; line++) {
        const start = line * jump;
        let sum = 0;
        for (let i = 0; i <= r; i++) sum += input[start + i * step];
        for (let i = 0; i < size; i++) {
          output[start + i * step] = sum * k;
          if (i + r + 1 < size) sum += input[start + (i + r + 1) * step];
          if (i - r >= 0) sum -= input[start + (i - r) * step];
        }
      }
    }
    if (pass === 0) from = new Float32Array(source.length);
    [from, to] = [to, from];
  }
  return from;
}

/** Ink has no small holes: closes the gaps of less than `limit` pixels. */
function closeHoles(mask, size, limit) {
  const seen = new Uint8Array(mask.length);
  const stack = [];
  for (let start = 0; start < mask.length; start++) {
    if (seen[start] || mask[start] >= 0.5) continue;
    const region = [];
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop();
      region.push(i);
      const x = i % size;
      for (const [near, inside] of [
        [i - 1, x > 0],
        [i + 1, x < size - 1],
        [i - size, i >= size],
        [i + size, i + size < mask.length],
      ]) {
        if (!inside || seen[near] || mask[near] >= 0.5) continue;
        seen[near] = 1;
        stack.push(near);
      }
    }
    if (region.length >= limit) continue;
    for (const i of region) {
      for (const k of [i, i - 1, i + 1, i - size, i + size]) mask[k] = 1;
    }
  }
}

const raster = async (svg) =>
  await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();

/** Coverage from 0 to 1 of `value > limit`, about one pixel soft. */
const step = (value, limit, slope) =>
  clamp((value - limit) / Math.max(slope, 1e-4) + 0.5, 0, 1);

export class InkCanvas {
  constructor(size, look) {
    this.size = size;
    this.look = look;
    this.data = new Float32Array(size * size * 4);
    this.colors = Object.fromEntries(
      Object.entries(look.colors).map(([name, hex]) => [name, rgb(hex)]),
    );
  }

  wrap(body) {
    const { size } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`;
  }

  /** Paints an SVG drawing. With `inside`, only over what is already painted. */
  async paint(body, inside = false) {
    const { data } = this;
    const top = await raster(this.wrap(body));
    for (let i = 0; i < data.length; i += 4) {
      let a = top[i + 3] / 255;
      if (a === 0) continue;
      const under = data[i + 3];
      if (inside) a *= under;
      for (let c = 0; c < 3; c++) {
        data[i + c] = top[i + c] * a + data[i + c] * (1 - a);
      }
      data[i + 3] = a + under * (1 - a);
    }
  }

  /**
   * Melts and lights the white shapes in `body`. `joint` is a circle [x, y, r]
   * where the layer grows out of the one below: it fades in from there.
   */
  async ink(body, { joint, dim = 1, shadow = 0 } = {}) {
    const { size, data, look, colors } = this;
    const pixels = await raster(this.wrap(body));
    const count = size * size;
    const flat = new Float32Array(count);
    for (let i = 0; i < count; i++) flat[i] = pixels[i * 4 + 3] / 255;
    const soft = blur(flat, size, look.melt);
    const mask = new Float32Array(count);
    const soften = 0.36 / look.melt;
    for (let i = 0; i < count; i++) mask[i] = step(soft[i], 0.5, soften);

    closeHoles(mask, size, look.holes);
    const [thin, mid, wide] = look.bulk.map(([sigma]) =>
      blur(mask, size, sigma),
    );
    const [kThin, kMid, kWide] = look.bulk.map(
      ([sigma, weight]) => weight * sigma,
    );
    const height = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      height[i] = thin[i] * kThin + mid[i] * kMid + wide[i] * kWide;
    }
    const inner = blur(mask, size, look.edge);
    const rimmed = blur(mask, size, 1.4);
    const shade = shadow > 0 ? blur(mask, size, 9) : undefined;
    const [front, back, gloss] = [look.front, look.back, look.gloss].map(
      (v) => {
        const length = Math.hypot(...v);
        return v.map((n) => n / length);
      },
    );
    const lit = new Float32Array(count);
    const rim = new Float32Array(count);
    const wet = new Float32Array(count);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        if (mask[i] === 0) continue;
        const nx = (height[i - 1] - height[i + 1]) / 2;
        const ny = (height[i - size] - height[i + size]) / 2;
        const n = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        const dot = (v) => (nx * v[0] + ny * v[1] + v[2]) * n;
        lit[i] = dot(front);
        rim[i] = dot(back);
        wet[i] = dot(gloss);
      }
    }
    const slope = (field, i) =>
      Math.hypot(
        field[i + 1] - field[i - 1],
        field[i + size] - field[i - size],
      ) / 2;
    const { bands } = look;
    for (let i = size; i < count - size; i++) {
      const p = i * 4;
      const under = data[p + 3];
      const x = i % size;
      let free = 1;
      if (joint) {
        const d = Math.hypot(x - joint[0], (i - x) / size - joint[1]);
        free = clamp((d - joint[2]) / joint[2], 0, 1);
      }
      if (shade && under > 0 && mask[i] < 1) {
        const dark = 1 - shadow * free * clamp(shade[i] * 2, 0, 1);
        for (let c = 0; c < 3; c++) {
          data[p + c] = data[p + c] * dark + colors.ink[c] * under * (1 - dark);
        }
      }
      // At the joint the layer below shows through, so that both are one body.
      const a = mask[i] * (1 - (1 - free) * under);
      if (a === 0) continue;
      const color = [...colors.ink];
      const lay = (name, amount) => {
        for (let c = 0; c < 3; c++) {
          color[c] += (colors[name][c] - color[c]) * amount;
        }
      };
      const deep = step(inner[i], look.inset, 0.12) * dim;
      if (deep > 0) {
        const [sl, sr, sw] = [slope(lit, i), slope(rim, i), slope(wet, i)];
        lay('low', step(lit[i], bands.low, sl) * deep);
        lay('mid', step(lit[i], bands.mid, sl) * deep);
        lay('sheen', step(rim[i], bands.sheen, sr) * deep);
        lay('bright', step(rim[i], bands.bright, sr) * deep);
        lay('high', step(wet[i], bands.high, sw) * deep);
        lay('glint', step(wet[i], bands.glint, sw) * deep);
      }
      // Cold light from behind: a hard line just inside the outline.
      for (const { name, from, limit, power } of look.rims) {
        const j = i - from[1] * size - from[0];
        if (j < 0 || j >= count) continue;
        const inside = step(rimmed[i], 0.86, 0.2);
        const far = 1 - step(rimmed[j], limit, 0.3);
        lay(name, far * inside * power * free);
      }
      // A thin lit edge where this layer passes over another one.
      if (under > 0.5) {
        const edge = 1 - step(inner[i], look.line, 0.1);
        lay('line', edge * free * (shadow > 0 ? 1 : 0));
      }
      for (let c = 0; c < 3; c++) {
        data[p + c] = color[c] * a + data[p + c] * (1 - a);
      }
      data[p + 3] = a + under * (1 - a);
    }
  }

  /** Straight (not premultiplied) RGBA bytes. */
  bytes() {
    const out = Buffer.alloc(this.data.length);
    for (let i = 0; i < out.length; i += 4) {
      const a = this.data[i + 3];
      if (a < 0.02) continue;
      for (let c = 0; c < 3; c++) {
        out[i + c] = clamp(Math.round(this.data[i + c] / a), 0, 255);
      }
      out[i + 3] = Math.round(a * 255);
    }
    return out;
  }
}
