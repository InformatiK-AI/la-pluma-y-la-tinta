// Poses a character made of SVG pieces and returns one SVG per frame.
// Angles are in degrees, clockwise. Positions are pixels from the point
// between the feet, with y growing downwards. No randomness, no clock.

const RAD = Math.PI / 180;
const SUBSTEPS = 8;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const scale = (a, k) => [a[0] * k, a[1] * k];
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rotate = ([x, y], degrees) => {
  const c = Math.cos(degrees * RAD);
  const s = Math.sin(degrees * RAD);
  return [x * c - y * s, x * s + y * c];
};
const fmt = (n) => String(Math.round(n * 100) / 100 || 0);
const toPath = (points, closed) =>
  `M${points.map((p) => `${fmt(p[0])} ${fmt(p[1])}`).join('L')}${closed ? 'Z' : ''}`;

/** Fixed pseudo-random value from 0 to 1 for a whole number. */
const hash = (n) => {
  const h = Math.imul((n ^ (n >>> 13)) + 0x9e3779b9, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
};
const wobble = (seed, t) => {
  const i = Math.floor(t);
  const f = t - i;
  const at = (k) => hash(seed * 7919 + k) * 2 - 1;
  return mix(at(i), at(i + 1), f * f * (3 - 2 * f));
};

// --- Pieces -----------------------------------------------------------------

/** Reads the paths of a piece. Only absolute M, L, C and Z are allowed. */
function parsePiece(source, seed, rough) {
  return [...source.matchAll(/<path\b([^>]*?)\/>/g)].map((match, index) => {
    const attributes = Object.fromEntries(
      [...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
    );
    const { d, ...style } = attributes;
    const filled = style.fill !== 'none';
    return {
      style: Object.entries(style)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' '),
      filled,
      lines: flatten(d).map((line) =>
        filled ? roughen(line, seed + index * 31, rough) : line,
      ),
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
      segment(Math.hypot(...sub(to, from)), (t) => [
        mix(from[0], to[0], t),
        mix(from[1], to[1], t),
      ]);
    } else if (command === 'C') {
      const a = line.at(-1);
      const [b, c, e] = [point(), point(), point()];
      const length =
        Math.hypot(...sub(b, a)) +
        Math.hypot(...sub(c, b)) +
        Math.hypot(...sub(e, c));
      segment(length, (t) => {
        const u = 1 - t;
        return [0, 1].map(
          (k) =>
            u * u * u * a[k] +
            3 * u * u * t * b[k] +
            3 * u * t * t * c[k] +
            t * t * t * e[k],
        );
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

// --- Poses ------------------------------------------------------------------

/** Smooth curve through the keys that never overshoots them. */
function curve(keys, period) {
  if (keys.length === 1) return () => keys[0][1];
  const all = period
    ? [
        ...keys.map(([t, v]) => [t - period, v]),
        ...keys,
        ...keys.map(([t, v]) => [t + period, v]),
      ]
    : keys;
  const slope = (i) =>
    (all[i + 1][1] - all[i][1]) / (all[i + 1][0] - all[i][0]);
  const tangent = all.map((_, i) => {
    if (i === 0 || i === all.length - 1) return 0;
    const [a, b] = [slope(i - 1), slope(i)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (time) => {
    if (time <= all[0][0]) return all[0][1];
    if (time >= all.at(-1)[0]) return all.at(-1)[1];
    const i = all.findIndex(([t]) => t > time) - 1;
    const width = all[i + 1][0] - all[i][0];
    const t = (time - all[i][0]) / width;
    const u = 1 - t;
    return (
      (1 + 2 * t) * u * u * all[i][1] +
      t * u * u * width * tangent[i] +
      t * t * (3 - 2 * t) * all[i + 1][1] -
      t * t * u * width * tangent[i + 1]
    );
  };
}

/** Returns pose(time) for an animation, filling gaps with the rig's rest pose. */
function poseReader(rig, animation) {
  const { frames, loop, keys, shifted = {} } = animation;
  const channels = {};
  for (const { at, ...bones } of keys) {
    for (const [bone, values] of Object.entries(bones)) {
      for (const [channel, value] of Object.entries(values)) {
        channels[bone] ??= {};
        channels[bone][channel] ??= [];
        channels[bone][channel].push([at, value]);
      }
    }
  }
  const curves = {};
  for (const [bone, values] of Object.entries(channels)) {
    curves[bone] = {};
    for (const [channel, list] of Object.entries(values)) {
      if (typeof list[0][1] === 'string') {
        curves[bone][channel] = (t) =>
          (list.findLast(([at]) => at <= t + 1e-6) ?? list.at(-1))[1];
      } else {
        curves[bone][channel] = curve(list, loop ? frames : 0);
      }
    }
  }
  return (time) => {
    const t = loop ? ((time % frames) + frames) % frames : Math.max(0, time);
    const pose = structuredClone(rig.rest);
    for (const [bone, values] of Object.entries(curves)) {
      pose[bone] ??= {};
      for (const [channel, at] of Object.entries(values)) {
        pose[bone][channel] = at(t);
      }
    }
    // A bone can repeat another one some frames later, as the legs do in a run.
    for (const [bone, [from, delay]] of Object.entries(shifted)) {
      pose[bone] ??= {};
      for (const [channel, at] of Object.entries(curves[from])) {
        pose[bone][channel] = at((((t - delay) % frames) + frames) % frames);
      }
    }
    return pose;
  };
}

/** Places every rigid bone and leg. Chains only get their anchor here. */
function solve(rig, pose) {
  const placed = {};
  for (const bone of rig.bones) {
    const own = pose[bone.name] ?? {};
    const parent = bone.parent ? placed[bone.parent] : undefined;
    const attach = add(bone.at, [own.x ?? 0, own.y ?? 0]);
    let position = attach;
    if (parent) {
      const local = [attach[0] * parent.sx, attach[1] * parent.sy];
      position = add(parent.position, rotate(local, parent.rot));
    }
    if (own.free) {
      position = [
        mix(position[0], own.freeX, own.free),
        mix(position[1], own.freeY, own.free),
      ];
    }
    const node = {
      position,
      rot: (own.rot ?? 0) + (bone.inherit ?? 0) * (parent?.rot ?? 0),
      sx: own.sx ?? 1,
      sy: own.sy ?? 1,
    };
    placed[bone.name] = node;
    if (bone.leg) solveLeg(bone, own, node, placed);
  }
  return placed;
}

/** Two-segment leg. The ball of the foot stays exactly where the pose says. */
function solveLeg(bone, own, hip, placed) {
  const { foot, thigh, shin, ball } = bone.leg;
  const target = [own.footX, own.footY];
  const ankle = sub(target, rotate(ball, own.footRot ?? 0));
  const gap = sub(ankle, hip.position);
  const distance = Math.hypot(...gap);
  const reach = clamp(distance, 4, thigh + shin - 0.01);
  const inner = Math.acos(
    clamp((thigh ** 2 + reach ** 2 - shin ** 2) / (2 * thigh * reach), -1, 1),
  );
  const base = Math.atan2(-gap[0], gap[1]) / RAD;
  const thighRot = base - inner / RAD;
  const knee = add(hip.position, rotate([0, thigh], thighRot));
  const toAnkle = sub(ankle, knee);
  hip.rot = thighRot;
  hip.sx = hip.sy = 1;
  placed[`${bone.name}_shin`] = {
    position: knee,
    rot: Math.atan2(-toAnkle[0], toAnkle[1]) / RAD,
    sx: 1,
    sy: Math.hypot(...toAnkle) / shin,
  };
  placed[foot] = { position: ankle, rot: own.footRot ?? 0, sx: 1, sy: 1 };
}

// --- Chains: cape, tail, ears and plume ---------------------------------------

const chainNodes = (origin, axis, step, angles) => {
  const nodes = [origin];
  for (const angle of angles) {
    nodes.push(add(nodes.at(-1), rotate([0, axis * step], angle)));
  }
  return nodes;
};

/**
 * Each segment is a damped spring that seeks its rest angle, pushed by the air:
 * the movement of its own anchor plus the wind of the pose. That is what makes
 * the cape, tail and ears arrive after the body.
 */
function simulate(rig, animation, read) {
  const chains = rig.bones.filter((bone) => bone.chain);
  const dt = 1 / SUBSTEPS;
  const seconds = dt / animation.fps;
  const { frames, loop } = animation;
  const warmUp = loop ? frames * 6 : Math.ceil(animation.fps * 1.5);
  const state = {};
  const result = [];
  for (let step = -warmUp * SUBSTEPS; step < frames * SUBSTEPS; step++) {
    const time = step * dt;
    const pose = read(time);
    const placed = solve(rig, pose);
    const wind = [pose.wind?.x ?? 0, pose.wind?.y ?? 0];
    for (const bone of chains) {
      const { axis, length, rest, spring, damping, drag } = bone.chain;
      const own = pose[bone.name] ?? {};
      const anchor = placed[bone.name];
      const count = rest.length;
      const target = rest.map(
        (angle, i) =>
          anchor.rot +
          angle +
          (own.lift ?? 0) +
          (own.curl ?? 0) * (i / count) +
          (own.wave ?? 0) *
            Math.sin(
              (time / frames) * (own.cycles ?? 1) * 2 * Math.PI - i * 1.1,
            ),
      );
      state[bone.name] ??= {
        angles: [...target],
        speeds: rest.map(() => 0),
        nodes: undefined,
      };
      const chain = state[bone.name];
      const unit = (length * anchor.sy) / count;
      const nodes = chainNodes(anchor.position, axis, unit, chain.angles);
      const previous = chain.nodes ?? nodes;
      for (let i = 0; i < count; i++) {
        const speed = scale(sub(nodes[i], previous[i]), 1 / seconds);
        const push = scale(sub(wind, speed), drag);
        const [ux, uy] = rotate([0, axis], target[i]);
        const [fx, fy] = add([ux, uy], push);
        const turn = Math.atan2(ux * fy - uy * fx, ux * fx + uy * fy) / RAD;
        const pull = spring * (target[i] + turn - chain.angles[i]);
        const brake = 2 * damping * Math.sqrt(spring) * chain.speeds[i];
        chain.speeds[i] += (pull - brake) * seconds;
        chain.angles[i] += chain.speeds[i] * seconds;
      }
      chain.nodes = nodes;
    }
    if (step >= 0 && step % SUBSTEPS === 0) {
      const angles = {};
      for (const [name, chain] of Object.entries(state)) {
        angles[name] = [...chain.angles];
      }
      result.push({ pose, placed, angles });
    }
  }
  return result;
}

/** Maps a piece drawn on a straight vertical spine onto the bent chain. */
function bender(bone, node, angles) {
  const { axis, length } = bone.chain;
  const samples = 40;
  const step = length / samples;
  const angleAt = (s) => {
    const k = clamp((s / length) * angles.length - 0.5, 0, angles.length - 1);
    const i = Math.min(Math.floor(k), angles.length - 2);
    return angles.length === 1
      ? angles[0]
      : mix(angles[i], angles[i + 1], k - i);
  };
  const spine = [[0, 0]];
  for (let i = 0; i < samples; i++) {
    spine.push(
      add(
        spine.at(-1),
        rotate([0, axis * step * node.sy], angleAt((i + 0.5) * step)),
      ),
    );
  }
  return ([x, y]) => {
    const s = y * axis;
    const inside = clamp(s, 0, length);
    const k = Math.min(Math.floor(inside / step), samples - 1);
    const f = inside / step - k;
    const angle = angleAt(inside);
    const onSpine = [
      mix(spine[k][0], spine[k + 1][0], f),
      mix(spine[k][1], spine[k + 1][1], f),
    ];
    const rest = rotate([x * node.sx, axis * (s - inside) * node.sy], angle);
    return add(node.position, add(onSpine, rest));
  };
}

/** Cloth, tail and limbs rest on the ground instead of going through it. */
const onGround = ([x, y]) => [x, y < -6 ? y : 2 - 8 * Math.exp(-(y + 6) / 8)];

const placer = (node) => (p) =>
  add(node.position, rotate([p[0] * node.sx, p[1] * node.sy], node.rot));

// --- Ink effects ----------------------------------------------------------------

/**
 * The stroke left by the nib: it follows the real arc of the swing. Nothing is
 * drawn after frame `last`, so the stroke shows only while the hit is active.
 */
function drawTrail(trail, read, rig, frame) {
  const head = Math.min(frame, trail.to);
  const tail = Math.max(trail.from, frame - trail.length);
  if (frame < trail.from || frame > trail.last) return '';
  if (head - tail < 0.7) return '';
  const fade = 1 - clamp((frame - trail.to) / trail.length, 0, 1);
  const steps = 40;
  const spine = [];
  for (let i = 0; i <= steps; i++) {
    const placed = solve(rig, read(mix(tail, head, i / steps)));
    const node = placed[trail.bone];
    spine.push({ tip: placer(node)([0, trail.tip]), rot: node.rot });
  }
  const ribbon = (width, inset, seed) => {
    const outer = [];
    const inner = [];
    for (const [i, { tip, rot }] of spine.entries()) {
      const t = i / steps;
      const breadth =
        width *
        fade *
        t ** 0.8 *
        (1 - 0.65 * t ** 6) *
        (1 + 0.16 * wobble(seed, i / 3));
      const along = rotate([0, 1], rot);
      outer.push(add(tip, scale(along, -inset * fade)));
      inner.push(add(tip, scale(along, -inset * fade - breadth)));
    }
    return toPath([...outer, ...inner.reverse()], true);
  };
  const layers = trail.layers.map(
    ({ width, inset, fill }, i) =>
      `<path d="${ribbon(width, inset, 90 + i)}" fill="${fill}"/>`,
  );
  return layers.join('');
}

/** Drops that fly from one point to another. `to: "nib"` follows the quill. */
function drawDrops(drops, state, rig, frame) {
  let out = '';
  for (const { at, life, from, to, bend = 0, size, fill, shine } of drops) {
    const t = (frame - at) / life;
    if (t < 0 || t > 1) continue;
    const end = to === 'nib' ? placer(state.placed.quill)([0, rig.nib]) : to;
    const path = (u) => {
      const [dx, dy] = sub(end, from);
      const k = 4 * u * (1 - u) * bend;
      return [from[0] + dx * u - dy * k, from[1] + dy * u + dx * k];
    };
    const p = path(t);
    const [dx, dy] = sub(path(Math.min(1, t + 0.05)), path(t - 0.05));
    const angle = Math.atan2(dy, dx) / RAD;
    const r = size * (0.45 + 0.55 * Math.sin(Math.PI * (0.15 + 0.7 * t)));
    out += `<g transform="translate(${fmt(p[0])} ${fmt(p[1])}) rotate(${fmt(angle)})"><path d="M${fmt(r)} 0C${fmt(r)} ${fmt(r * 0.8)} ${fmt(-r * 0.6)} ${fmt(r * 0.8)} ${fmt(-r * 2.2)} 0C${fmt(-r * 0.6)} ${fmt(-r * 0.8)} ${fmt(r)} ${fmt(-r * 0.8)} ${fmt(r)} 0Z" fill="${fill}"/>${shine ? `<circle cx="${fmt(r * 0.1)}" cy="${fmt(-r * 0.2)}" r="${fmt(r * 0.3)}" fill="${shine}"/>` : ''}</g>`;
  }
  return out;
}

// --- Frames -------------------------------------------------------------------------

/** Every frame of one animation: its SVG text and what breaks the rules. */
export function buildFrames({ pieces, rig, poses }, name, size) {
  const animation = poses[name];
  const read = poseReader(rig, animation);
  const bones = Object.fromEntries(rig.bones.map((b) => [b.name, b]));
  const parsed = Object.fromEntries(
    Object.entries(pieces).map(([key, source], i) => [
      key,
      parsePiece(source, 100 + i * 17, rig.rough),
    ]),
  );
  return simulate(rig, animation, read).map((state, frame) => {
    let body = '';
    let defs = '';
    let under = '';
    for (const layer of rig.draw) {
      if (layer.effect === 'trail' && animation.trail) {
        body += drawTrail(animation.trail, read, rig, frame);
      }
      if (layer.effect === 'drops' && animation.drops) {
        body += drawDrops(animation.drops, state, rig, frame);
      }
      if (layer.effect) continue;
      const { bone, piece, when, rim } = layer;
      if (when && state.pose[when[0]][when[1]] !== when[2]) continue;
      const place = { ...state.placed[bone] };
      if (layer.fill) place.sy *= state.pose[bone][layer.fill] ?? 0;
      if (place.sy === 0) continue;
      const move = bones[bone]?.chain
        ? bender(bones[bone], place, state.angles[bone])
        : placer(place);
      const shapes = parsed[piece].map(({ style, lines, filled }) => ({
        style,
        filled,
        d: lines
          .map((line) => line.map(move))
          .map((line) =>
            toPath(layer.ground ? line.map(onGround) : line, filled),
          )
          .join(''),
      }));
      // A light line where dark pieces overlap. It never changes the silhouette.
      if (rim && under) {
        const id = `under-${bone}-${piece}`;
        defs += `<clipPath id="${id}">${under}</clipPath>`;
        body += `<path d="${shapes[0].d}" fill="none" stroke="${rim}" stroke-width="${rig.rimWidth}" stroke-linejoin="round" clip-path="url(#${id})"/>`;
      }
      body += shapes.map((s) => `<path d="${s.d}" ${s.style}/>`).join('');
      if (shapes[0].filled) under += `<path d="${shapes[0].d}"/>`;
    }
    const problems = rig.bones
      .filter(({ name, leg }) => leg && state.placed[`${name}_shin`].sy > 1.12)
      .map(({ name }) => `${name} does not reach its foot`);
    if (placer(state.placed.quill)([0, rig.nib])[1] > 3) {
      problems.push('the nib goes through the ground');
    }
    const [ox, oy] = rig.origin;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-ox} ${-oy} ${size} ${size}"><defs>${defs}</defs>${body}</svg>`;
    return { svg, problems };
  });
}
