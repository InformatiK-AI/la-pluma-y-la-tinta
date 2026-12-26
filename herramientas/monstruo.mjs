// Poses, simulates and draws the ink monster. It has no rigid body: the shapes
// follow curves that stretch and flatten, and tinta.mjs melts them together.
// Angles: 0 is down, 90 is left (the way it faces), 180 is up, -90 is right.
import { follower, track } from './curvas.mjs';
import { InkCanvas } from './tinta.mjs';
import {
  add,
  alongCurve,
  angleOf,
  chainCurve,
  clamp,
  fmt,
  limbCurve,
  mix,
  mixPoint,
  parsePiece,
  rotate,
  scale,
  smooth,
  sub,
  toPath,
} from './trazos.mjs';

const dir = (angle, length = 1) => rotate([0, length], angle);
const GROUND = 0;
const GRAVITY = 1900;

/** Every channel of an animation as a function of time. */
function channels(rig, pose) {
  const period = pose.loop ? pose.duration : undefined;
  for (const name of Object.keys(pose.tracks)) {
    if (!(name in rig.rest)) throw new Error(`Unknown channel: ${name}`);
  }
  return Object.entries(rig.rest).map(([name, value]) => [
    name,
    track(pose.tracks[name] ?? `0 ${value}`, period),
  ]);
}

const sample = (list, ms) =>
  Object.fromEntries(list.map(([name, at]) => [name, at(ms)]));

/** Applies `f` to every number of alike states, whatever their shape. */
const each = (f, a, ...rest) => {
  if (typeof a === 'number') return f(a, ...rest);
  if (Array.isArray(a))
    return a.map((v, i) => each(f, v, ...rest.map((o) => o[i])));
  return Object.fromEntries(
    Object.keys(a).map((k) => [k, each(f, a[k], ...rest.map((o) => o[k]))]),
  );
};
const blend = (a, b, t) => each((x, y) => mix(x, y, t), a, b);

/** Strain: a quick tremble of `shake` degrees in the parts that hold a pose. */
function tremble(c, ms) {
  const a = c.shake * Math.sin((ms / 88) * 2 * Math.PI);
  const b = c.shake * Math.sin((ms / 71) * 2 * Math.PI + 1);
  if (a === 0 && b === 0) return c;
  return {
    ...c,
    'chest.rot': c['chest.rot'] + a * 0.7,
    'head.rot': c['head.rot'] - b * 1.3,
    'far.rot': c['far.rot'] + b * 1.6,
    'far.x': c['far.x'] + a * 1.6,
    'far.y': c['far.y'] + b * 1.2,
    'books.fan': c['books.fan'] + b * 2,
  };
}

/** Where the bones are. Everything else hangs from this. */
function skeleton(rig, c) {
  const pelvis = [c['pelvis.x'], c['pelvis.y']];
  const length = rig.spine.length * c['body.stretch'];
  const spine = [pelvis];
  for (let i = 0; i < 12; i++) {
    const angle = mix(c['hip.rot'], c['chest.rot'], smooth((i + 0.5) / 12));
    spine.push(add(spine[i], dir(180 + angle, length / 12)));
  }
  const chest = spine.at(-1);
  const chestAngle = c['chest.rot'];
  const neck = add(chest, dir(180 + c['neck.rot'], c['neck.length']));
  const on = ([x, y]) => add(chest, rotate([x, y], chestAngle));
  return {
    spine,
    length,
    chest,
    neck,
    shoulders: { near: on(rig.arm.near), far: on(rig.arm.far) },
  };
}

/** Points of a hanging strand, moved by its own weight (Verlet). */
function hang(strand, anchor, angle, state, dt) {
  const gap = strand.length / strand.nodes;
  const s = dt / 1000;
  state[0] = { p: anchor, v: [0, 0] };
  for (let i = 1; i <= strand.nodes; i++) {
    const node = state[i];
    const rest = add(state[i - 1].p, dir(angle * strand.hold ** i, gap));
    const pull = scale(sub(rest, node.p), strand.stiff);
    const force = add(pull, [0, GRAVITY * 0.4]);
    node.v = scale(add(node.v, scale(force, s)), Math.exp(-strand.drag * s));
    const before = node.p;
    let next = add(node.p, scale(node.v, s));
    let line = sub(next, state[i - 1].p);
    if (strand.limit) {
      // It never stands on end: it would look like a horn.
      const own = angle * strand.hold ** i;
      const off = ((angleOf(line) - own + 540) % 360) - 180;
      line = dir(own + clamp(off, -strand.limit, strand.limit));
    }
    next = add(state[i - 1].p, scale(line, gap / (Math.hypot(...line) || 1)));
    if (next[1] > GROUND - 5) next = [mix(before[0], next[0], 0.6), GROUND - 5];
    node.v = scale(sub(next, before), 1 / s);
    node.p = next;
  }
}

