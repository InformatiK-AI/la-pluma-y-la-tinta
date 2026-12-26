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
} from './trazos.mjs';

const STEPS_PER_SECOND = 480;
const LOOP_WARM_UP = 6;
const REST_WARM_UP_MS = 1800;
const SWAY_DELAY = 0.55;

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
      // Pointing towards the camera, it looks shorter.
      sy: p('tail.stretch'),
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
  // An arm that must go further stretches, as in a smear, instead of falling short.
  const reach = (side, target) => {
    const far = Math.hypot(...sub(target, shoulder(side)));
    const k = clamp(far / (arm.upper + arm.fore), 1, arm.stretch);
    return bend(shoulder(side), target, arm.upper * k, arm.fore * k, 1);
  };
  const free = p('quill.free');
  const own = swing('near', 'hand');
  const loose = [p('quill.x'), p('quill.y')];
  const quillRot = p('quill.rot');
  // `quill.grip` moves the hand along the quill, from the middle to the nib.
  const owner = sub(
    reach('near', own).end,
    rotate([0, p('quill.grip') * p('quill.stretch')], quillRot),
  );
  const held = mixPoint(owner, loose, free);
  const onQuill = (d) => add(held, rotate([0, d], quillRot));
  const near = reach('near', own);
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
  placed.tip = onQuill(-rig.tip * p('quill.stretch'));
  for (const { name, parent, at } of rig.chains) {
    const node = placed[parent];
    const sy = node.sy ?? 1;
    placed[name] ??= {
      position: add(node.position, rotate([at[0], at[1] * sy], node.rot)),
      rot: node.rot,
      // Seen from the front, the whole quill looks shorter.
      sy: name === 'plume' ? sy : 1,
    };
  }

  // Where a point of the resting cape goes on this body.
  const onBody = ([x, y]) => {
    const d = bone - y * stretch;
    if (d >= 0) {
      return add(onSpine(d), rotate([x * width, 0], angleAt(d)));
    }
    const hang = p('hip.rot') * p('cape.hang');
    return add(hip, rotate([x * width, -d], hang));
  };
  // `cape.swing` turns the whole sheet around the neck, more towards the hem:
  // 0 hangs, 90 flies straight back, 150 goes up.
  const swung = p('cape.swing');
  const drape = ([x, y], follows = 1) => {
    const v = clamp(y / 45, 0, 1);
    // Over a lying body the hem slides down to the ground.
    const lying = mix(x, (x + 18) * 0.55, p('cape.flat') * v);
    const body = onBody([lying, y]);
    if (swung === 0) return body;
    // It leaves the neck with the chest and bends little by little.
    const turnAt = (w) =>
      mix(
        chest * 0.5 + swung * follows * 0.5,
        chest * 0.15 + swung * follows,
        smooth(clamp(w * 1.3, 0, 1)),
      );
    let flying = add(neck, rotate([0, Math.min(y, 0)], chest));
    for (let i = 0; i < 8 && y > 0; i++) {
      flying = add(flying, rotate([0, y / 8], turnAt((v * (i + 0.5)) / 8)));
    }
    flying = add(flying, rotate([x * width, 0], turnAt(v)));
    const k = smooth(clamp(Math.abs(swung) / 14, 0, 1));
    return mixPoint(body, flying, k);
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
function stepChain(chain, state, anchor, liftAt, wind, dt) {
  const { axis, length, rest, spring, damping, drag } = chain;
  const count = rest.length;
  const target = rest.map(
    (angle, i) =>
      anchor.rot * chain.inherit +
      angle +
      liftAt(i) * (chain.hinge ? 1 : (i + 1) / count),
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
    if (Math.abs(state.angles[i] - target[i]) > chain.limit) {
      const side = Math.sign(state.angles[i] - target[i]);
      state.angles[i] = target[i] + side * chain.limit;
      state.speeds[i] = 0;
    }
  }
  state.nodes = nodes;
}

/** Runs the animation in small steps and keeps a sample for each frame. */
function simulate(rig, poses, name) {
  const animation = poses[name];
  const { from, rejoin = 0 } = animation;
  const first =
    from && simulate(rig, poses, from).at(poses[from].loop ? 0 : -1);
  const last = rejoin && simulate(rig, poses, 'quieto')[0];
  const read = poseReader(rig, animation);
  const { fps, duration, loop, ripple = {} } = animation;
  const total = Math.round((duration * fps) / 1000);
  const perFrame = Math.max(1, Math.round(STEPS_PER_SECOND / fps));
  const dt = 1 / (fps * perFrame);
  let warmUp = Math.ceil(REST_WARM_UP_MS / 1000 / dt);
  if (loop) warmUp = total * perFrame * LOOP_WARM_UP;
  if (first) warmUp = 0;
  // A single play shows the middle of each interval: it reacts at once.
  const offset = loop ? 0 : Math.floor(perFrame / 2);
  const follow = { ...rig.follow, ...animation.follow };
  const followers = {};
  const chains = Object.fromEntries(
    rig.chains.map(({ name: key }) => [
      key,
      first ? { angles: [...first.chains[key]] } : {},
    ]),
  );
  const cloths = Object.fromEntries(
    Object.entries(rig.cloths).map(([key, options]) => {
      const cloth = createCloth(options);
      if (first) {
        cloth.points = first.cloths[key].map((p) => [...p]);
        cloth.before = first.cloths[key].map((p) => [...p]);
      }
      return [key, cloth];
    }),
  );
  const frames = [];
  for (let step = -warmUp; step < total * perFrame; step++) {
    const ms = step * dt * 1000;
    const pose = read(ms);
    for (const [name, values] of Object.entries(follow)) {
      if (!values) continue;
      followers[name] ??= follower(values, (first?.pose ?? pose)[name]);
      pose[name] = followers[name](pose[name], dt);
    }
    // The end of an action melts into the first frame of `quieto`.
    const back = last
      ? smooth(clamp((ms - duration + rejoin) / rejoin, 0, 1))
      : 0;
    if (back > 0) {
      for (const key of Object.keys(pose)) {
        // Angles go back by the short way.
        const turns = key.endsWith('.a')
          ? 360 * Math.round((pose[key] - last.pose[key]) / 360)
          : 0;
        pose[key] = mix(pose[key], last.pose[key] + turns, back);
      }
    }
    const body = solve(rig, pose);
    const wind = [pose['wind.x'], pose['wind.y']];
    for (const chain of rig.chains) {
      const swing = (ms / duration) * 2 * Math.PI * (ripple.sway ?? 1);
      const lift = pose[`${chain.name}.lift`] ?? 0;
      // The sway starts at the root and travels to the tip, like a whip.
      const liftAt = (i) =>
        lift +
        chain.sway * pose['tail.sway'] * Math.sin(swing - i * SWAY_DELAY);
      stepChain(
        chain,
        chains[chain.name],
        body.placed[chain.name],
        liftAt,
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
        const [x, y] = body.drape(p, cloth.follows);
        return [x + lift * clamp(p[1] / 40, 0, 1) * (p[0] < 0 ? -1 : 0.6), y];
      };
      stepCloth(cloth, place, air, dt);
    }
    if (step < 0) continue;
    if (step % perFrame === offset) {
      frames.push({
        ms,
        pose,
        ...body,
        chains: Object.fromEntries(
          Object.entries(chains).map(([k, v]) => [
            k,
            v.angles.map((a, i) =>
              back ? mix(a, last.chains[k][i], back) : a,
            ),
          ]),
        ),
        cloths: Object.fromEntries(
          Object.entries(cloths).map(([k, v]) => [
            k,
            v.points.map((p, i) =>
              back ? mixPoint(p, last.cloths[k][i], back) : [...p],
            ),
          ]),
        ),
      });
    }
  }
  return frames;
}

// --- Ink on the ground ----------------------------------------------------------

/** The puddle in front of the body: it shrinks as the quill drinks it. */
function drawPool(pool, { ms, placed }) {
  const width = track(pool.width)(ms);
  if (width < 1) return '';
  const [nibX] = placed.nib;
  // Only a nib that touches the ink lifts it a little.
  const touch = smooth(clamp((placed.nib[1] + 8) / 6, 0, 1));
  const edge = [];
  for (let i = 0; i <= 160; i++) {
    const s = i / 80 - 1;
    const x = pool.at + s * width;
    const far = Math.abs(x - nibX);
    // Waves that travel towards the nib.
    const wave = Math.max(0, Math.sin(far / 5 + ms / pool.pulse)) ** 2;
    const depth = (3 + 2.4 * wave) * Math.sqrt(1 - s * s);
    const pull = 5 * touch * Math.exp(-((far / 5) ** 2)) * (1 - s * s);
    edge.push([x, 0.5 - depth - pull]);
  }
  const under = edge.map((_, i) => [
    pool.at + (1 - i / 80) * width,
    0.5 + 2.5 * Math.sin((Math.PI * i) / 160),
  ]);
  const shine = (from, to) => toPath(edge.slice(from, to), false);
  const line = `fill="none" stroke="${pool.shine}" stroke-width="1.2" stroke-linecap="round"`;
  return `<path d="${toPath([...edge, ...under], true)}" fill="${pool.fill}"/><path d="${shine(26, 46)}" ${line}/><path d="${shine(112, 128)}" ${line}/>`;
}

/** The ink that climbs the quill, from the nib to the end of the plume. */
function drawClimb(pool, { ms }, rig, onNib, onPlume) {
  const climb = track(pool.climb)(ms);
  const fade = track(pool.fade)(ms);
  if (climb < 1 || fade < 0.02) return '';
  // The plume starts 5 px above the middle of the quill.
  const at = (d) =>
    d < rig.nib + 5 ? onNib([0, rig.nib - d]) : onPlume([0, rig.nib + 5 - d]);
  const line = (from, to, width, color) => {
    const points = [];
    for (let d = from; d <= to; d += 2) points.push(onGround(at(d)));
    if (points.length < 2) return '';
    return `<path d="${toPath(points, false)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  // A drop of light goes up with the ink.
  return `<g opacity="${fmt(fade)}">${line(0, climb, 3.6, pool.fill)}${line(Math.max(2, climb - 12), climb - 3, 1.5, pool.shine)}</g>`;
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
const glow = (map, center, facing, floor) => {
  const turned = angleOf(sub(map(add(center, [0, 1])), map(center)));
  return clamp(0.42 + 0.7 * Math.cos((turned - facing) * RAD), floor, 1);
};

const isOut = ({ pose }) => pose['eye.out'] >= 0.5;
const isBehind = ({ pose }) => pose['quill.behind'] >= 0.5;

const HIDDEN = {
  out: (state) => !isOut(state),
  awake: isOut,
  behind: (state) => !isBehind(state),
  front: isBehind,
  open: ({ pose }) => pose['eye.squint'] >= 0.5 || pose['eye.open'] < 0.3,
  closed: ({ pose }) => pose['eye.squint'] >= 0.5 || pose['eye.open'] >= 0.3,
  squint: ({ pose }) => pose['eye.squint'] < 0.5,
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
  const frames = simulate(rig, poses, name);

  const mapper = (bone, state) => {
    if (rig.cloths[bone])
      return clothMapper(rig.cloths[bone], state.cloths[bone]);
    const place = state.placed[bone];
    if (chains[bone]) {
      const { axis } = chains[bone];
      const { length } = chains[bone];
      const drawn = length * (place.sy ?? 1);
      const angles = state.chains[bone];
      const nodes = [place.position];
      const parts = angles.length * 4;
      for (let i = 0; i < parts; i++) {
        const k = clamp((i + 0.5) / 4 - 0.5, 0, angles.length - 1);
        const j = Math.min(Math.floor(k), angles.length - 2);
        const turn = mix(angles[j], angles[j + 1], k - j);
        nodes.push(add(nodes[i], rotate([0, (axis * drawn) / parts], turn)));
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
      if (layer.effect === 'pool' && animation.pool) {
        body += drawPool(animation.pool, state);
      }
      if (layer.effect === 'climb' && animation.pool) {
        const [onNib, onPlume] = ['quill', 'plume'].map((b) =>
          mapper(b, state),
        );
        body += drawClimb(animation.pool, state, rig, onNib, onPlume);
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
      const shapes = parsed[piece].map(
        ({ style, lines, filled, light, floor, center }) => ({
          style:
            light === undefined
              ? style
              : `${style} opacity="${fmt(glow(map, center, light, floor))}"`,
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
    const { nib, tip, head, near_ball: near, far_ball: far } = state.placed;
    return {
      svg,
      problems,
      marks: { nib, tip, head: placer(head)([4, -18]), near, far },
    };
  });
}
