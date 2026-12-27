// Books, bookcases and the pen that draws them, as SVG text. Everything comes
// from a seed, so the same call always gives the same drawing.
export const INK = '#171410';

const channels = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

/** `share` 0 gives the first colour and 1 the second. */
export const mix = (a, b, share) => {
  const [from, to] = [channels(a), channels(b)];
  const parts = from.map((n, i) => Math.round(n + (to[i] - n) * share));
  return `#${parts.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
};

const n = (value) => Math.round(value * 10) / 10;

/** A hand that never draws a perfectly straight line. */
export class Pen {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  between(low, high) {
    return low + (high - low) * this.next();
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  chance(share) {
    return this.next() < share;
  }

  /** Path through the points with small bumps in every side. */
  path(points, bump = 1.2, { step = 16, closed = true } = {}) {
    const out = [];
    const last = closed ? points.length : points.length - 1;
    for (let i = 0; i < last; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const parts = Math.max(1, Math.round(length / step));
      for (let k = 0; k < parts; k++) {
        const s = k / parts;
        const off = k === 0 ? 0 : this.between(-bump, bump);
        out.push([
          ax + (bx - ax) * s - ((by - ay) / length) * off,
          ay + (by - ay) * s + ((bx - ax) / length) * off,
        ]);
      }
    }
    if (!closed) out.push(points.at(-1));
    const text = out.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
    return `M${text}${closed ? 'Z' : ''}`;
  }

  shape(points, fill, { bump, step, line = 0, ink = INK, opacity = 1 } = {}) {
    const stroke = line
      ? ` stroke="${ink}" stroke-width="${line}" stroke-linejoin="round"`
      : '';
    return `<path d="${this.path(points, bump, { step })}" fill="${fill}" opacity="${opacity}"${stroke}/>`;
  }

  box(x, y, w, h, fill, options) {
    const points = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
    return this.shape(points, fill, options);
  }

  line(points, color, width, { bump = 0.8, step, opacity = 1 } = {}) {
    const d = this.path(points, bump, { step, closed: false });
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  }
}

/** Tired leathers: no red, gold or blue, which mean something in the game. */
const COVERS = [
  '#5b4636',
  '#493a2d',
  '#4b5139',
  '#4c4650',
  '#8d8268',
  '#46524a',
  '#786749',
  '#3a332b',
  '#65604c',
  '#5a5148',
];
const PAGES = '#b9ad8c';

const turned = (angle, x, y, body) =>
  `<g transform="rotate(${n(angle)} ${n(x)} ${n(y)})">${body}</g>`;

/** An upright book seen by its spine, standing on `base`. */
export function book(pen, x, base, w, h) {
  const color = pen.pick(COVERS);
  const dark = mix(color, INK, 0.5);
  const light = mix(color, '#d9cfae', 0.35);
  const top = base - h;
  let out = pen.box(x, top, w, h, color, { bump: 0.7, line: 1.6 });
  out += pen.box(x + 1, top + 1, w * 0.26, h - 2, dark, { bump: 0.5 });
  out += pen.line(
    [
      [x + w - w * 0.24, top + 4],
      [x + w - w * 0.24, base - 4],
    ],
    light,
    Math.max(1, w * 0.1),
    { opacity: 0.7 },
  );
  const bands = pen.pick([0, 2, 3, 4]);
  for (let i = 1; i <= bands; i++) {
    const y = top + (h * i) / (bands + 1);
    out += pen.line(
      [
        [x + 1, y],
        [x + w - 1, y],
      ],
      dark,
      2.6,
    );
    out += pen.line(
      [
        [x + w * 0.35, y - 2],
        [x + w - 2, y - 2],
      ],
      light,
      1,
      { opacity: 0.8 },
    );
  }
  if (w > 13 && pen.chance(0.55)) {
    const y = top + h * pen.between(0.14, 0.24);
    const plate = pen.chance(0.5) ? PAGES : dark;
    out += pen.box(x + w * 0.2, y, w * 0.62, h * 0.17, plate, { bump: 0.5 });
    for (const row of [0.05, 0.1]) {
      out += pen.line(
        [
          [x + w * 0.32, y + h * row],
          [x + w * 0.7, y + h * row],
        ],
        plate === PAGES ? dark : light,
        1,
      );
    }
  }
  // The head of the spine is worn into a curve.
  out += `<path d="M${n(x + 1)} ${n(top + 1)}q${n(w / 2)} 5 ${n(w - 2)} 0z" fill="${INK}"/>`;
  return out;
}

/** A closed book lying down, with its pages in sight. */
export function lyingBook(
  pen,
  x,
  base,
  w,
  h,
  color = pen.pick(COVERS),
  shade = 0.25,
) {
  const top = base - h;
  const cover = Math.max(2.5, h * 0.16);
  const dark = mix(color, INK, 0.45);
  let out = pen.box(x + 3, top + 1, w - 7, h - 2, mix(PAGES, INK, shade), {
    bump: 0.5,
    line: 1.4,
  });
  for (let y = top + cover + 2; y < base - cover - 1; y += 3) {
    out += pen.line(
      [
        [x + h * 0.6, y],
        [x + w - 5, y],
      ],
      mix(PAGES, INK, shade + 0.3),
      0.9,
      { opacity: 0.8 },
    );
  }
  const spine = [
    [x + h * 0.5, top],
    [x + 3, top + h * 0.15],
    [x, top + h * 0.5],
    [x + 3, base - h * 0.15],
    [x + h * 0.5, base],
  ];
  out += pen.shape(spine, dark, { bump: 0.4, line: 1.6 });
  for (const y of [top, base - cover]) {
    out += pen.box(x + h * 0.3, y, w - h * 0.3, cover, color, {
      bump: 0.6,
      line: 1.6,
    });
  }
  return out;
}

/** Fills one compartment: upright, leaning, lying and missing books. */
export function books(pen, left, right, base, room, full = 0.86) {
  let out = '';
  let x = left + pen.between(0, 4);
  while (x < right - 9) {
    const what = pen.next();
    const left_ = right - x;
    if (what > full) {
      x += pen.between(14, 40);
    } else if (what < 0.13 && left_ > 62) {
      const w = pen.between(44, Math.min(74, left_ - 4));
      let y = base;
      for (let i = pen.pick([1, 2, 3, 4]); i > 0; i--) {
        const h = pen.between(9, 15);
        if (base - y + h > room - 6) break;
        const wide = w * pen.between(0.8, 1);
        out += lyingBook(pen, x + pen.between(0, w - wide), y, wide, h);
        y -= h;
      }
      x += w + 3;
    } else if (what < 0.33 && left_ > 60) {
      // They lean on each other because the next one is missing.
      const angle = pen.between(9, 21);
      const h = room * pen.between(0.62, 0.8);
      const shift = Math.sin((angle * Math.PI) / 180) * h;
      for (let i = pen.pick([1, 2, 3]); i > 0 && x < right - shift - 14; i--) {
        const w = pen.between(10, 19);
        out += turned(
          angle,
          x + w,
          base,
          book(pen, x, base, w, h * pen.between(0.9, 1)),
        );
        x += w + 2;
      }
      x += shift + 2;
    } else {
      const w = Math.min(pen.between(9, 24), right - x);
      out += book(pen, x, base, w, room * pen.between(0.6, 0.93));
      x += w + 0.4;
    }
  }
  return out;
}

/** Ink that has run down from (x, y). */
export function drip(pen, x, y, w, length, color = INK) {
  const r = w * pen.between(0.45, 0.62);
  const foot = y + length;
  return `<path d="M${n(x - w * 1.5)} ${n(y - 1)}Q${n(x - w * 0.5)} ${n(y + 3)} ${n(x - w * 0.34)} ${n(y + length * 0.4)}L${n(x - w * 0.24)} ${n(foot - r * 2)}Q${n(x - r)} ${n(foot - r)} ${n(x - r * 0.9)} ${n(foot)}A${n(r)} ${n(r)} 0 0 0 ${n(x + r * 0.9)} ${n(foot)}Q${n(x + r)} ${n(foot - r)} ${n(x + w * 0.24)} ${n(foot - r * 2)}L${n(x + w * 0.34)} ${n(y + length * 0.4)}Q${n(x + w * 0.5)} ${n(y + 3)} ${n(x + w * 1.5)} ${n(y - 1)}Z" fill="${color}"/>`;
}

const WOOD = '#4e4030';
const WOOD_LIGHT = '#7b684b';
const WOOD_DARK = '#2b231a';

/** Heights of the boards, from the ground, and how far they reach. */
export const boardsOf = ({ w, h, rows }) => ({
  reach: w / 2 - 34,
  heights: Array.from({ length: rows }, (_, row) =>
    Math.round(62 + ((h - 92) / rows) * (row + 1) - 8 - h),
  ),
});

/**
 * A tall bookcase standing on (0, h). `broken` is the row whose board has given
 * way; `top` is 'arch', 'peak' or 'ruin'. It uses 24 px more at each side.
 */
export function bookcase(
  pen,
  { w, h, rows, broken = -1, top = 'peak', bays = 1, ink = 0, full },
) {
  const side = 17;
  const head = 62;
  const foot = 30;
  let out = pen.box(4, head - 6, w - 8, h - head, '#1f1a14', { line: 3 });
  // Worn boards at the back.
  for (let x = side + 20; x < w - side; x += 27) {
    out += pen.line(
      [
        [x, head],
        [x, h - foot],
      ],
      '#2e261c',
      2,
    );
  }
  const room = (h - head - foot) / rows;
  const bay = (w - side) / bays;
  for (let row = 0; row < rows; row++) {
    const base = head + room * (row + 1) - 9;
    for (let b = 0; b < bays; b++) {
      const left = side + bay * b;
      const right = left + bay - side;
      const middle = (left + right) / 2;
      if (row === broken && b === bays - 1) {
        const slide = 13;
        const pile = books(
          pen,
          left + 10,
          right - 16,
          base - 2,
          room - 20,
          0.8,
        );
        out += turned(slide, left, base, pile);
        const board = pen.box(left - 4, base, right - left + 4, 9, WOOD, {
          line: 2,
        });
        out += turned(slide, left, base, board);
        continue;
      }
      out += books(pen, left + 1, right - 1, base + 1, room - 13, full);
      const sag = pen.between(1, 5);
      out += `<path d="M${n(left - 4)} ${n(base)}Q${n(middle)} ${n(base + sag * 2)} ${n(right + 4)} ${n(base)}v9Q${n(middle)} ${n(base + 9 + sag * 2)} ${n(left - 4)} ${n(base + 9)}z" fill="${WOOD}" stroke="${INK}" stroke-width="2"/>`;
      out += `<path d="M${n(left)} ${n(base + 2)}Q${n(middle)} ${n(base + 2 + sag * 2)} ${n(right)} ${n(base + 2)}" fill="none" stroke="${WOOD_LIGHT}" stroke-width="1.6" opacity=".7"/>`;
      // Loose pages hang from some of the boards.
      if (pen.chance(0.3)) {
        const x = pen.between(left + 8, right - 30);
        out += turned(
          pen.between(-14, 14),
          x,
          base,
          pen.box(
            x,
            base + 1,
            pen.between(12, 18),
            pen.between(14, 24),
            PAGES,
            {
              line: 1.4,
            },
          ),
        );
      }
    }
  }
  for (let b = 0; b <= bays; b++) {
    const x = b === bays ? w - side : bay * b;
    out += pen.box(x, head - 8, side, h - head + 8, WOOD, { line: 2.6 });
    out += pen.box(x + 2, head, side * 0.32, h - head - 4, WOOD_DARK);
    out += pen.line(
      [
        [x + side - 4, head + 4],
        [x + side - 4, h - foot],
      ],
      WOOD_LIGHT,
      2,
      { opacity: 0.8 },
    );
  }
  out += pen.box(-6, h - foot, w + 12, foot, WOOD, { line: 3 });
  out += pen.box(8, h - foot + 9, w - 16, foot - 17, WOOD_DARK, { line: 1.6 });
  out += crown(pen, w, head, top);
  for (let i = 0; i < ink; i++) {
    const x = pen.between(14, w - 14);
    out += drip(
      pen,
      x,
      head - 4,
      pen.between(8, 17),
      pen.between(50, h * 0.55),
    );
  }
  return out;
}

function crown(pen, w, head, top) {
  let out = '';
  if (top === 'arch') {
    const arch = `M8 ${head - 18}Q${w * 0.2} ${head - 22} ${w * 0.3} ${head - 40}Q${w / 2} ${head - 74} ${w * 0.7} ${head - 40}Q${w * 0.8} ${head - 22} ${w - 8} ${head - 18}Z`;
    out += `<path d="${arch}" fill="${WOOD}" stroke="${INK}" stroke-width="3"/>`;
    out += `<circle cx="${w / 2}" cy="${head - 32}" r="11" fill="${WOOD_DARK}" stroke="${WOOD_LIGHT}" stroke-width="2"/>`;
  } else if (top === 'peak') {
    const half = [
      [10, head - 18],
      [w * 0.42, head - 52],
      [w * 0.42, head - 34],
      [w * 0.3, head - 18],
    ];
    out += pen.shape(half, WOOD, { line: 3 });
    out += pen.shape(
      half.map(([x, y]) => [w - x, y]),
      WOOD,
      { line: 3 },
    );
    out += pen.shape(
      [
        [w / 2 - 9, head - 18],
        [w / 2 - 5, head - 44],
        [w / 2, head - 60],
        [w / 2 + 5, head - 44],
        [w / 2 + 9, head - 18],
      ],
      WOOD_DARK,
      { line: 2.4 },
    );
  } else {
    // Split wood where the top was torn off.
    const teeth = [[2, head - 18]];
    for (let x = 14; x < w * 0.62; x += pen.between(9, 20)) {
      teeth.push([x, head - pen.between(20, 56)]);
    }
    teeth.push([w * 0.66, head - 18]);
    out += pen.shape(teeth, WOOD_DARK, { line: 2.6 });
  }
  out += pen.box(-10, head - 20, w + 20, 14, WOOD, { line: 3 });
  out += pen.line(
    [
      [-5, head - 16],
      [w + 5, head - 16],
    ],
    WOOD_LIGHT,
    2,
    { opacity: 0.7 },
  );
  out += pen.box(-3, head - 7, w + 6, 7, WOOD_DARK, { line: 2 });
  return out;
}