const anchorOf = (where, head, { spine }) =>
  ({
    chin: () => head([-62, 54], true),
    lip: () => head([-98, 32], true),
    waist: () => add(spine[3], [-14, 0]),
    rib: () => add(spine[6], [-20, 8]),
  })[where]();
const isRag = ({ from }) => ['waist', 'rib'].includes(from);

function headMap(rig, c, bones) {
  const k = c['head.squash'] * rig.head.scale;
  return (point, jaw = false) => {
    const local = jaw ? rotate(point, -c.jaw) : point;
    return add(
      bones.neck,
      rotate(
        [local[0] * k, (local[1] * rig.head.scale) / c['head.squash']],
        c['head.rot'],
      ),
    );
  };
}

/** How far a point has fallen behind, with a limit. */
const behind = (list, point, seconds, limit) => {
  const late = list.map((step, i) => step(point[i], seconds) - point[i]);
  const k = Math.min(1, limit / (Math.hypot(...late) || 1));
  return scale(late, k);
};
const pair = (spec, point) => point.map((v) => follower(spec, v));
const bookNode = (rig, book) =>
  clamp(Math.round((-book.y / rig.spine.length) * 12), 0, 12);
const bookAngle = (c, book) =>
  Math.min(
    (c['hip.rot'] + c['chest.rot']) / 2 +
      book.angle +
      c['books.fan'] * book.fan,
    104,
  );
const handOf = (c, side) => [c[`${side}.x`], c[`${side}.y`]];

/** Second order parts and strands: what arrives late. */
class Body {
  constructor(rig, c) {
    this.rig = rig;
    this.follow = Object.entries(rig.follow).map(([name, spec]) => [
      name,
      follower(spec, c[name]),
    ]);
    const bones = skeleton(rig, c);
    this.flesh = rig.flesh.map(({ at, follow }) =>
      pair(follow, bones.spine[at]),
    );
    this.books = rig.books.map((book) =>
      pair(book.follow, bones.spine[bookNode(rig, book)]),
    );
    this.hands = {
      near: pair(rig.hand.follow, handOf(c, 'near')),
      far: pair(rig.hand.follow, handOf(c, 'far')),
    };
    // The quills of the nape swing after the head.
    this.crest = follower(rig.head.crest, c['head.rot']);
    this.values = c;
    const head = headMap(rig, c, bones);
    this.strands = rig.strands.map((strand) => {
      const anchor = anchorOf(strand.from, head, bones);
      return Array.from({ length: strand.nodes + 1 }, (_, i) => ({
        p: add(anchor, [0, (i * strand.length) / strand.nodes]),
        v: [0, 0],
      }));
    });
  }

