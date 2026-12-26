// The cape is one sheet of cloth, not a stiff piece: a grid of points with
// weight, held by the neck. Each point seeks the place where the cloth would
// rest on the body, less and less towards the hem, and the air drags it.
import { add, clamp, mix, mixPoint, sub } from './trazos.mjs';

const ITERATIONS = 6;

export function createCloth(options) {
  const { columns, rows, top, bottom } = options;
  const rest = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const u = c / (columns - 1);
      const v = r / (rows - 1);
      rest.push(
        mixPoint(
          mixPoint(top[0], top[1], u),
          mixPoint(bottom[0], bottom[1], u),
          v,
        ),
      );
    }
  }
  const at = (r, c) => r * columns + c;
  const gap = (a, b) => Math.hypot(...sub(rest[a], rest[b]));
  const links = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const link = (from, min, max) => {
        const pair = [from, at(r, c)];
        links.push({ pair, length: gap(...pair), min, max });
      };
      if (c > 0) link(at(r, c - 1), 0.72, 1.2);
      // The long links are what keeps the cloth from crumpling into zigzags.
      if (r > 3) link(at(r - 4, c), 0.86, 1.02);
      if (r > 1) link(at(r - 2, c), 0.95, 1.02);
      if (r > 0) link(at(r - 1, c), 0.98, 1.02);
    }
  }
  return { ...options, rest, links, points: undefined, before: undefined };
}

/**
 * Moves the cloth `dt` seconds. `place` puts a resting point on the body and
 * `air` gives the wind and the ripple at this moment.
 */
export function stepCloth(cloth, place, air, dt) {
  const { columns, rows, rest, links, hold, loose, drag, weight } = cloth;
  const goals = rest.map(place);
  cloth.points ??= goals.map((p) => [...p]);
  cloth.before ??= goals.map((p) => [...p]);
  const { points, before } = cloth;
  for (let i = columns; i < points.length; i++) {
    const v = Math.floor(i / columns) / (rows - 1);
    const u = (i % columns) / (columns - 1);
    const p = points[i];
    const speed = [(p[0] - before[i][0]) / dt, (p[1] - before[i][1]) / dt];
    const k = mix(hold, loose, v ** 0.6) * air.grip;
    const brake = 1.1 * Math.sqrt(k);
    const catches = drag * (0.35 + 0.65 * v);
    const wind = sub(air.wind, speed);
    const ripple =
      air.ripple * v * Math.sin(air.phase - v * 4.6 - (1 - u) * 1.4);
    before[i] = [...p];
    const push = [
      k * (goals[i][0] - p[0]) - brake * speed[0] + catches * wind[0],
      k * (goals[i][1] - p[1]) -
        brake * speed[1] +
        catches * wind[1] +
        weight * v,
    ];
    // The ripple travels down the cloth, across the wind.
    const strength = Math.hypot(...air.wind) || 1;
    push[0] += (-air.wind[1] / strength) * ripple;
    push[1] += (air.wind[0] / strength) * ripple;
    p[0] += (speed[0] + push[0] * dt) * dt;
    p[1] += (speed[1] + push[1] * dt) * dt;
  }
  for (let i = 0; i < columns; i++) points[i] = goals[i];
  for (let n = 0; n < ITERATIONS; n++) {
    for (const { pair, length, min, max } of links) {
      const [a, b] = pair;
      const [dx, dy] = sub(points[b], points[a]);
      const now = Math.hypot(dx, dy) || 1e-6;
      const wanted = clamp(now, length * min, length * max);
      if (wanted === now) continue;
      const k = (now - wanted) / now / (a < columns ? 1 : 2);
      if (a >= columns) points[a] = add(points[a], [dx * k, dy * k]);
      if (b >= columns) points[b] = sub(points[b], [dx * k, dy * k]);
    }
    for (let i = columns; i < points.length; i++) {
      if (points[i][1] > -1) {
        // On the ground it stays and drags instead of sliding.
        points[i] = [mix(points[i][0], before[i][0], 0.25), -1];
      }
    }
  }
}

const cubic = (a, b, c, d, t) =>
  b +
  0.5 *
    t *
    (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Maps a piece drawn on the resting cloth onto the cloth as it is now. */
export function clothMapper({ columns, rows, top, bottom }, points) {
  const node = (r, c) => {
    // Beyond the edge the cloth continues in a straight line.
    if (r < 0) return sub(add(node(0, c), node(0, c)), node(1, c));
    if (r >= rows) {
      return sub(add(node(r - 1, c), node(r - 1, c)), node(r - 2, c));
    }
    if (c < 0) return sub(add(node(r, 0), node(r, 0)), node(r, 1));
    if (c >= columns) {
      return sub(add(node(r, c - 1), node(r, c - 1)), node(r, c - 2));
    }
    return points[r * columns + c];
  };
  const unmap = ([x, y]) => {
    let [u, v] = [0.5, 0.5];
    for (let n = 0; n < 5; n++) {
      const left = mixPoint(top[0], bottom[0], v);
      const right = mixPoint(top[1], bottom[1], v);
      u = (x - left[0]) / (right[0] - left[0]);
      const [y0, y1] = [
        mix(top[0][1], top[1][1], u),
        mix(bottom[0][1], bottom[1][1], u),
      ];
      v = (y - y0) / (y1 - y0);
    }
    return [u, v];
  };
  return (p) => {
    const [u, v] = unmap(p);
    const [x, y] = [u * (columns - 1), v * (rows - 1)];
    const c = clamp(Math.floor(x), 0, columns - 2);
    const r = clamp(Math.floor(y), 0, rows - 2);
    const [fx, fy] = [x - c, y - r];
    const [tx, ty] = [clamp(fx, 0, 1), clamp(fy, 0, 1)];
    const row = (k) => {
      const [a, b, d, e] = [-1, 0, 1, 2].map((i) => node(r + k, c + i));
      return [0, 1].map((i) => cubic(a[i], b[i], d[i], e[i], tx));
    };
    const [a, b, d, e] = [-1, 0, 1, 2].map(row);
    let out = [0, 1].map((i) => cubic(a[i], b[i], d[i], e[i], ty));
    if (fx !== tx) {
      const [from, to] = [
        mixPoint(node(r, c), node(r + 1, c), ty),
        mixPoint(node(r, c + 1), node(r + 1, c + 1), ty),
      ];
      out = add(out, [
        (to[0] - from[0]) * (fx - tx),
        (to[1] - from[1]) * (fx - tx),
      ]);
    }
    if (fy !== ty) {
      const step = sub(d, b);
      out = add(out, [step[0] * (fy - ty), step[1] * (fy - ty)]);
    }
    return out;
  };
}
