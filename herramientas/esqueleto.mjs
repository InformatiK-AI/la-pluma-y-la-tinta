// Moves a character and returns one SVG per frame. The tracks of poses.json say
// what the character wants to do; followers, chains and cloth add the weight.
// Positions are pixels from the point between the feet, with y growing down.
import { follower, track } from './curvas.mjs';
import { clothMapper, createCloth, stepCloth } from './tela.mjs';
import {
  add,
  alongCurve,
  angleOf,
  clamp,
  fmt,
  limbCurve,
  mix,
  mixPoint,
  parsePiece,
  RAD,
  rotate,
  scale,
  smooth,
  sub,
  toPath,
  wobble,
} from './trazos.mjs';

const STEPS_PER_SECOND = 480;
const LOOP_WARM_UP = 6;
const REST_WARM_UP_MS = 1800;

// --- Pose ---------------------------------------------------------------------

/** Returns pose(ms) with every channel: the rest value or the animation's. */
function poseReader(rig, animation) {
  const { duration, loop, tracks, shifted = {} } = animation;
  const period = loop ? duration : 0;
  const curves = {};
  for (const [name, value] of Object.entries(rig.rest)) {
    curves[name] = () => value;
  }
  const set = (name, text, shift) => {
    if (!(name in rig.rest)) throw new Error(`Unknown channel: ${name}`);
    curves[name] = track(text, period, shift);
  };
  for (const [name, text] of Object.entries(tracks)) set(name, text, 0);
  // One leg can repeat the other some time later, as in a run.
  for (const [to, [from, shift]] of Object.entries(shifted)) {
    for (const [name, text] of Object.entries(tracks)) {
      if (name.startsWith(`${from}.`)) {
        set(name.replace(from, to), text, shift);
      }
    }
  }
  return (ms) => {
    const time = loop ? ms : Math.max(0, ms);
    return Object.fromEntries(
      Object.entries(curves).map(([name, at]) => [name, at(time)]),
    );
  };
}

/** Where the joint of a two-segment limb goes. `side` picks the way it folds. */
function bend(from, to, first, second, side) {
  const gap = sub(to, from);
  const distance = Math.hypot(...gap);
  const reach = clamp(distance, 3, first + second - 0.05);
  const inner = Math.acos(
    clamp((first ** 2 + reach ** 2 - second ** 2) / (2 * first * reach), -1, 1),
  );
  const end = add(from, scale(gap, reach / (distance || 1)));
  const joint = add(
    from,
    rotate([0, first], angleOf(gap) + (side * inner) / RAD),
  );
  return { curve: limbCurve(from, joint, end), end, missing: distance - reach };
}