  /** `ms` only sets the phase of the ripples that run up the ink. */
  advance(target, dt, ms = 0) {
    const { rig } = this;
    const steps = Math.ceil(dt / 4);
    const from = this.values;
    const turn = ((2 * Math.PI) / rig.ripple.period) * ms;
    for (let k = 1; k <= steps; k++) {
      const c = blend(from, target, k / steps);
      const h = dt / steps;
      const s = h / 1000;
      for (const [name, step] of this.follow) c[name] = step(c[name], s);
      const bones = skeleton(rig, c);
      const flesh = this.flesh.map((list, i) =>
        behind(list, bones.spine[rig.flesh[i].at], s, 26),
      );
      // A book is held by its foot: when the back moves, its tip stays behind.
      const books = this.books.map((list, i) => {
        const book = rig.books[i];
        const late = behind(list, bones.spine[bookNode(rig, book)], s, 40);
        const [side, along] = rotate(late, -bookAngle(c, book));
        return [clamp(side * book.loose, -20, 20), clamp(-along * 0.35, -5, 9)];
      });
      const hands = {};
      for (const side of ['near', 'far']) {
        hands[side] = behind(this.hands[side], handOf(c, side), s, 46);
      }
      const head = headMap(rig, c, bones);
      rig.strands.forEach((strand, i) => {
        const anchor = anchorOf(strand.from, head, bones);
        const base =
          strand.angle + (c['head.rot'] - rig.rest['head.rot']) * strand.turn;
        hang(strand, anchor, base, this.strands[i], h);
      });
      const crest = clamp(
        this.crest(c['head.rot'], s) - c['head.rot'],
        -22,
        22,
      );
      this.now = {
        c,
        crest,
        flesh,
        books,
        hands,
        ripple: [c.ripple * Math.cos(turn), c.ripple * Math.sin(turn)],
        strands: this.strands.map((nodes) => nodes.map(({ p }) => p)),
      };
    }
    this.values = target;
    return this.now;
  }
}

export const frameCount = ({ frames, duration, fps }) =>
  frames ?? Math.round((duration * fps) / 1000);

/**
 * Follows one animation in time. `from` continues where another one stands and
 * `to` lands on the first frame of another, so that chains do not jump.
 */
function perform(rig, poses, name, cache) {
  if (cache[name]) return cache[name];
  const pose = poses[name];
  if (!pose) throw new Error(`Unknown animation: ${name}`);
  const { duration, loop, from, to } = pose;
  const list = channels(rig, pose);
  const count = frameCount(pose);
  const dt = duration / count;
  // What starts where another animation ends shows a moved first frame, and
  // what leads to another one stops a frame before it: no frame is held twice.
  const lead = from ? dt : 0;
  let body;
  let own = (ms) => tremble(sample(list, ms), ms);
  let first;
  if (from) {
    const source = perform(rig, poses, from.animation, cache);
    const start = source.states[from.last ? source.states.length - 1 : 0];
    const before = source.targets[from.last ? 'last' : 'first'];
    const target = own;
    own = (ms) =>
      from.ms === 0
        ? target(ms)
        : blend(before, target(ms), smooth(clamp(ms / from.ms, 0, 1)));
    body = new Body(rig, before);
    if (from.ms === 0) {
      // A sudden start: only the late parts remember where they were.
      for (let i = 0; i < 40; i++) body.advance(body.values, 16);
    } else {
      // The followers start at rest; the difference fades out below.
      first = start;
      for (let i = 0; i < 40; i++) body.advance(own(0), 16);
    }
  } else {
    body = new Body(rig, own(0));
    const turns = loop ? 3 * count : 40;
    for (let i = 1; i <= turns; i++) {
      body.advance(own(loop ? i * dt : 0), dt, loop ? i * dt : 0);
    }
  }
  const states = [];
  const base = first && body.now;
  for (let i = 0; i < count; i++) {
    const ms = i * dt + lead;
    let state = ms === 0 ? body.now : body.advance(own(ms), dt, ms);
    if (first) {
      // Same offset as the last pose of the previous animation.
      const keep = 1 - smooth(clamp(ms / Math.max(from.ms, 90), 0, 1));
      if (keep > 0) {
        state = each((v, a, b) => v + (b - a) * keep, state, base, first);
      }
    }
    if (to) {
      const target = perform(rig, poses, to.animation, cache).states[0];
      const end = count * dt + lead;
      const t = smooth(clamp((ms - (end - to.ms)) / to.ms, 0, 1));
      if (t > 0) state = blend(state, target, t);
    }
    states.push({ ...state, ms });
  }
  const last = own((count - 1) * dt + lead);
  cache[name] = { pose, states, targets: { first: own(0), last }, own };
  return cache[name];
}

// ---------------------------------------------------------------- drawing

const drawn = (piece, map, all) =>
  piece
    .map(({ style, filled, lines }) => {
      const d = lines
        .map((line) =>
          toPath(
            line.map((p) => map(p)),
            filled,
          ),
        )
        .join('');
      return `<path ${all ?? style} d="${d}"/>`;
    })
    .join('');

