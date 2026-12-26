// Geometry and SVG helpers shared by the sheet builder. Angles are in degrees,
// clockwise, with y growing downwards. No randomness, no clock.

export const RAD = Math.PI / 180;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const scale = (a, k) => [a[0] * k, a[1] * k];
export const mix = (a, b, t) => a + (b - a) * t;
export const mixPoint = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const smooth = (t) => t * t * (3 - 2 * t);
export const rotate = ([x, y], degrees) => {
  const c = Math.cos(degrees * RAD);
  const s = Math.sin(degrees * RAD);
  return [x * c - y * s, x * s + y * c];
};
/** Angle of a direction, measured from "down": the inverse of rotate([0, 1]). */
export const angleOf = ([x, y]) => Math.atan2(-x, y) / RAD;
export const fmt = (n) => String(Math.round(n * 100) / 100 || 0);
export const toPath = (points, closed) =>
  `M${points.map((p) => `${fmt(p[0])} ${fmt(p[1])}`).join('L')}${closed ? 'Z' : ''}`;

/** Fixed pseudo-random value from 0 to 1 for a whole number. */
const hash = (n) => {
  const h = Math.imul((n ^ (n >>> 13)) + 0x9e3779b9, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
};
export const wobble = (seed, t) => {
  const i = Math.floor(t);
  const at = (k) => hash(seed * 7919 + k) * 2 - 1;
  return mix(at(i), at(i + 1), smooth(t - i));
};

/**
 * Reads the paths of a piece. Only absolute M, L, C and Z are allowed.
 * `data-light="A"` marks a reflection: it is brightest when the piece is turned
 * A degrees from the way it was drawn, and never fainter than `data-floor`.
 */
export function parsePiece(source, seed, rough) {
  return [...source.matchAll(/<path\b([^>]*?)\/>/g)].map((match, index) => {
    const attributes = Object.fromEntries(
      [...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
    );
    const {
      d,
      'data-light': light,
      'data-floor': floor = 0.08,
      ...style
    } = attributes;
    const filled = style.fill !== 'none';
    const lines = flatten(d).map((line) =>
      filled ? roughen(line, seed + index * 31, rough) : line,
    );
    const all = lines.flat();
    const center = scale(all.reduce(add, [0, 0]), 1 / all.length);
    return {
      style: Object.entries(style)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' '),
      filled,
      light: light === undefined ? undefined : Number(light),
      floor: Number(floor),
      center,
      lines,
    };
  });
}

/** Splits curves into short segments, so that they can bend. */
function flatten(d) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g);
  const lines = [];
  let line = [];
  let i = 0;
  let command = '';
  const point = () => [Number(tokens[i++]), Number(tokens[i++])];
  const segment = (length, at) => {
    const steps = Math.max(1, Math.ceil(length / 1.5));
    for (let k = 1; k <= steps; k++) line.push(at(k / steps));
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    if (command === 'M') {
      line = [point()];
      lines.push(line);
      command = 'L';
    } else if (command === 'L') {
      const from = line.at(-1);
      const to = point();
      segment(Math.hypot(...sub(to, from)), (t) => mixPoint(from, to, t));
    } else if (command === 'C') {
      const a = line.at(-1);
      const [b, c, e] = [point(), point(), point()];
      const length =
        Math.hypot(...sub(b, a)) +
        Math.hypot(...sub(c, b)) +
        Math.hypot(...sub(e, c));
      segment(length, (t) => {
        const [ab, bc, ce] = [
          mixPoint(a, b, t),
          mixPoint(b, c, t),
          mixPoint(c, e, t),
        ];
        return mixPoint(mixPoint(ab, bc, t), mixPoint(bc, ce, t), t);
      });
    } else if (command !== 'Z') {
      throw new Error(`Unsupported path command: ${command}`);
    }
  }
  return lines;
}

/** Ink on porous paper: the same uneven edge in every frame. */
function roughen(points, seed, amount) {
  let travelled = 0;
  return points.map((p, i) => {
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(points.length - 1, i + 1)];
    travelled += Math.hypot(...sub(p, before));
    const [dx, dy] = sub(after, before);
    const length = Math.hypot(dx, dy) || 1;
    const k =
      amount *
      (wobble(seed, travelled / 5) * 0.7 +
        wobble(seed + 1, travelled / 1.9) * 0.3);
    return [p[0] - (dy / length) * k, p[1] + (dx / length) * k];
  });
}

/**
 * Maps a piece drawn on a straight vertical spine onto a curve given as points.
 * `axis` is 1 when the piece grows downwards and -1 when it grows upwards.
 */
export function alongCurve(points, axis, length, width = 1) {
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1] + Math.hypot(...sub(points[i], points[i - 1])));
  }
  const total = at.at(-1);
  const turn = axis === 1 ? 0 : 180;
  const angles = points
    .slice(1)
    .map((p, i) => angleOf(sub(p, points[i])) - turn);
  for (let i = 1; i < angles.length; i++) {
    angles[i] -= 360 * Math.round((angles[i] - angles[i - 1]) / 360);
  }
  return ([x, y]) => {
    const s = ((y * axis) / length) * total;
    const inside = clamp(s, 0, total);
    let i = 0;
    while (i < angles.length - 1 && at[i + 1] < inside) i++;
    const f = (inside - at[i]) / (at[i + 1] - at[i] || 1);
    const near = clamp(i + (f < 0.5 ? -1 : 1), 0, angles.length - 1);
    const angle = mix(angles[i], angles[near], Math.abs(f - 0.5));
    return add(
      mixPoint(points[i], points[i + 1], f),
      rotate([x * width, axis * (s - inside)], angle),
    );
  };
}

/** A limb without a visible hinge: the joint is rounded into a curve. */
export function limbCurve(a, joint, b) {
  const from = mixPoint(joint, a, 0.6);
  const to = mixPoint(joint, b, 0.6);
  const points = [a, mixPoint(a, from, 0.5)];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    points.push(mixPoint(mixPoint(from, joint, t), mixPoint(joint, to, t), t));
  }
  return [...points, mixPoint(to, b, 0.5), b];
}

/** A limb with hard joints: only `round` of each side of a joint is curved. */
export function chainCurve(points, round) {
  const curve = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, joint, b] = points.slice(i - 1, i + 2);
    const from = mixPoint(joint, a, round);
    const to = mixPoint(joint, b, round);
    curve.push(mixPoint(curve.at(-1), from, 0.5));
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      curve.push(mixPoint(mixPoint(from, joint, t), mixPoint(joint, to, t), t));
    }
  }
  curve.push(mixPoint(curve.at(-1), points.at(-1), 0.5), points.at(-1));
  return curve;
}