/** Places the skeleton: spine, head, legs, arms and quill. */
function solve(rig, pose) {
  const { spine, leg, arm } = rig;
  const p = (name) => pose[name];
  const hip = [p('hip.x'), p('hip.y')];
  const stretch = p('body.stretch');
  const width = 1 / Math.sqrt(stretch);
  const bone = spine.length * stretch;
  const angleAt = (d) =>
    mix(p('hip.rot'), p('chest.rot'), smooth(clamp(d / bone, 0, 1)));
  const back = [hip];
  const parts = 10;
  for (let i = 0; i < parts; i++) {
    const turn = angleAt(((i + 0.5) * bone) / parts);
    back.push(add(back[i], rotate([0, -bone / parts], turn)));
  }
  const onSpine = (d) => {
    const k = clamp((d / bone) * parts, 0, parts);
    const i = Math.min(Math.floor(k), parts - 1);
    return mixPoint(back[i], back[i + 1], k - i);
  };
  const neck = back[parts];
  const chest = p('chest.rot');
  const placed = {
    collar: { position: neck, rot: chest, sx: width, sy: 1 },
    torso: { map: alongCurve(back, -1, spine.length, width) },
    head: {
      position: add(add(neck, rotate(spine.head, chest)), [
        p('head.x'),
        p('head.y'),
      ]),
      rot: p('head.rot'),
      sx: 2 - p('head.squash'),
      sy: p('head.squash'),
    },
    tail: {
      position: add(hip, rotate(spine.tail, p('hip.rot'))),
      rot: p('hip.rot'),
    },
  };
  const missing = [];
  for (const side of ['near', 'far']) {
    const ball = [p(`${side}.x`), p(`${side}.y`)];
    const ankle = sub(ball, rotate(leg.ball, p(`${side}.rot`)));
    const top = add(hip, rotate(leg.at[side], p('hip.rot')));
    const {
      curve,
      end,
      missing: gap,
    } = bend(top, ankle, leg.thigh, leg.shin, -1);
    if (gap > 2.5) missing.push(`${side} leg misses its foot by ${fmt(gap)}`);
    placed[`${side}_leg`] = { map: alongCurve(curve, 1, leg.drawn) };
    placed[`${side}_foot`] = { position: end, rot: p(`${side}.rot`) };
    placed[`${side}_ball`] = add(end, rotate(leg.ball, p(`${side}.rot`)));
  }

  // The hand carries the quill, unless the quill stands or falls by itself.
  const shoulder = (side) =>
    add(onSpine(bone * arm.height), rotate(arm.at[side], chest));
  const swing = (side, hand) =>
    add(shoulder(side), rotate([0, p(`${hand}.r`)], p(`${hand}.a`)));
  const reach = (side, target) =>
    bend(shoulder(side), target, arm.upper, arm.fore, 1);
  const free = p('quill.free');
  const own = swing('near', 'hand');
  const loose = [p('quill.x'), p('quill.y')];
  const quillRot = p('quill.rot');
  const owner = mixPoint(
    reach('near', own).end,
    reach('far', swing('far', 'far_hand')).end,
    p('quill.side'),
  );
  const held = mixPoint(owner, loose, free);
  const onQuill = (d) => add(held, rotate([0, d], quillRot));
  const near = reach(
    'near',
    mixPoint(own, onQuill(p('hand.slide')), p('hand.lock')),
  );
  const far = reach(
    'far',
    mixPoint(
      swing('far', 'far_hand'),
      onQuill(p('far_hand.slide')),
      p('far_hand.lock'),
    ),
  );
  placed.near_arm = { map: alongCurve(near.curve, 1, arm.drawn) };
  placed.far_arm = { map: alongCurve(far.curve, 1, arm.drawn) };
  placed.quill = {
    position: held,
    rot: quillRot,
    sx: 1,
    sy: p('quill.stretch'),
  };
  placed.nib = onQuill(rig.nib * p('quill.stretch'));
  for (const { name, parent, at } of rig.chains) {
    const node = placed[parent];
    placed[name] ??= {
      position: add(node.position, rotate(at, node.rot)),
      rot: node.rot,
    };
  }

  // Where a point of the resting cape goes on this body.
  const drape = ([x, y]) => {
    const d = bone - y * stretch;
    if (d >= 0) {
      return add(onSpine(d), rotate([x * width, 0], angleAt(d)));
    }
    const hang = p('hip.rot') * spine.hang;
    return add(hip, rotate([x * width, -d], hang));
  };
  return { placed, drape, missing };
}

// --- Weight -------------------------------------------------------------------

const chainNodes = (origin, axis, step, angles) => {
  const nodes = [origin];
  for (const angle of angles) {
    nodes.push(add(nodes.at(-1), rotate([0, axis * step], angle)));
  }
  return nodes;
};

/** Tail, ears and plume: springs in a row, pushed by the air they cross. */
function stepChain(chain, state, anchor, lift, wind, dt) {
  const { axis, length, rest, spring, damping, drag } = chain;
  const count = rest.length;
  const target = rest.map(
    (angle, i) => anchor.rot * chain.inherit + angle + lift * ((i + 1) / count),
  );
  state.angles ??= [...target];
  state.speeds ??= rest.map(() => 0);
  const nodes = chainNodes(anchor.position, axis, length / count, state.angles);
  const before = state.nodes ?? nodes;
  for (let i = 0; i < count; i++) {
    const speed = scale(sub(nodes[i + 1], before[i + 1]), 1 / dt);
    const push = scale(sub(wind, speed), drag);
    const [ux, uy] = rotate([0, axis], target[i]);
    const [fx, fy] = add([ux, uy], push);
    const turn = Math.atan2(ux * fy - uy * fx, ux * fx + uy * fy) / RAD;
    // Each segment also follows the one before it, so the curve travels.
    const lead = i > 0 ? state.angles[i - 1] - target[i - 1] : 0;
    const pull =
      spring * (target[i] + turn + lead * chain.follow - state.angles[i]);
    const brake = 2 * damping * Math.sqrt(spring) * state.speeds[i];
    state.speeds[i] += (pull - brake) * dt;
    state.angles[i] += state.speeds[i] * dt;
  }
  state.nodes = nodes;
}