const WHITE = 'fill="#fff"';
const blob = ([x, y], rx, ry = rx) =>
  `<ellipse ${WHITE} cx="${fmt(x)}" cy="${fmt(y)}" rx="${fmt(rx)}" ry="${fmt(ry)}"/>`;

/** The hand of one arm: palm, fingers and nibs. */
function hand(rig, pieces, c, side, late) {
  const get = (name) => c[`${side}.${name}`];
  const at = [get('x'), get('y')];
  const size = get('size');
  const flat = 1 + get('flat');
  const press = ([x, y]) => [
    at[0] + (x - at[0]) * flat,
    Math.min(y / flat, GROUND - 1),
  ];
  const rot = get('rot');
  // The air drags the fingers: they point back to where the hand comes from.
  const drag = clamp(-rotate(late, -rot)[0] * rig.hand.drag, -42, 42);
  let ink = drawn(
    pieces.palma,
    (p) => press(add(at, rotate(scale(p, size), rot))),
    WHITE,
  );
  let nibs = '';
  // A hand that holds the body stands on the points of its claws.
  const stand = get('stand');
  const lift = mix(6, 28, stand) * size;
  const { fingers, reach, gap } = rig.hand;
  for (let i = 0; i < fingers; i++) {
    const k = i - (fingers - 1) / 2;
    const long = reach[i] * size;
    const angle = rot - k * get('spread') + drag * 0.5;
    const root = add(at, rotate([k * gap * size, 13 * size], rot));
    let middle = add(root, dir(angle, long * 0.5));
    let tip = add(middle, dir(angle - get('curl') * 75 + drag, long * 0.55));
    if (stand > 0) {
      const foot = [at[0] + (k * 21 - 20) * size, GROUND - lift];
      const knuckle = [
        mix(at[0], foot[0], 1.15) + k * 7,
        at[1] + 4 - (i % 2) * 5,
      ];
      middle = mixPoint(middle, knuckle, stand);
      tip = mixPoint(tip, foot, stand);
    }
    const curve = limbCurve(root, middle, tip).map((p) => {
      const [x, y] = press(p);
      return [x, Math.min(y, GROUND - lift)];
    });
    ink += drawn(pieces.dedo, alongCurve(curve, 1, 50, size), WHITE);
    const end = curve.at(-1);
    let point = angleOf(sub(end, curve.at(-3)));
    if (stand > 0) {
      const own = ((point + 540) % 360) - 180;
      point = mix(own, 24 - k * 13 - (get('curl') - 0.7) * 60, stand);
    }
    const nib = 38 * size;
    const room = GROUND - end[1];
    if (nib * Math.cos((point * Math.PI) / 180) > room) {
      const limit = (Math.acos(clamp(room / nib, -1, 1)) * 180) / Math.PI;
      point = point % 360 >= 0 ? limit : -limit;
    }
    nibs += drawn(pieces.garra, (p) =>
      add(end, rotate(scale(p, size * 0.82), point)),
    );
  }
  return { ink, nibs, at };
}

function arm(rig, pieces, c, bones, side, late) {
  const from = bones.shoulders[side];
  const to = [c[`${side}.x`], c[`${side}.y`]];
  const line = sub(to, from);
  const far = Math.hypot(...line) || 1;
  const half = rig.arm.length * Math.max(1, far / (rig.arm.length * 1.94));
  const bend =
    Math.sqrt(Math.max(0, half * half - (far * far) / 4)) * c[`${side}.bend`];
  const elbow = add(
    mixPoint(from, to, 0.5),
    add(scale([line[1], -line[0]], bend / far), scale(late, 0.5)),
  );
  elbow[1] = Math.min(elbow[1], GROUND - 16);
  const curve = chainCurve([from, elbow, to], 0.16);
  // A longer arm is a thinner arm.
  const thick =
    c[`${side}.thick`] * Math.sqrt((2 * rig.arm.length) / (2 * half));
  return {
    ...hand(rig, pieces, c, side, late),
    limb: drawn(pieces.brazo, alongCurve(curve, 1, 92, thick), WHITE),
    from,
    elbow,
  };
}

