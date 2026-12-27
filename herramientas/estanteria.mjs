// Books, bookcases and the pen that draws them, as SVG text. Everything comes
// from a seed, so the same call always gives the same drawing.
import {
  bevel,
  bracket,
  finial,
  poly,
  rosette,
  sunk,
  urn,
  volute,
  wash,
} from './talla.mjs';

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
  const dark = mix(color, INK, 0.55);
  const light = mix(color, '#d9cfae', 0.4);
  const top = base - h;
  // Some show their pages instead: somebody put them back the wrong way.
  if (w > 12 && pen.chance(0.1)) {
    let out = pen.box(x, top, w, h, color, { bump: 0.6, line: 1.6 });
    out += pen.box(x + 2.4, top + 3, w - 4.8, h - 3, '#a59a7b', { bump: 0.3 });
    for (let line = x + 4.6; line < x + w - 3; line += 2.4) {
      out += pen.line(
        [
          [line, top + 4],
          [line, base - 1],
        ],
        '#5f5740',
        0.9,
        { opacity: 0.7 },
      );
    }
    return out + wash(x + 1, top + 1, w - 2, h - 1, 'round');
  }
  let out = pen.box(x, top, w, h, color, { bump: 0.7, line: 1.6 });
  const bands = pen.pick([0, 2, 3, 4, 5]);
  const at = (i) => top + h * (0.06 + (0.88 * i) / (bands + 1));
  if (w > 12) {
    // Two leathers, a title or a small carved mark between the bands.
    const [from, to] = bands
      ? [at(1), at(2)]
      : [top + h * 0.16, top + h * 0.34];
    const what = pen.next();
    if (what < 0.5) {
      const plate = pen.chance(0.5) ? PAGES : dark;
      const y = from + 3;
      const tall = Math.min(24, to - from - 6);
      out += pen.box(x + w * 0.14, y, w * 0.72, tall, plate, { bump: 0.4 });
      for (let row = y + 4; row < y + tall - 2; row += 4) {
        out += pen.line(
          [
            [x + w * 0.27, row],
            [x + w * pen.between(0.6, 0.76), row],
          ],
          plate === PAGES ? dark : light,
          1.1,
        );
      }
    } else if (what < 0.75) {
      const y = top + h * 0.72;
      const r = w * 0.24;
      out += poly(
        [
          [x + w / 2, y - r * 1.7],
          [x + w / 2 + r, y],
          [x + w / 2, y + r * 1.7],
          [x + w / 2 - r, y],
        ],
        light,
        'opacity=".75"',
      );
    }
  }
  out += wash(x + 0.8, top + 1, w - 1.6, h - 1, 'round');
  // The cords of the binding stand out and give a shadow.
  for (let i = 1; i <= bands; i++) {
    const y = at(i);
    out += `<rect x="${n(x - 0.6)}" y="${n(y - 1.9)}" width="${n(w + 1.2)}" height="3.8" rx="1.6" fill="${mix(color, INK, 0.16)}"/>`;
    out += wash(x - 0.6, y - 1.9, w + 1.2, 3.8, 'roll');
    out += wash(x + 0.8, y + 1.9, w - 1.6, 5, 'under', 0.7);
  }
  // The head is worn into a curve, and behind it are the pages.
  out += `<path d="M${n(x + 0.6)} ${n(top - 0.4)}h${n(w - 1.2)}v1.4q${n(-w / 2 + 0.6)} 5.4 ${n(1.2 - w)} 0z" fill="#8f8568" stroke="${INK}" stroke-width="1"/>`;
  return out + wash(x + 1, base - h * 0.2, w - 2, h * 0.2, 'foot', 0.7);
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
  const dark = mix(color, INK, 0.3);
  const inner = h - cover * 2;
  const page = mix(PAGES, INK, shade);
  let out = pen.box(x + h * 0.4, top + 1, w - h * 0.4 - 4, h - 2, page, {
    bump: 0.4,
    line: 1.4,
  });
  const step = Math.max(2.6, inner / 6);
  for (let y = top + cover + step * 0.7; y < base - cover - 0.6; y += step) {
    out += pen.line(
      [
        [x + h * 0.6, y],
        [x + w - 5 - pen.between(0, 1.6), y],
      ],
      mix(PAGES, INK, shade + 0.32),
      0.9,
      { opacity: 0.85, bump: 0.5 },
    );
  }
  // The pages are deeper than the covers.
  out += wash(
    x + h * 0.4,
    top + cover,
    w - h * 0.4 - 4,
    inner * 0.62,
    'under',
    0.8,
  );
  out += wash(x + h * 0.4, top + cover, h * 0.7, inner, 'beside', 0.8);
  for (const y of [top, base - cover]) {
    out += pen.box(x + h * 0.3, y, w - h * 0.3, cover, color, {
      bump: 0.5,
      line: 1.6,
    });
    out += wash(x + h * 0.3, y, w - h * 0.3 - 0.6, cover, 'roll');
  }
  const spine = `M${n(x + h * 0.52)} ${n(top)}Q${n(x - 1)} ${n(top + h * 0.04)} ${n(x)} ${n(top + h * 0.5)}Q${n(x - 1)} ${n(base - h * 0.04)} ${n(x + h * 0.52)} ${n(base)}Q${n(x + h * 0.34)} ${n(top + h * 0.5)} ${n(x + h * 0.52)} ${n(top)}Z`;
  out += `<path d="${spine}" fill="${dark}" stroke="${INK}" stroke-width="1.6"/><path d="${spine}" fill="url(#roll)"/>`;
  return out;
}