/** Runs the animation in small steps and keeps a sample for each frame. */
function simulate(rig, animation) {
  const read = poseReader(rig, animation);
  const { fps, duration, loop, ripple = {} } = animation;
  const total = Math.round((duration * fps) / 1000);
  const perFrame = Math.max(1, Math.round(STEPS_PER_SECOND / fps));
  const dt = 1 / (fps * perFrame);
  const warmUp = loop
    ? total * perFrame * LOOP_WARM_UP
    : Math.ceil(REST_WARM_UP_MS / 1000 / dt);
  // A single play shows the middle of each interval: it reacts at once.
  const offset = loop ? 0 : Math.floor(perFrame / 2);
  const follow = { ...rig.follow, ...animation.follow };
  const followers = {};
  const chains = Object.fromEntries(rig.chains.map(({ name }) => [name, {}]));
  const cloths = Object.fromEntries(
    Object.entries(rig.cloths).map(([name, options]) => [
      name,
      createCloth(options),
    ]),
  );
  const history = [];
  const frames = [];
  for (let step = -warmUp; step < total * perFrame; step++) {
    const ms = step * dt * 1000;
    const pose = read(ms);
    for (const [name, values] of Object.entries(follow)) {
      if (!values) continue;
      followers[name] ??= follower(values, pose[name]);
      pose[name] = followers[name](pose[name], dt);
    }
    const body = solve(rig, pose);
    const wind = [pose['wind.x'], pose['wind.y']];
    for (const chain of rig.chains) {
      const sway =
        chain.sway *
        pose['tail.sway'] *
        Math.sin((ms / duration) * 2 * Math.PI * (ripple.sway ?? 1));
      const lift = (pose[`${chain.name}.lift`] ?? 0) + sway;
      stepChain(
        chain,
        chains[chain.name],
        body.placed[chain.name],
        lift,
        wind,
        dt,
      );
    }
    for (const cloth of Object.values(cloths)) {
      const air = {
        wind,
        grip: pose['cape.grip'],
        ripple: pose['cape.ripple'] * (cloth.rippleScale ?? 1),
        phase:
          (ms / duration) * 2 * Math.PI * (ripple.cape ?? 1) +
          (cloth.late ?? 0),
      };
      const lift = pose['cape.lift'];
      const place = (p) => {
        const [x, y] = body.drape(p);
        return [x + lift * clamp(p[1] / 40, 0, 1) * (p[0] < 0 ? -1 : 0.6), y];
      };
      stepCloth(cloth, place, air, dt);
    }
    if (step < 0) continue;
    history.push({ ms, tip: body.placed.nib, rot: pose['quill.rot'] });
    if (step % perFrame === offset) {
      frames.push({
        ms,
        pose,
        ...body,
        chains: Object.fromEntries(
          Object.entries(chains).map(([k, v]) => [k, [...v.angles]]),
        ),
        cloths: Object.fromEntries(
          Object.entries(cloths).map(([k, v]) => [
            k,
            v.points.map((p) => [...p]),
          ]),
        ),
        seen: history.length,
      });
    }
  }
  return { frames, history };
}

// --- Ink effects ----------------------------------------------------------------