/** Drops that grow, hang, break off and hit the ground. */
function drips(list, state, points, period) {
  let ink = '';
  for (const { from, at, hang: hold, size } of list) {
    let age = state.ms - at;
    if (period) age = ((age % period) + period) % period;
    if (age < 0) continue;
    const top = points[from];
    if (!top) throw new Error(`Unknown drip point: ${from}`);
    if (age < hold) {
      const t = smooth(age / hold);
      const long = t * size * 3.4;
      const r = size * (0.45 + 0.55 * t);
      ink += `<path ${WHITE} d="M${fmt(top[0] - size)} ${fmt(top[1] - 6)}L${fmt(top[0] - r * 0.6)} ${fmt(top[1] + long)}L${fmt(top[0] + r * 0.6)} ${fmt(top[1] + long)}L${fmt(top[0] + size)} ${fmt(top[1] - 6)}Z"/>`;
      ink += blob([top[0], top[1] + long], r);
      continue;
    }
    const s = (age - hold) / 1000;
    const y = top[1] + size * 3.4 + (GRAVITY * s * s) / 2;
    if (y < GROUND - size) {
      const pull = clamp(s * 5, 0, 0.6);
      ink += blob([top[0], y], size * (1 - pull * 0.3), size * (1 + pull));
    } else {
      const hit = Math.sqrt(
        (2 * (GROUND - size - top[1] - size * 3.4)) / GRAVITY,
      );
      const t = (s - hit) / 0.22;
      if (t < 1)
        ink += blob(
          [top[0], GROUND],
          size * (1.4 + 2 * t),
          size * 0.9 * (1 - t),
        );
    }
  }
  return ink;
}