/** Fills one compartment: upright, leaning, lying and missing books. */
export function books(pen, left, right, base, room, full = 0.93) {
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

const WOOD = '#5a4935';
const WOOD_LIGHT = '#8a7452';
const WOOD_MID = '#46392b';
const WOOD_DARK = '#2b231a';
/** The side of a bookcase, which the light does not reach. */
const DEPTH = 16;

/** Heights of the boards, from the ground, and how far they reach. */
export const boardsOf = ({ w, h, rows }) => ({
  reach: w / 2 - 34,
  heights: Array.from({ length: rows }, (_, row) =>
    Math.round(62 + ((h - 92) / rows) * (row + 1) - 8 - h),
  ),
});

/** An upright of the front: carved wood with a base and a capital. */
function upright(pen, x, top, side, h, ornament) {
  let out = pen.box(x, top, side, h, WOOD, { line: 2.6 });
  out += wash(x + 1, top, side - 2, h, 'round', 0.8);
  const [from, to] = [top + 40, top + h - 26];
  if (ornament === 'flutes') {
    for (const dx of [4.6, 8.5, 12.4]) {
      out += `<path d="M${n(x + dx)} ${n(from)}V${n(to)}" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".62"/>`;
      out += `<path d="M${n(x + dx + 1.4)} ${n(from)}V${n(to)}" stroke="${WOOD_LIGHT}" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
    }
  } else if (ornament === 'rope') {
    for (let y = from; y < to; y += 9) {
      out += `<path d="M${n(x + 4)} ${n(y + 7)}Q${n(x + side / 2)} ${n(y + 6)} ${n(x + side - 4)} ${n(y)}" fill="none" stroke="${INK}" stroke-width="2" opacity=".6"/>`;
      out += `<path d="M${n(x + 4)} ${n(y + 5)}Q${n(x + side / 2)} ${n(y + 4)} ${n(x + side - 5)} ${n(y - 2)}" fill="none" stroke="${WOOD_LIGHT}" stroke-width="1.1" opacity=".75"/>`;
    }
  } else {
    const tall = (to - from) / 3;
    for (let i = 0; i < 3; i++) {
      out += sunk(x + 4, from + i * tall + 4, side - 8, tall - 8, WOOD_MID, 2);
    }
  }
  out += bracket(x - 1, top + 6, side + 2, 28, WOOD, INK);
  for (const [y, grow] of [
    [top + h - 12, 2.5],
    [top + h - 19, 1],
  ]) {
    out += pen.box(x - grow, y, side + grow * 2, 7, WOOD, {
      line: 1.8,
      bump: 0.5,
    });
    out += wash(x - grow, y, side + grow * 2, 7, 'roll');
  }
  return out;
}

/** Front of a board, with a round edge, that has sagged for years. */
function boardOf(left, right, base, sag) {
  const middle = (left + right) / 2;
  const low = (dy) =>
    `M${n(left)} ${n(base + dy)}Q${n(middle)} ${n(base + dy + sag * 2)} ${n(right)} ${n(base + dy)}`;
  const line = (dy, color, width, opacity) =>
    `<path d="${low(dy)}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
  return [
    line(4.6, INK, 13, 1),
    line(4.6, WOOD, 9, 1),
    line(1.8, WOOD_LIGHT, 2.2, 0.95),
    line(4.6, WOOD_LIGHT, 1, 0.3),
    line(8, WOOD_DARK, 2.8, 0.95),
  ].join('');
}

/**
 * A tall bookcase standing on (0, h). `broken` is the row whose board has given
 * way; `top` is 'arch', 'peak' or 'ruin'. It uses 24 px more at each side.
 */
export function bookcase(
  pen,
  { w, h, rows, broken = -1, top = 'peak', bays = 1, ink = 0, full, ornament },
) {
  const side = 17;
  const head = 62;
  const foot = 30;
  // The side goes back, towards the height of the eyes.
  let out = poly(
    [
      [w - 3, head - 8],
      [w + DEPTH, head + 6],
      [w + DEPTH, h - 11],
      [w - 3, h - 2],
    ],
    '#261e15',
    `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`,
  );
  const panel = (h - head - foot) / 3;
  for (let i = 0; i < 3; i++) {
    out += sunk(
      w + 4,
      head + 22 + i * panel,
      DEPTH - 8,
      panel - 14,
      '#1c160f',
      2,
    );
  }
  out += pen.box(4, head - 6, w - 8, h - head, '#1b1610', { line: 3 });
  // Worn boards at the back.
  for (let x = side + 20; x < w - side; x += 27) {
    out += pen.line(
      [
        [x, head],
        [x, h - foot],
      ],
      '#0e0b07',
      2,
    );
    out += pen.line(
      [
        [x + 2, head],
        [x + 2, h - foot],
      ],
      '#352b1f',
      1.2,
    );
  }
  const room = (h - head - foot) / rows;
  const bay = (w - side) / bays;
  for (let row = 0; row < rows; row++) {
    const base = head + room * (row + 1) - 9;
    const roof = base - room + 9;
    for (let b = 0; b < bays; b++) {
      const left = side + bay * b;
      const right = left + bay - side;
      // Inside of the upright, that is seen because we look from the right.
      out += poly(
        [
          [left, roof],
          [left + 9, roof + 7],
          [left + 9, base - 6],
          [left, base],
        ],
        '#3d3225',
      );
      out += `<path d="M${n(left + 9)} ${n(roof + 7)}V${n(base - 6)}" stroke="${INK}" stroke-width="1.6"/>`;
      // Under the height of the eyes the top of each board is seen.
      if (base > h * 0.5) {
        out += poly(
          [
            [left, base + 1],
            [left + 9, base - 6],
            [right, base - 6],
            [right, base + 1],
          ],
          '#4c3f2e',
        );
      }
      const above = wash(left, roof, right - left, room * 0.46, 'under');
      const shadow =
        above +
        wash(left, roof, 15, room - 9, 'beside', 0.6) +
        wash(right - 12, roof, 12, room - 9, 'before', 0.55);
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
        out += turned(slide, left, base, pile) + above;
        const board = pen.box(left - 4, base, right - left + 4, 9, WOOD, {
          line: 2,
        });
        out += turned(
          slide,
          left,
          base,
          board + wash(left - 4, base, right - left + 4, 9, 'roll'),
        );
        continue;
      }
      out += books(pen, left + 3, right - 1, base + 1, room - 13, full);
      out += shadow;
      out += boardOf(left - 4, right + 4, base, pen.between(1, 4));
      // Loose pages hang from some of the boards.
      if (pen.chance(0.3)) {
        const x = pen.between(left + 8, right - 30);
        const [wide, tall] = [pen.between(12, 18), pen.between(14, 24)];
        out += turned(
          pen.between(-14, 14),
          x,
          base,
          pen.box(x, base + 1, wide, tall, PAGES, { line: 1.4 }) +
            wash(x, base + 1, wide, tall, 'foot', 0.7),
        );
      }
    }
  }
  const style = ornament ?? { arch: 'flutes', peak: 'panels' }[top] ?? 'rope';
  for (let b = 0; b <= bays; b++) {
    const x = b === bays ? w - side : bay * b;
    out += upright(pen, x, head - 8, side, h - head + 8 - foot + 4, style);
  }
  out += plinth(pen, w, h, foot);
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

/** Base with steps, a carved panel and feet. */
function plinth(pen, w, h, foot) {
  const y = h - foot;
  let out = poly(
    [
      [w + 4, y],
      [w + DEPTH + 5, y - 2],
      [w + DEPTH + 5, h - 7],
      [w + 4, h],
    ],
    '#211a12',
    `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`,
  );
  // Its upper face, with the dust of years.
  out += poly(
    [
      [-7, y + 1],
      [1, y - 6],
      [w - 1, y - 6],
      [w + 7, y + 1],
    ],
    '#7d6b4c',
    `stroke="${INK}" stroke-width="1.6"`,
  );
  out += wash(0, y - 6, w, 5, 'under', 0.8);
  out += pen.box(-7, y, w + 14, foot, WOOD, { line: 3 });
  out += wash(-6, y, w + 12, 7, 'roll');
  out += wash(-6, y + 7, w + 12, 5, 'under', 0.7);
  const parts = Math.max(2, Math.round(w / 110));
  const wide = (w - 10) / parts;
  for (let i = 0; i < parts; i++) {
    out += sunk(9 + i * wide, y + 10, wide - 8, foot - 18, WOOD_DARK, 2.4);
  }
  for (let i = 0; i <= parts; i++) {
    out += rosette(5 + i * wide, y + 16, 5.4, WOOD, INK);
  }
  // Hollows between the feet.
  for (let i = 0; i < parts; i++) {
    const x = 12 + i * wide;
    out += `<path d="M${n(x)} ${h + 2}q6 -8 16 -6H${n(x + wide - 30)}q10 -2 16 6z" fill="${INK}"/>`;
  }
  return out;
}

function crown(pen, w, head, top) {
  let out = '';
  const y = head - 22;
  if (top === 'arch') {
    // Two scrolls that never meet, and an urn between them.
    for (const way of [1, -1]) {
      const at = (v) => n(way > 0 ? v : w - v);
      const [a, b] = [w * 0.24, w * 0.38];
      const arm = `M${at(4)} ${y}V${y - 9}Q${at(a)} ${y - 10} ${at(b)} ${y - 34}L${at(b + 7)} ${y - 26}Q${at(b - 6)} ${y - 6} ${at(b)} ${y}Z`;
      out += `<path d="${arm}" fill="${WOOD}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
      out += `<path d="M${at(8)} ${y - 5}Q${at(a)} ${y - 6} ${at(b)} ${y - 27}" fill="none" stroke="${WOOD_LIGHT}" stroke-width="2.6" opacity=".9"/>`;
      out += `<path d="M${at(10)} ${y - 1}Q${at(a)} ${y - 1} ${at(b)} ${y - 19}" fill="none" stroke="${INK}" stroke-width="1.8" opacity=".6"/>`;
      out += volute(way > 0 ? b + 2 : w - b - 2, y - 28, 9, way, WOOD, INK);
      out += rosette(way > 0 ? a + 4 : w - a - 4, y - 7, 6, WOOD_MID, INK);
    }
    out += pen.box(w / 2 - 15, y - 9, 30, 10, WOOD, { line: 2.4 });
    out += wash(w / 2 - 15, y - 9, 30, 10, 'roll');
    out += urn(w / 2, y - 8, 31, WOOD_LIGHT, INK);
  } else if (top === 'peak') {
    // A pediment whose middle fell, with mouldings that follow its slope.
    for (const way of [1, -1]) {
      const at = (x) => (way > 0 ? x : w - x);
      const [end, high] = way > 0 ? [w * 0.43, y - 33] : [w * 0.36, y - 27];
      out += poly(
        [
          [at(2), y],
          [at(6), y - 7],
          [at(end), high],
          [at(end + 4), high + 13],
          [at(end - 5), y],
        ],
        WOOD_MID,
        `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`,
      );
      out += poly(
        [
          [at(26), y - 3],
          [at(end - 6), high + 19],
          [at(end - 12), y - 3],
        ],
        WOOD_DARK,
      );
      for (const [dy, color, wide] of [
        [2, WOOD_LIGHT, 4.4],
        [6.4, WOOD, 4],
        [9.6, INK, 1.8],
      ]) {
        out += `<path d="M${n(at(7))} ${n(y - 7 + dy)}L${n(at(end))} ${n(high + dy)}" stroke="${color}" stroke-width="${wide}"/>`;
      }
    }
    out += urn(w * 0.535, y + 1, 37, WOOD, INK);
  } else {
    // Split wood where the top was torn off: two layers of splinters.
    for (const [fill, reach, low] of [
      [WOOD_DARK, w * 0.7, 34],
      [WOOD, w * 0.52, 22],
    ]) {
      const teeth = [[2, y + 1]];
      const lit = [];
      for (let x = 12; x < reach; x += pen.between(15, 34)) {
        const tip = y - pen.between(4, low);
        teeth.push([x, tip], [x + pen.between(1, 9), y - pen.between(0, 7)]);
        lit.push(`M${n(x - 1)} ${n(tip + 5)}L${n(x - 4)} ${n(y - 1)}`);
      }
      teeth.push([reach + 6, y + 1]);
      out += pen.shape(teeth, fill, { line: 2.6 });
      out += `<path d="${lit.join('')}" stroke="${WOOD_LIGHT}" stroke-width="1.4" opacity=".8"/>`;
    }
  }
  // The cornice comes out in steps, and turns the corner.
  out += poly(
    [
      [w + 11, y],
      [w + DEPTH + 9, y + 8],
      [w + DEPTH + 6, y + 15],
      [w + DEPTH + 1, y + 24],
      [w + 3, y + 26],
    ],
    '#2a2118',
    `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`,
  );
  for (const [dy, tall, grow, fill, kind] of [
    [0, 8, 12, WOOD, 'roll'],
    [7, 7, 9, WOOD_MID, 'cove'],
    [19, 6, 3, WOOD, 'roll'],
    [13, 8, 6, WOOD_DARK, null],
  ]) {
    out += pen.box(-grow, y + dy, w + grow * 2, tall, fill, {
      ...{ line: 2.2, bump: 0.7 },
    });
    if (kind) out += wash(-grow, y + dy, w + grow * 2, tall, kind);
  }
  for (let x = -3; x < w; x += 11) {
    if (pen.chance(0.08)) continue;
    out += `<rect x="${x}" y="${y + 13.5}" width="6.4" height="6.6" fill="${WOOD}"/>`;
    out += bevel(x, y + 13.5, 6.4, 6.6, 1.6);
  }
  if (top !== 'ruin') {
    for (const x of [2, w - 2]) out += finial(x, y + 1, 21, WOOD, INK);
  } else {
    out += finial(w - 3, y + 1, 21, WOOD, INK);
  }
  // Shadow on the front; the brackets stand in it.
  return out + wash(0, y + 25, w, 26, 'under', 0.75);
}