/** The stroke left by the nib, along the real arc it has just crossed. */
function drawTrail(trail, history, { ms, seen }) {
  const { from, to, length, last, layers } = trail;
  if (ms < from || ms > last) return '';
  const points = history
    .slice(0, seen)
    .filter((p) => p.ms >= Math.max(from, ms - length) && p.ms <= to);
  if (points.length < 4) return '';
  const fade = 1 - 0.8 * clamp((ms - to) / length, 0, 1);
  let arc = 0;
  for (let i = 1; i < points.length; i++) {
    arc += Math.hypot(...sub(points[i].tip, points[i - 1].tip));
  }
  const ribbon = (full, inset, seed) => {
    const width = full * clamp(arc / 90, 0, 1);
    const outer = [];
    const inner = [];
    for (const [i, { tip, rot }] of points.entries()) {
      const t = i / (points.length - 1);
      const breadth =
        width *
        fade *
        t ** 0.9 *
        (1 - 0.7 * t ** 8) *
        (1 + 0.16 * wobble(seed, t * 13));
      const along = rotate([0, 1], rot);
      outer.push(add(tip, scale(along, -inset * fade)));
      inner.push(add(tip, scale(along, -inset * fade - breadth)));
    }
    return toPath([...outer, ...inner.reverse()], true);
  };
  return layers
    .map(
      ({ width, inset, fill }, i) =>
        `<path d="${ribbon(width, inset, 90 + i)}" fill="${fill}"/>`,
    )
    .join('');
}

/** Drops that fly from one point to another. `to: "nib"` follows the quill. */
function drawDrops(drops, { ms, placed }) {
  let out = '';
  for (const {
    at,
    life,
    from,
    to,
    bend: arc = 0,
    size,
    fill,
    shine,
  } of drops) {
    const t = (ms - at) / life;
    if (t < 0 || t > 1) continue;
    const end = to === 'nib' ? placed.nib : to;
    const path = (u) => {
      const [dx, dy] = sub(end, from);
      const k = 4 * u * (1 - u) * arc;
      return [from[0] + dx * u - dy * k, from[1] + dy * u + dx * k];
    };
    // Sucked drops speed up; thrown drops slow down.
    const ease = (u) => (to === 'nib' ? u ** 1.7 : 1 - (1 - u) ** 1.7);
    const now = clamp(ease(t), 0.03, 0.97);
    const p = path(now);
    const [dx, dy] = sub(path(now + 0.03), path(now - 0.03));
    const angle = Math.atan2(dy, dx) / RAD;
    const r = size * (0.4 + 0.6 * Math.sin(Math.PI * (0.12 + 0.76 * t)));
    out += `<g transform="translate(${fmt(p[0])} ${fmt(p[1])}) rotate(${fmt(angle)})"><path d="M${fmt(r)} 0C${fmt(r)} ${fmt(r * 0.8)} ${fmt(-r * 0.6)} ${fmt(r * 0.8)} ${fmt(-r * 2.2)} 0C${fmt(-r * 0.6)} ${fmt(-r * 0.8)} ${fmt(r)} ${fmt(-r * 0.8)} ${fmt(r)} 0Z" fill="${fill}"/>${shine ? `<circle cx="${fmt(r * 0.1)}" cy="${fmt(-r * 0.2)}" r="${fmt(r * 0.3)}" fill="${shine}"/>` : ''}</g>`;
  }
  return out;
}

// --- Drawing --------------------------------------------------------------------

/** Nothing goes through the ground: it is pressed flat just above it. */
const onGround = ([x, y]) => [
  x,
  y < -6 ? y : 0.8 - 6.8 * Math.exp(-(y + 6) / 6.8),
];

const placer =
  ({ position, rot, sx = 1, sy = 1 }) =>
  (p) =>
    add(position, rotate([p[0] * sx, p[1] * sy], rot));

/** A reflection follows the way the surface turns towards the light. */
const glow = (map, center, facing) => {
  const turned = angleOf(sub(map(add(center, [0, 1])), map(center)));
  return clamp(0.42 + 0.7 * Math.cos((turned - facing) * RAD), 0.08, 1);
};

