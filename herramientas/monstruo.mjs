// Poses, simulates and draws the ink monster. It has no rigid body: the shapes
// follow curves that stretch and flatten, and tinta.mjs melts them together.
// Angles: 0 is down, 90 is left (the way it faces), 180 is up, -90 is right.
import { follower, track } from './curvas.mjs';
import { InkCanvas } from './tinta.mjs';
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

const mixAll = (a, b, t) =>
  Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]));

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
    const line = sub(next, state[i - 1].p);
    next = add(state[i - 1].p, scale(line, gap / (Math.hypot(...line) || 1)));
    if (next[1] > GROUND - 5) next = [mix(before[0], next[0], 0.6), GROUND - 5];
    node.v = scale(sub(next, before), 1 / s);
    node.p = next;
  }
}

const anchorOf = (where, bones, head) =>
  ({
    nape: () => head([22, -34]),
    chin: () => head([-50, 38], true),
    back: () => bones.spine[8],
  })[where]();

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

/** Second order parts and strands: what arrives late. */
class Body {
  constructor(rig, c) {
    this.rig = rig;
    this.follow = Object.entries(rig.follow).map(([name, spec]) => [
      name,
      follower(spec, c[name]),
    ]);
    const bones = skeleton(rig, c);
    this.sway = [0, 1].map((i) =>
      follower(rig.belly.follow, bones.spine[5][i]),
    );
    this.lean = rig.books.map((book) => follower(book.follow, c['chest.rot']));
    this.values = c;
    const head = headMap(rig, c, bones);
    this.strands = rig.strands.map((strand) => {
      const anchor = anchorOf(strand.from, bones, head);
      return Array.from({ length: strand.nodes + 1 }, (_, i) => ({
        p: add(anchor, [0, (i * strand.length) / strand.nodes]),
        v: [0, 0],
      }));
    });
  }

  advance(target, dt) {
    const { rig } = this;
    const steps = Math.ceil(dt / 4);
    const from = this.values;
    for (let k = 1; k <= steps; k++) {
      const c = mixAll(from, target, k / steps);
      const h = dt / steps;
      for (const [name, step] of this.follow) c[name] = step(c[name], h / 1000);
      const bones = skeleton(rig, c);
      const middle = bones.spine[5];
      const late = this.sway.map(
        (step, i) => step(middle[i], h / 1000) - middle[i],
      );
      const books = this.lean.map(
        (step) => step(c['chest.rot'], h / 1000) - c['chest.rot'],
      );
      const head = headMap(rig, c, bones);
      rig.strands.forEach((strand, i) => {
        const anchor = anchorOf(strand.from, bones, head);
        const base =
          strand.angle + (c['head.rot'] - rig.rest['head.rot']) * strand.turn;
        hang(strand, anchor, base, this.strands[i], h);
      });
      this.now = {
        c,
        sway: late.map((v) => clamp(v, -26, 26)),
        books: books.map((v) => clamp(v, -30, 30)),
        strands: this.strands.map((nodes) => nodes.map(({ p }) => p)),
      };
    }
    this.values = target;
    return this.now;
  }
}

function mixStates(a, b, t) {
  return {
    c: mixAll(a.c, b.c, t),
    sway: a.sway.map((v, i) => mix(v, b.sway[i], t)),
    books: a.books.map((v, i) => mix(v, b.books[i], t)),
    strands: a.strands.map((nodes, i) =>
      nodes.map((p, k) => mixPoint(p, b.strands[i][k], t)),
    ),
  };
}

/**
 * Follows one animation in time. `from` continues where another one stands and
 * `to` lands on the first frame of another, so that chains do not jump.
 */