async function draw(character, pieces, state, animation, own) {
  const { rig } = character;
  const { c, crest, flesh, books, hands, ripple, strands } = state;
  const { pose } = animation;
  const bones = skeleton(rig, c);
  const canvas = new InkCanvas(rig.size, rig.look);
  // Nothing goes under the floor: the ink spreads on it.
  const place = (body) =>
    `<clipPath id="g"><rect width="${rig.size}" height="${rig.origin[1] + 1}"/></clipPath><g clip-path="url(#g)"><g transform="translate(${rig.origin.join(' ')})">${body}</g></g>`;
  const ink = (body, options) => canvas.ink(place(body), options);
  const onPage = (p, r) => [...add(p, rig.origin), r];
  const paint = (body, inside) => canvas.paint(place(body), inside);

  const far = arm(rig, pieces, c, bones, 'far', hands.far);
  const near = arm(rig, pieces, c, bones, 'near', hands.near);

  // Torso: a mass on a curved spine. The belly arrives late and swells.
  const long = rig.spine.length;
  const width = c.bulk / Math.sqrt(c['body.stretch']);
  const curve = alongCurve(bones.spine, -1, long, width);
  // Ripples run up the ink, on both sides of the body.
  const wave = (along) => {
    const a = (along / rig.ripple.length) * 2 * Math.PI;
    return Math.sin(a) * ripple[0] - Math.cos(a) * ripple[1];
  };
  /** How late the flesh is at a height of the spine, from 0 to 1. */
  const lag = (at) => {
    const last = rig.flesh.length - 1;
    const f = clamp(at, 0, 1) * last;
    const i = Math.min(Math.floor(f), last - 1);
    return mixPoint(flesh[i], flesh[i + 1], smooth(f - i));
  };
  const torso = ([x, y]) => {
    const s = (-y / long - rig.belly.at) / rig.belly.swell;
    const round = clamp(1 - s * s, 0, 1) ** 0.6;
    const rise = clamp(-y / 60, 0, 1);
    const [px, py] = curve([
      x * (1 + c.belly * round * 0.2) -
        c.belly * round * rig.belly.size * clamp(-x / 24, 0, 1) +
        wave(-y) * rise * clamp(x / 60, -1, 1),
      y,
    ]);
    const [lx, ly] = lag(-y / long);
    // The belly hangs more loosely than the back.
    const loose = 0.85 - 0.45 * clamp(x / 80, -1, 1);
    return [px + lx * loose, Math.min(py + ly * loose, GROUND)];
  };

  const { head: headRig } = rig;
  const head = headMap(rig, c, bones);
  const jaw = (p) => head(p, true);

  // Books and pages stuck in its back.
  let back = '';
  rig.books.forEach((book, i) => {
    // They go down into the ink one after another.
    const down = c['books.sink'] * (1 + 0.35 * i);
    const [swing, slide] = books[i];
    const angle = bookAngle(c, book) + swing;
    const foot = add(
      add(torso([book.x * (1 - c.sink), book.y]), [0, down]),
      dir(180 + angle, slide),
    );
    back += drawn(pieces[book.piece], (p) =>
      add(foot, rotate(scale(p, book.scale * c['books.size']), angle)),
    );
  });

  // Hind legs of a hunting animal: knee forward, heel in the air.
  let legs = '';
  const firm = clamp(c.bulk * 1.15, 0, 1);
  for (const side of [-1, 1]) {
    const hip = add(bones.spine[0], [
      side * rig.leg.hip * (1 - c.rump * 0.4),
      -4 + c.rump * 8,
    ]);
    const foot = [c['feet.x'] + side * rig.leg.foot * c['feet.wide'], -6];
    const high = foot[1] - hip[1];
    const heel = add(foot, [clamp(high * 0.28, 12, 34), -high * 0.4]);
    const thigh = sub(heel, hip);
    const room = rig.leg.thigh ** 2 - (thigh[0] ** 2 + thigh[1] ** 2) / 4;
    const knee = add(mixPoint(hip, heel, 0.5), [
      -Math.sqrt(Math.max(room, 100)),
      0,
    ]);
    knee[1] = Math.min(knee[1], GROUND - 14);
    legs += drawn(
      pieces.pierna,
      alongCurve(chainCurve([hip, knee, heel, foot], 0.2), 1, 150, firm),
      WHITE,
    );
    legs += drawn(pieces.pie, ([x, y]) => [foot[0] + x, y], WHITE);
  }
  const [hx, hy] = bones.spine[0];
  // With the haunches in the air, the rump closes the back in one curve.
  if (c.rump > 0) legs += blob(add([hx, hy], [-4, 8]), 46 * c.rump);
  const skirt = drawn(
    pieces.falda,
    ([x, y]) => [
      c['skirt.x'] + x * c['skirt.w'] - (y / 34) * flesh[0][0],
      y * c['skirt.h'] * (1 + wave(x) * 0.035),
    ],
    WHITE,
  );

  // Threads of drool under the jaw and torn rags of ink under the body.
  const hung = (rags) =>
    strands
      .map((nodes, i) => {
        const strand = rig.strands[i];
        return isRag(strand) === rags
          ? drawn(
              pieces[rags ? 'jiron' : 'mechon'],
              alongCurve(nodes, 1, 72, strand.width),
              WHITE,
            )
          : '';
      })
      .join('');

  const points = {
    jaw: jaw([-62, 56]),
    lip: head([-130, 20]),
    belly: torso([-50, -90]),
    near_arm: add(near.elbow, [0, 10]),
    far_arm: add(far.elbow, [0, 10]),
    near_hand: add(near.at, [0, 12]),
    far_hand: add(far.at, [0, 12]),
    crown: head([-30, -50]),
  };
  // The drops of the far arm belong behind the body, like the arm itself.
  const wetDrops = (behind) =>
    drips(
      (pose.drips ?? []).filter(
        ({ from }) => from.startsWith('far') === behind,
      ),
      state,
      points,
      pose.loop && pose.duration,
    );

  // Bubbles swell on the back of the dying ink and burst.
  let bubbles = '';
  for (const { x, y, at, hold, size } of pose.bubbles ?? []) {
    const t = (state.ms - at) / hold;
    if (t <= 0) continue;
    const [bx, by] = torso([x, y]);
    if (t < 1) {
      const r = size * smooth(Math.min(t * 1.2, 1));
      bubbles += blob([bx, by - r * 0.45], r, r * (1 + 0.15 * t));
      continue;
    }
    const s = (state.ms - at - hold) / 1000;
    for (const [vx, vy, k] of [
      [-120, -250, 0.3],
      [20, -330, 0.36],
      [130, -230, 0.26],
    ]) {
      const drop = [bx + vx * s, by - size + vy * s + (GRAVITY * s * s) / 2];
      if (drop[1] < by) bubbles += blob(drop, size * k);
    }
  }

  // A fast hand leaves its own ink behind, along the arc it has drawn.
  let trail = '';
  const steps = Math.ceil(c['far.trail'] / 1.5);
  for (let k = 1; k <= steps; k++) {
    const past = own(state.ms - k * 1.5);
    const r = 34 * past['far.size'] * (1 - (0.8 * k) / steps);
    trail += blob([past['far.x'], Math.min(past['far.y'], -r)], r);
  }

  // --- from back to front
  if (c['splash.h'] > 0.02) {
    // Behind the hand that hits: the ink opens to both sides of it.
    await ink(
      drawn(
        pieces.corona,
        ([x, y]) => [c['splash.x'] + x * c['splash.w'], y * c['splash.h'] + 4],
        WHITE,
      ),
    );
  }
  if (c['far.size'] > 0.05) {
    await ink(far.limb + far.ink + trail + wetDrops(true), {
      dim: 0.85,
    });
    await paint(far.nibs);
  }
  if (c['books.size'] > 0) await paint(back);

  await paint(
    drawn(pieces.cresta, (p) =>
      head(add(rotate(sub(p, [8, -40]), crest - c.bristle * 14), [8, -46])),
    ),
  );
  // Its darkness draws back from the front teeth as the jaws open.
  const gape = clamp(c.jaw / 34, 0, 1);
  const front = mix(-116, -78, gape);
  const at = (p, map = head) => map(p).map(fmt).join(' ');
  const hollow = at(mixPoint([-90, 12], [-30, 8], gape), (p) =>
    mixPoint(head(p), jaw(p), 0.5),
  );
  const mouth = `M${at([2, 6])}L${at([-14, -14])}L${at([-60, 0])}L${at([front, 4])}Q${hollow} ${at([front + 4, 24], jaw)}L${at([-40, 20], jaw)}L${at([6, 14], jaw)}Z`;
  await ink(drawn(pieces.mandibula, jaw, WHITE) + hung(false), {});
  const [mx, my] = mixPoint(head([-40, 0]), jaw([-40, 14]), 0.5);
  const heat = clamp(c.throat, 0, 1);
  await paint(
    `<defs><radialGradient id="m" gradientUnits="userSpaceOnUse" cx="${fmt(mx + 14)}" cy="${fmt(my)}" r="70"><stop offset="0" stop-color="#f1ffd8" stop-opacity="${fmt(heat)}"/><stop offset="0.3" stop-color="#a5dc6e" stop-opacity="${fmt(heat * 0.9)}"/><stop offset="1" stop-color="#2f4a2c" stop-opacity="0"/></radialGradient></defs><path fill="#07060a" d="${mouth}"/><path fill="url(#m)" d="${mouth}"/>`,
  );
  // Threads that stretch between the teeth when the jaws part.
  let threads = '';
  for (const { up, down, snap } of headRig.threads) {
    if (c.jaw < 7 || c.jaw > snap) continue;
    const [a, b] = [head(up), jaw(down)];
    const sag = 10 * (1 - c.jaw / snap);
    const thick = 3.4 - 2 * (c.jaw / snap);
    threads += `<path fill="none" stroke="#5f6d66" stroke-width="${fmt(thick)}" d="M${a.map(fmt).join(' ')}Q${fmt((a[0] + b[0]) / 2 + 3)} ${fmt((a[1] + b[1]) / 2 + sag)} ${b.map(fmt).join(' ')}"/>`;
  }
  if (threads) await paint(threads);
  await paint(drawn(pieces.dientes_arriba, head));
  const neckCurve = [
    mixPoint(bones.spine[10], bones.chest, 0.5),
    mixPoint(bones.chest, bones.neck, 0.5),
    add(bones.neck, rotate([8, -18], c['head.rot'])),
  ];
  const neck = drawn(
    pieces.cuello,
    alongCurve(neckCurve, 1, 60, c.throat_width),
    WHITE,
  );
  await ink(
    skirt +
      legs +
      drawn(pieces.torso, torso, WHITE) +
      neck +
      hung(true) +
      drawn(pieces.cabeza, head, WHITE) +
      bubbles +
      wetDrops(false),
    { shadow: 0.7 },
  );
  await paint(drawn(pieces.dientes_abajo, jaw));
  await paint(drawn(pieces.costillas, torso), true);
  if (c.ember > 0) {
    const [ex, ey] = torso([-14, -70]);
    await paint(
      `<defs><radialGradient id="e" gradientUnits="userSpaceOnUse" cx="${fmt(ex)}" cy="${fmt(ey)}" r="${fmt(70 + 20 * c.belly)}"><stop offset="0" stop-color="#a5dc6e" stop-opacity="${fmt(0.75 * c.ember)}"/><stop offset="0.5" stop-color="#4f7a45" stop-opacity="${fmt(0.5 * c.ember)}"/><stop offset="1" stop-color="#22331f" stop-opacity="0"/></radialGradient></defs><circle cx="${fmt(ex)}" cy="${fmt(ey)}" r="110" fill="url(#e)"/>`,
      true,
    );
  }
  // Eyes: they shine, blink and go out.
  let eyes = '';
  let halo = '';
  const look = (piece, at, open, size, angle, light) => {
    const map = ([x, y]) => add(at, rotate([x * size, y * size * open], angle));
    eyes += drawn(pieces[piece], map);
    if (light > 0)
      halo += `<circle cx="${fmt(at[0])}" cy="${fmt(at[1])}" r="${fmt(size * light)}" fill="url(#h)"/>`;
  };
  headRig.eyes.forEach((eye, i) => {
    const wide = c['eye.open'];
    const open = i === 0 ? wide : wide * 1.2 - 0.2;
    if (open < 0.06) return;
    look(
      i === 0 ? 'ojo' : 'punto',
      head([eye.x, eye.y]),
      Math.min(open, 1.5),
      eye.scale,
      c['head.rot'] + eye.angle - c['eye.angry'],
      eye.halo,
    );
  });
  // More eyes hide in the body. They open one after another.
  rig.watchers.forEach((eye, i) => {
    const open = clamp(c.watch * (1 + 0.35 * i) - 0.35 * i, 0, 1);
    if (open < 0.1 || c['eye.glow'] < 0.1) return;
    const at = torso([eye.x, eye.y]);
    look('punto', at, open, eye.scale, c['chest.rot'] * 0.5 + eye.angle, 0);
  });
  if (c['eye.glow'] > 0) {
    await paint(
      `<defs><radialGradient id="h"><stop offset="0" stop-color="#8cc65f" stop-opacity="${fmt(0.8 * c['eye.glow'])}"/><stop offset="0.55" stop-color="#4f7a45" stop-opacity="${fmt(0.35 * c['eye.glow'])}"/><stop offset="1" stop-color="#22331f" stop-opacity="0"/></radialGradient></defs>${halo}`,
      true,
    );
  }
  if (eyes) await paint(eyes);

  // Near arm.
  if (c['near.size'] > 0.05) {
    await ink(near.limb + near.ink, {
      joint: onPage(near.from, 44),
      shadow: 0.7,
    });
    await paint(near.nibs);
  }
  return {
    pixels: canvas.bytes(),
    points: { mouth: head([-116, 24]), hand: near.at },
  };
}