const HIDDEN = {
  open: ({ pose }) => pose['eye.squint'] >= 0.5 || pose['eye.open'] < 0.3,
  closed: ({ pose }) => pose['eye.squint'] >= 0.5 || pose['eye.open'] >= 0.3,
  squint: ({ pose }) => pose['eye.squint'] < 0.5,
  front: ({ pose }) => pose['quill.behind'] >= 0.5,
  behind: ({ pose }) => pose['quill.behind'] < 0.5,
  plume_front: ({ pose }) =>
    Math.max(pose['quill.behind'], pose['plume.behind']) >= 0.5,
  plume_behind: ({ pose }) =>
    Math.max(pose['quill.behind'], pose['plume.behind']) < 0.5,
  ink: ({ pose }) => pose['ink.level'] <= 0.01,
};

/** Every frame of one animation: its SVG, what breaks the rules and marks. */
export function buildFrames({ pieces, rig, poses }, name, size) {
  const animation = poses[name];
  const parsed = Object.fromEntries(
    Object.entries(pieces).map(([key, source], i) => [
      key,
      parsePiece(source, 100 + i * 17, rig.rough),
    ]),
  );
  const chains = Object.fromEntries(rig.chains.map((c) => [c.name, c]));
  const { frames, history } = simulate(rig, animation);

  const mapper = (bone, state) => {
    if (rig.cloths[bone])
      return clothMapper(rig.cloths[bone], state.cloths[bone]);
    const place = state.placed[bone];
    if (chains[bone]) {
      const { axis, length } = chains[bone];
      const angles = state.chains[bone];
      const nodes = [place.position];
      const parts = angles.length * 4;
      for (let i = 0; i < parts; i++) {
        const k = clamp((i + 0.5) / 4 - 0.5, 0, angles.length - 1);
        const j = Math.min(Math.floor(k), angles.length - 2);
        const turn = mix(angles[j], angles[j + 1], k - j);
        nodes.push(add(nodes[i], rotate([0, (axis * length) / parts], turn)));
      }
      return alongCurve(nodes, axis, length);
    }
    return place.map ?? placer(place);
  };

  return frames.map((state) => {
    let body = '';
    let defs = '';
    let under = '';
    for (const [index, layer] of rig.draw.entries()) {
      if (layer.effect === 'trail' && animation.trail) {
        body += drawTrail(animation.trail, history, state);
      }
      if (layer.effect === 'drops' && animation.drops) {
        body += drawDrops(animation.drops, state);
      }
      if (layer.effect) continue;
      const { bone, piece, when, rim } = layer;
      if (when?.some((test) => HIDDEN[test](state))) continue;
      let map = mapper(bone, state);
      if (piece === 'ojo_abierto') {
        const base = map;
        const open = clamp(state.pose['eye.open'], 0, 1.15);
        map = ([x, y]) => base([x, rig.eye + (y - rig.eye) * open]);
      }
      if (piece === 'carga') {
        const base = map;
        map = ([x, y]) => base([x, rig.inkAt + y * state.pose['ink.level']]);
      }
      const shapes = parsed[piece].map(
        ({ style, lines, filled, light, center }) => ({
          style:
            light === undefined
              ? style
              : `${style} opacity="${fmt(glow(map, center, light))}"`,
          filled,
          d: lines
            .map((line) => line.map(map))
            .map((line) =>
              toPath(layer.ground ? line.map(onGround) : line, filled),
            )
            .join(''),
        }),
      );
      // A light line where dark pieces overlap. It never changes the silhouette.
      if (rim && under) {
        defs += `<clipPath id="u${index}">${under}</clipPath>`;
        body += `<path d="${shapes[0].d}" fill="none" stroke="${rim}" stroke-width="${rig.rimWidth}" stroke-linejoin="round" clip-path="url(#u${index})"/>`;
      }
      body += shapes.map((s) => `<path d="${s.d}" ${s.style}/>`).join('');
      if (shapes[0].filled) under += `<path d="${shapes[0].d}"/>`;
    }
    const problems = [...state.missing];
    if (state.placed.nib[1] > 3)
      problems.push('the nib goes through the ground');
    const [ox, oy] = rig.origin;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-ox} ${-oy} ${size} ${size}"><defs>${defs}</defs>${body}</svg>`;
    const { nib, head, near_ball: near, far_ball: far } = state.placed;
    return {
      svg,
      problems,
      marks: { nib, head: placer(head)([4, -18]), near, far },
    };
  });
}