function perform(rig, poses, name, cache) {
  if (cache[name]) return cache[name];
  const pose = poses[name];
  if (!pose) throw new Error(`Unknown animation: ${name}`);
  const { duration, fps, loop, from, to } = pose;
  const list = channels(rig, pose);
  const dt = 1000 / fps;
  const count = Math.round(duration / dt);
  let body;
  let own = (ms) => sample(list, ms);
  let first;
  if (from) {
    const source = perform(rig, poses, from.animation, cache);
    const start = source.states[from.last ? source.states.length - 1 : 0];
    const target = own;
    own = (ms) =>
      mixAll(
        source.targets[from.last ? 'last' : 'first'],
        target(ms),
        from.ms === 0 ? 1 : smooth(clamp(ms / from.ms, 0, 1)),
      );
    body = new Body(rig, source.targets[from.last ? 'last' : 'first']);
    if (from.ms === 0) {
      // A sudden start: only the late parts remember where they were.
      for (let i = 0; i < 40; i++) body.advance(body.values, 16);
      body.advance(own(0), dt);
    } else {
      // The followers start at rest; the difference fades out in `ms`.
      first = start;
      for (let i = 0; i < 40; i++) body.advance(own(0), 16);
    }
  } else {
    body = new Body(rig, own(0));
    const turns = loop ? 3 * count : 40;
    for (let i = 1; i <= turns; i++) body.advance(own(loop ? i * dt : 0), dt);
  }
  const states = [];
  const base = first && body.now;
  for (let i = 0; i < count; i++) {
    const ms = i * dt;
    let state = i === 0 ? body.now : body.advance(own(ms), dt);
    if (first) {
      // Same offset as the last pose of the previous animation.
      const keep = 1 - smooth(clamp(ms / Math.max(from.ms, 90), 0, 1));
      if (keep > 0) state = shift(state, base, first, keep);
    }
    if (to) {
      const target = perform(rig, poses, to.animation, cache).states[0];
      const end = (count - 1) * dt;
      const t = smooth(clamp((ms - (end - to.ms)) / to.ms, 0, 1));
      if (t > 0) state = mixStates(state, target, t);
    }
    states.push({ ...state, ms });
  }
  const last = own((count - 1) * dt);
  cache[name] = { pose, states, targets: { first: own(0), last }, own };
  return cache[name];
}