/**
 * Gives a function that draws the frames of one animation, in order. Those of
 * its way out (`exit` in poses.json) come last.
 */
export function buildMonster(character) {
  const { rig, poses, pieces: sources } = character;
  const pieces = {};
  Object.keys(sources)
    .sort()
    .forEach((name, i) => {
      pieces[name] = parsePiece(
        sources[name],
        400 + i * 17,
        rig.rough[name] ?? 0,
      );
    });
  const cache = {};
  const all = { ...poses };
  for (const [name, pose] of Object.entries(poses)) {
    if (pose.exit) all[`${name}/exit`] = pose.exit;
  }
  return async function* frames(name) {
    for (const part of [name, `${name}/exit`]) {
      if (!all[part]) continue;
      const animation = perform(rig, all, part, cache);
      // Where it hardly moves, a drawing may stay for two frames.
      const { twos = [] } = animation.pose;
      let run = 0;
      let last;
      for (const state of animation.states) {
        const slow = twos.some(([a, b]) => state.ms >= a && state.ms < b);
        run = slow ? run + 1 : 0;
        const hold = run > 0 && run % 2 === 0;
        last = hold
          ? { ...last, hold }
          : {
              exit: part !== name,
              ...(await draw(
                character,
                pieces,
                state,
                animation,
                animation.own,
              )),
            };
        yield last;
      }
    }
  };
}