function shift(state, base, first, k) {
  const move = (v, a, b) => v + (b - a) * k;
  return {
    c: Object.fromEntries(
      Object.keys(state.c).map((n) => [
        n,
        move(state.c[n], base.c[n], first.c[n]),
      ]),
    ),
    sway: state.sway.map((v, i) => move(v, base.sway[i], first.sway[i])),
    books: state.books.map((v, i) => move(v, base.books[i], first.books[i])),
    strands: state.strands.map((nodes, i) =>
      nodes.map((p, j) =>
        p.map((v, n) => move(v, base.strands[i][j][n], first.strands[i][j][n])),
      ),
    ),
  };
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
function hand(rig, pieces, c, side) {
  const get = (name) => c[`${side}.${name}`];
  const at = [get('x'), get('y')];
  const size = get('size');
  const flat = 1 + get('flat');
  const press = ([x, y]) => [
    at[0] + (x - at[0]) * flat,
    Math.min(y / flat, GROUND - 1),
  ];
  const rot = get('rot');
  let ink = drawn(
    pieces.palma,
    (p) => press(add(at, rotate(scale(p, size), rot))),
    WHITE,
  );
  let nibs = '';
  const { fingers, reach, gap } = rig.hand;
  for (let i = 0; i < fingers; i++) {
    const k = i - (fingers - 1) / 2;
    const long = reach[i] * size;
    const angle = rot - k * get('spread');
    const root = add(at, rotate([k * gap * size, 15 * size], rot));
    const middle = add(root, dir(angle, long * 0.5));
    const tip = add(middle, dir(angle - get('curl') * 75, long * 0.55));
    const curve = limbCurve(root, middle, tip).map((p) => {
      const [x, y] = press(p);
      return [x, Math.min(y, GROUND - 7 * size)];
    });
    ink += drawn(pieces.dedo, alongCurve(curve, 1, 50, size * 1.05), WHITE);
    const end = curve.at(-1);
    let point = angleOf(sub(end, curve.at(-3)));
    const nib = 27 * size;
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

function arm(rig, pieces, c, bones, side) {
  const from = bones.shoulders[side];
  const to = [c[`${side}.x`], c[`${side}.y`]];
  const line = sub(to, from);
  const far = Math.hypot(...line) || 1;
  const half = rig.arm.length * Math.max(1, far / (rig.arm.length * 1.94));
  const bend =
    Math.sqrt(Math.max(0, half * half - (far * far) / 4)) * c[`${side}.bend`];
  const elbow = add(
    mixPoint(from, to, 0.5),
    scale([line[1], -line[0]], bend / far),
  );
  elbow[1] = Math.min(elbow[1], GROUND - 16);
  const curve = limbCurve(from, elbow, to);
  // A longer arm is a thinner arm.
  const thick =
    c[`${side}.thick`] * Math.sqrt((2 * rig.arm.length) / (2 * half));
  return {
    ...hand(rig, pieces, c, side),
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
  const { c, sway, books, strands } = state;
  const { pose } = animation;
  const bones = skeleton(rig, c);
  const canvas = new InkCanvas(rig.size, rig.look);
  // Nothing goes under the floor: the ink spreads on it.
  const place = (body) =>
    `<clipPath id="g"><rect width="${rig.size}" height="${rig.origin[1] + 1}"/></clipPath><g clip-path="url(#g)"><g transform="translate(${rig.origin.join(' ')})">${body}</g></g>`;
  const ink = (body, options) => canvas.ink(place(body), options);
  const onPage = (p, r) => [...add(p, rig.origin), r];
  const paint = (body, inside) => canvas.paint(place(body), inside);

  const far = arm(rig, pieces, c, bones, 'far');
  const near = arm(rig, pieces, c, bones, 'near');

  // Torso: a mass on a curved spine. The belly arrives late and swells.
  const long = rig.spine.length;
  const width = c.bulk / Math.sqrt(c['body.stretch']);
  const curve = alongCurve(bones.spine, -1, long, width);
  const weight = (y) => {
    const s = (-y / long - rig.belly.at) / rig.belly.spread;
    return Math.exp(-s * s);
  };
  const torso = ([x, y]) => {
    const w = weight(y);
    const s = (-y / long - rig.belly.at) / rig.belly.swell;
    const round = clamp(1 - s * s, 0, 1) ** 0.6;
    const [px, py] = curve([
      x * (1 + c.belly * round * (x < 0 ? 1.1 : 0.45)),
      y,
    ]);
    return [px + sway[0] * w, Math.min(py + sway[1] * w * 0.8, GROUND)];
  };

  const { head: headRig } = rig;
  const head = headMap(rig, c, bones);
  const jaw = (p) => head(p, true);

  // Books and pages stuck in its back.
  let back = '';
  rig.books.forEach((book, i) => {
    // They go down into the ink one after another.
    const down = c['books.sink'] * (1 + 0.35 * i);
    const foot = add(torso([book.x * (1 - c.sink), book.y]), [0, down]);
    const angle =
      (c['hip.rot'] + c['chest.rot']) / 2 +
      book.angle +
      books[i] * book.loose +
      c['books.fan'] * book.fan;
    back += drawn(pieces[book.piece], (p) =>
      add(foot, rotate(scale(p, book.scale * c['books.size']), angle)),
    );
  });

  let legs = '';
  for (const side of [-1, 1]) {
    const hip = add(bones.spine[0], [
      side * rig.leg.hip * (1 - c.rump * 0.6),
      6 + c.rump * 30,
    ]);
    const foot = [c['feet.x'] + side * rig.leg.foot * c['feet.wide'], -12];
    const knee = add(mixPoint(hip, foot, 0.5), [side * 10 - 8, 0]);
    legs += drawn(
      pieces.pierna,
      alongCurve(limbCurve(hip, knee, foot), 1, 96, 1),
      WHITE,
    );
    legs += drawn(pieces.pie, ([x, y]) => add([foot[0], 0], [x, y]), WHITE);
  }
  // Between the legs there is always ink: a hole there would draw the eye.
  const [hx, hy] = bones.spine[0];
  legs += blob(
    [mix(hx, c['feet.x'], 0.6), Math.min(hy * 0.45, -8)],
    34,
    Math.max(-hy * 0.5, 8),
  );
  // With the haunches in the air, the rump closes the back in one curve.
  if (c.rump > 0) legs += blob(add([hx, hy], [-6, 26]), 72 * c.rump);
  const skirt = drawn(
    pieces.falda,
    ([x, y]) => [c['skirt.x'] + x * c['skirt.w'], y * c['skirt.h']],
    WHITE,
  );

  const mane = strands.map((nodes, i) =>
    drawn(pieces.mechon, alongCurve(nodes, 1, 72, rig.strands[i].width), WHITE),
  );
  // The mane grows from a thick root, so that it never leaves a hole.
  const root = blob(head([14, -42]), 24 * headRig.scale, 20 * headRig.scale);
  const maneOf = (where) =>
    mane.filter((_, i) => (rig.strands[i].from === 'chin') === where).join('');

  const points = {
    jaw: jaw([-84, 34]),
    lip: head([-104, 6]),
    belly: torso([-60, -50]),
    near_arm: add(near.elbow, [0, 10]),
    far_arm: add(far.elbow, [0, 10]),
    near_hand: add(near.at, [0, 12]),
    far_hand: add(far.at, [0, 12]),
    crown: head([-30, -40]),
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

  // A fast hand leaves its own ink behind, along the arc it has drawn.
  let trail = '';
  const steps = Math.ceil(c['far.trail'] / 3);
  for (let k = 1; k <= steps; k++) {
    const past = own(state.ms - k * 3);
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

  const mouth = `M${[
    [14, -6],
    [-60, -10],
    [-82, -2],
  ]
    .map((p) => head(p).map(fmt).join(' '))
    .join('L')}L${[
    [-90, 8],
    [-60, 18],
    [6, 16],
  ]
    .map((p) => jaw(p).map(fmt).join(' '))
    .join('L')}Z`;
  await ink(drawn(pieces.mandibula, jaw, WHITE) + maneOf(true), {});
  if (c.jaw > 3) {
    const [mx, my] = mixPoint(head([-40, 0]), jaw([-40, 14]), 0.5);
    const heat = clamp(c.throat, 0, 1);
    await paint(
      `<defs><radialGradient id="m" gradientUnits="userSpaceOnUse" cx="${fmt(mx + 14)}" cy="${fmt(my)}" r="62"><stop offset="0" stop-color="#d9ffe9" stop-opacity="${fmt(heat)}"/><stop offset="0.35" stop-color="#5fe3ae" stop-opacity="${fmt(heat)}"/><stop offset="1" stop-color="#1f6a5c" stop-opacity="0"/></radialGradient></defs><path fill="#371a3f" d="${mouth}"/><path fill="url(#m)" d="${mouth}"/>`,
    );
    await paint(drawn(pieces.dientes_arriba, head));
  }
  const neckCurve = [
    mixPoint(bones.spine[10], bones.chest, 0.5),
    mixPoint(bones.chest, bones.neck, 0.5),
    add(bones.neck, rotate([-6, -22], c['head.rot'])),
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
      root +
      maneOf(false) +
      drawn(pieces.cabeza, head, WHITE) +
      wetDrops(false),
    { shadow: 0.7 },
  );
  await paint(drawn(pieces.dientes_abajo, jaw));
  if (c.ember > 0) {
    const [ex, ey] = torso([-14, -70]);
    await paint(
      `<defs><radialGradient id="e" gradientUnits="userSpaceOnUse" cx="${fmt(ex)}" cy="${fmt(ey)}" r="${fmt(70 + 20 * c.belly)}"><stop offset="0" stop-color="#8a5fd0" stop-opacity="${fmt(0.75 * c.ember)}"/><stop offset="0.5" stop-color="#5c3f96" stop-opacity="${fmt(0.5 * c.ember)}"/><stop offset="1" stop-color="#3a2866" stop-opacity="0"/></radialGradient></defs><circle cx="${fmt(ex)}" cy="${fmt(ey)}" r="110" fill="url(#e)"/>`,
      true,
    );
  }
  if (c.letters > 0) {
    await paint(
      `<g opacity="${fmt(c.letters)}">${drawn(pieces.letras, torso)}</g>`,
      true,
    );
  }

  // Eyes: they shine, blink and go out.
  let eyes = '';
  let halo = '';
  headRig.eyes.forEach((eye, i) => {
    const open = clamp(
      c['eye.open'] *
        (i === 0 ? 1 : 1.15 - 0.15 / Math.max(c['eye.open'], 0.2)),
      0.1,
      1.3,
    );
    const at = head([eye.x, eye.y]);
    const angle = c['head.rot'] + eye.angle + c['eye.angry'] * eye.turn;
    const map = ([x, y]) =>
      add(at, rotate([x * eye.scale, y * eye.scale * open], angle));
    eyes += drawn(pieces[eye.piece], map);
    halo += `<circle cx="${fmt(at[0])}" cy="${fmt(at[1])}" r="${fmt(eye.scale * eye.halo)}" fill="url(#h)"/>`;
  });
  if (c['eye.glow'] > 0) {
    await paint(
      `<defs><radialGradient id="h"><stop offset="0" stop-color="#46c79a" stop-opacity="${fmt(0.8 * c['eye.glow'])}"/><stop offset="0.55" stop-color="#2f8f74" stop-opacity="${fmt(0.35 * c['eye.glow'])}"/><stop offset="1" stop-color="#1f6a5c" stop-opacity="0"/></radialGradient></defs>${halo}`,
      true,
    );
  }
  if (c['eye.open'] > 0.05) await paint(eyes);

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
    points: { mouth: head([-104, 12]), hand: near.at },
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
      for (const state of animation.states) {
        yield {
          exit: part !== name,
          ...(await draw(character, pieces, state, animation, animation.own)),
        };
      }
    }
  };
}
