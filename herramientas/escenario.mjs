// Every piece of the sunken library as SVG. Lengths are pixels of the game.
// A piece is { w, h, pivot, body, scale, grade }: `scale` is the size at which
// it is saved and `grade` how much mist it has (see biblioteca.mjs).
import {
  boardsOf,
  book,
  bookcase,
  books,
  drip,
  INK,
  lyingBook,
  mix,
  Pen,
} from './estanteria.mjs';

/** Edge of what can be stepped on. Nothing else in the level is this light. */
const EDGE = '#f2e8cc';
const EDGE_SHADE = '#a39673';
const STONE = '#2f2a23';
export const FOG = '#8f947f';
/** Hardened ink: lighter than the mouse that stands in front of it. */
const BLOT = '#272c29';
const BLOT_LIGHT = '#4b544e';
const BLOT_RIM = '#94a096';

const at = (x, y, body, angle = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">${body}</g>`;
const path = (d, fill, rest = '') => `<path d="${d}" fill="${fill}" ${rest}/>`;
const stroke = (d, color, width, rest = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${rest}/>`;

/** The light worn edge: flat above, irregular below. */
function edge(pen, x, y, w) {
  const band = (h, color) => {
    const under = [];
    for (let i = 0; i <= w; i += 13) {
      under.push([x + w - i, y + h + pen.between(-1.3, 1.6)]);
    }
    const low = [[x + w, y + h], ...under.slice(1, -1), [x, y + h]].map(
      ([a, b]) => `${a} ${b.toFixed(1)}`,
    );
    return path(`M${x} ${y}H${x + w}L${low.join('L')}Z`, color);
  };
  let out = band(13, INK) + band(9.5, EDGE_SHADE) + band(6, EDGE);
  for (let i = pen.between(20, 60); i < w - 20; i += pen.between(40, 150)) {
    out += drip(pen, x + i, y + 8, 5, pen.between(6, 16), EDGE_SHADE);
  }
  return out;
}

const radial = (id, stops) =>
  `<defs><radialGradient id="${id}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient></defs>`;

// ---------------------------------------------------------------- far away

/** Columns, windows and galleries lost in the mist. It never repeats. */
export function panorama() {
  const pen = new Pen(41);
  const [w, h] = [2400, 720];
  const wall = '#5d6252';
  const dark = '#3f4338';
  const deep = '#2b2d26';
  let out = `<defs>
<linearGradient id="air" x2="0" y2="1"><stop offset="0" stop-color="#1a1b17"/><stop offset=".26" stop-color="#4a4e41"/><stop offset=".6" stop-color="#949983"/><stop offset=".8" stop-color="#878c78"/><stop offset="1" stop-color="#5c6153"/></linearGradient>
<linearGradient id="roof" x2="0" y2="1"><stop offset="0" stop-color="#12130f" stop-opacity=".96"/><stop offset=".3" stop-color="#1b1c18" stop-opacity=".5"/><stop offset=".55" stop-color="#1b1c18" stop-opacity="0"/></linearGradient>
<linearGradient id="mist" x2="0" y2="1"><stop offset=".45" stop-color="#a3a890" stop-opacity="0"/><stop offset=".78" stop-color="#a3a890" stop-opacity=".78"/><stop offset="1" stop-color="#a3a890" stop-opacity=".5"/></linearGradient>
<linearGradient id="sides"><stop offset="0" stop-color="#8a7550" stop-opacity=".34"/><stop offset=".4" stop-color="#6c7a5c" stop-opacity=".12"/><stop offset=".62" stop-color="#7d9189" stop-opacity=".12"/><stop offset="1" stop-color="#8fa9a6" stop-opacity=".3"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="#e3e6cc" stop-opacity=".75"/><stop offset=".5" stop-color="#c3c9ae" stop-opacity=".28"/><stop offset="1" stop-color="#c3c9ae" stop-opacity="0"/></radialGradient>
<filter id="soft"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
<rect width="${w}" height="${h}" fill="url(#air)"/><g filter="url(#soft)">`;

  // The end wall, with galleries of tiny books.
  for (const y of [250, 352, 454]) {
    for (let x = 0; x < w; x += pen.between(4, 9)) {
      if (pen.chance(0.14)) continue;
      const tall = pen.between(34, 66);
      const tone = mix(wall, dark, pen.next());
      out += `<rect x="${x.toFixed(1)}" y="${y + 72 - tall}" width="${pen.between(3, 7).toFixed(1)}" height="${tall.toFixed(1)}" fill="${tone}" opacity=".75"/>`;
    }
    out += `<rect y="${y + 72}" width="${w}" height="9" fill="${dark}"/>`;
    for (let x = 6; x < w; x += 22) {
      out += `<rect x="${x}" y="${y + 81}" width="3" height="19" fill="${dark}" opacity=".6"/>`;
    }
  }
  const lancet = (x, top, width, height, broken) => {
    const half = width / 2;
    const shape = `M${x - half} ${top + height}V${top + half * 1.5}Q${x - half} ${top + half * 0.4} ${x} ${top}Q${x + half} ${top + half * 0.4} ${x + half} ${top + half * 1.5}V${top + height}Z`;
    out += `<ellipse cx="${x}" cy="${top + height * 0.5}" rx="${width * 1.9}" ry="${height * 0.85}" fill="url(#halo)"/>`;
    out += path(shape, '#d3d6ba', `stroke="${dark}" stroke-width="13"`);
    out += stroke(`M${x} ${top + 4}V${top + height}`, dark, 6);
    for (let y = top + half * 1.5; y < top + height; y += 44) {
      out += stroke(`M${x - half} ${y}H${x + half}`, dark, 4);
    }
    if (!broken) return;
    // Something climbed in through the broken panes.
    for (let i = 0; i < 7; i++) {
      const sx = x + pen.between(-half, half);
      out += drip(
        pen,
        sx,
        top + half,
        pen.between(7, 15),
        height * pen.between(0.25, 0.8),
        deep,
      );
    }
  };
  lancet(250, 96, 104, 330, false);
  lancet(560, 96, 104, 330, true);
  lancet(905, 96, 104, 330, false);
  lancet(1210, 96, 104, 330, true);

  // The great round window that looks at the final room.
  const [cx, cy, r] = [1800, 300, 206];
  out += `<circle cx="${cx}" cy="${cy}" r="${r * 2}" fill="url(#halo)"/>`;
  out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#dfe3ca" stroke="${dark}" stroke-width="26"/>`;
  const ray = (angle, length) => {
    const a = (angle * Math.PI) / 180;
    return [cx + Math.cos(a) * length, cy + Math.sin(a) * length];
  };
  for (let i = 0; i < 12; i++) {
    const [x1, y1] = ray(i * 30, 56);
    const [x2, y2] = ray(i * 30, r);
    out += stroke(`M${x1} ${y1}L${x2} ${y2}`, dark, 8);
    const [px, py] = ray(i * 30 + 15, r - 46);
    out += `<circle cx="${px}" cy="${py}" r="33" fill="none" stroke="${dark}" stroke-width="7"/>`;
  }
  out += `<circle cx="${cx}" cy="${cy}" r="56" fill="#eef0dc" stroke="${dark}" stroke-width="11"/>`;
  for (let i = 0; i < 15; i++) {
    const x = cx - 190 + i * 27;
    const up = Math.sqrt(Math.max(0, r * r - (x - cx) ** 2));
    out += drip(
      pen,
      x,
      cy - up,
      pen.between(9, 24),
      pen.between(40, 250),
      deep,
    );
  }

  // Columns that open into the vault.
  for (const x of [60, 405, 735, 1055, 1385, 2130, 2390]) {
    const wide = pen.between(50, 64);
    const half = wide / 2;
    out += path(
      `M${x - half} ${h}V230Q${x - half - 6} 120 ${x - 190} 0H${x + 190}Q${x + half + 6} 120 ${x + half} 230V${h}Z`,
      '#4b5044',
    );
    for (const [dx, reach] of [
      [-0.3, -120],
      [0, 0],
      [0.3, 120],
    ]) {
      out += stroke(
        `M${x + dx * wide} ${h}V230Q${x + dx * wide} 120 ${x + reach} 0`,
        '#6d725f',
        4,
      );
    }
    out += `<rect x="${x - half - 9}" y="222" width="${wide + 18}" height="15" fill="#3b3f35"/>`;
  }
  return `${out}</g><rect width="${w}" height="${h}" fill="url(#sides)"/><rect width="${w}" height="${h}" fill="url(#mist)"/><rect width="${w}" height="${h}" fill="url(#roof)"/>`;
}

// ---------------------------------------------------------------- the floor

export const FLOOR = { w: 1536, h: 122 };

/** Slabs and buried books. It repeats without a seam. */
export function floor() {
  const pen = new Pen(77);
  const { w, h } = FLOOR;
  let out = `<rect width="${w}" height="${h}" fill="#14110d"/>`;
  for (const [y, tall, dim] of [
    [6, 42, 0],
    [48, 36, 0.28],
    [84, 40, 0.55],
  ]) {
    let x = 0;
    while (x < w) {
      let wide = pen.between(74, 176);
      if (w - x - wide < 70) wide = w - x;
      const buried = pen.chance(dim === 0 ? 0.24 : 0.36);
      if (buried && wide > 86) {
        const rows = 3;
        for (let i = 0; i < rows; i++) {
          const inset = pen.between(1, 10);
          out += lyingBook(
            pen,
            x + inset,
            y + tall - (i * tall) / rows,
            wide - inset - pen.between(1, 9),
            tall / rows,
            mix(
              pen.pick(['#4d4032', '#3f4335', '#443f45']),
              INK,
              0.35 + dim / 2,
            ),
            0.62 + dim / 3,
          );
        }
      } else {
        const tone = mix(mix(STONE, '#3d372e', pen.next()), '#0f0d0a', dim);
        out += pen.box(x + 1.5, y + 1, wide - 3, tall - 2, tone, { bump: 1.6 });
        out += pen.line(
          [
            [x + 7, y + 6],
            [x + wide - 8, y + 6],
          ],
          mix(tone, '#8a7f66', 0.4),
          1.6,
          { opacity: 0.7 },
        );
        for (let k = pen.pick([0, 0, 1, 1, 2]); k > 0; k--) {
          let cx = x + wide * pen.between(0.15, 0.85);
          let cy = y + 3;
          const points = [[cx, cy]];
          const reach = tall * pen.between(0.35, 0.95);
          while (cy < y + reach - 4) {
            cx += pen.between(-8, 8);
            cy += pen.between(3, 9);
            points.push([cx, Math.min(cy, y + tall - 3)]);
          }
          out += pen.line(points, '#0f0d0a', pen.between(1.2, 2.6));
        }
      }
      x += wide;
    }
  }
  return out + edge(pen, 0, 0, w);
}

// ---------------------------------------------------------------- pieces

const SIDE = 26;
const shelf = (seed, options, scale, grade) => {
  const { w, h } = options;
  return {
    ...{ w: w + SIDE * 2, h: h + 8, scale, grade },
    pivot: [SIDE + w / 2, h],
    boards: boardsOf(options),
    body: at(SIDE, 0, bookcase(new Pen(seed), options)),
  };
};

/** A block of the level: `top` left corner at (12, 12), exact width. */
const solid = (w, h, draw, seed) => ({
  ...{ w: w + 24, h: h + 24, scale: 1, pivot: [12, 12] },
  body: at(12, 12, draw(new Pen(seed), w, h)),
});

/** A bookcase that fell on its back edge: its boards stand upright now. */
function fallen(pen, w, h) {
  const wood = '#3b3025';
  let out = pen.box(3, 8, w - 6, h - 6, '#0f0d0a', { line: 3 });
  const bays = Math.round(w / 64);
  const bay = (w - 14) / bays;
  for (let i = 0; i < bays; i++) {
    const [left, right] = [i * bay + 14, (i + 1) * bay];
    let y = h - 13;
    const until = pen.between(24, 44);
    while (y > until) {
      const tall = pen.between(8, 14);
      const wide = (right - left - 3) * pen.between(0.72, 1);
      const x = pen.chance(0.5) ? left + 1 : right - wide - 1;
      const cover = mix(
        pen.pick(['#5b4838', '#4a5040', '#4f4852', '#6a5d47']),
        INK,
        0.22,
      );
      out += lyingBook(pen, x, y, wide, tall, cover, 0.5);
      y -= tall;
    }
  }
  for (let i = 0; i <= bays; i++) {
    out += pen.box(i * bay, 9, 14, h - 14, wood, { line: 2.4 });
    out += pen.line(
      [
        [i * bay + 10, 22],
        [i * bay + 10, h - 16],
      ],
      '#5d4d3a',
      1.8,
    );
  }
  out += pen.box(-2, h - 13, w + 4, 15, wood, { line: 2.6 });
  out += pen.box(0, 5, w, 15, wood, { line: 2.4 });
  return out + edge(pen, 0, 0, w);
}

/** Huge books, one over another. */
function tomes(pen, w, h) {
  const count = Math.round(h / 30);
  const tall = h / count;
  let out = '';
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const inset = last ? 0 : pen.between(0, 7);
    const wide = last ? w : w - inset - pen.between(0, 7);
    const cover = mix(
      pen.pick(['#54432f', '#40482f', '#484150', '#5a4c38', '#38433c']),
      INK,
      0.24,
    );
    const one = lyingBook(pen, 0, 0, wide, tall, cover, 0.5);
    const y = h - i * tall;
    out += pen.chance(0.5)
      ? at(inset, y, one)
      : `<g transform="translate(${inset + wide} ${y}) scale(-1 1)">${one}</g>`;
  }
  return out + edge(pen, 0, 0, w);
}

const BLOT_UP = 260;
const BLOT_SIDE = 44;

/** A sinew of ink through the points, lit from the left. */
function sinew(points, wide) {
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const my = (ay + by) / 2;
    d += `C${ax.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${my.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const left = `transform="translate(${(-wide * 0.2).toFixed(1)} 0)"`;
  const rim = `transform="translate(${(-wide * 0.34).toFixed(1)} 0)"`;
  return [
    stroke(d, '#0b0d0c', wide + 5),
    stroke(d, BLOT, wide),
    stroke(d, BLOT_LIGHT, wide * 0.34, `${left} opacity=".75"`),
    stroke(d, BLOT_RIM, Math.max(1, wide * 0.08), `${rim} opacity=".6"`),
  ].join('');
}

const eye = (x, y, size, turn) =>
  at(
    x,
    y,
    path(
      `M${-size * 1.25} ${size * 0.1}Q0 ${-size} ${size * 1.25} ${-size * 0.35}Q${size * 0.2} ${size * 0.8} ${-size * 1.25} ${size * 0.1}Z`,
      '#080a09',
      'stroke="#080a09" stroke-width="5" stroke-linejoin="round"',
    ) +
      path(
        `M${-size} 0Q0 ${-size * 0.62} ${size} ${-size * 0.3}Q${size * 0.1} ${size * 0.42} ${-size} 0Z`,
        '#c6d3a6',
      ) +
      `<ellipse cx="${size * 0.05}" cy="${-size * 0.12}" rx="${size * 0.1}" ry="${size * 0.36}" fill="#080a09"/>`,
    turn,
  );

/** Hardened ink that hangs from the ceiling and fills its box, w × h. */
function blot(seed, w, h, eyes, count) {
  const pen = new Pen(seed);
  let out = pen.box(3, -30, w - 6, h + 32, '#0b0d0c', { bump: 3 });
  // Books that it swallowed.
  const swallowed = [];
  for (let i = 0; i < w / 28; i++) {
    const y = h * (0.12 + (0.76 * (i + pen.next() * 0.5)) / (w / 28));
    const side = i % 2 ? w - 16 : 16;
    swallowed.push(
      at(
        side,
        y,
        lyingBook(pen, -26, 8, 54, 17, undefined, 0.42),
        pen.between(-50, 50),
      ),
    );
  }
  // From behind to the front, the middle last.
  const order = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => Math.abs(b - count / 2) - Math.abs(a - count / 2),
  );
  for (const [n, i] of order.entries()) {
    const share = (i + 0.5) / count;
    const wide = pen.between(0.9, 1.5) * (w / count) * 1.15;
    const home = wide * 0.42 + (w - wide * 0.84) * share;
    const away = (share - 0.5) * 2;
    const points = [
      [home + away * 34 + pen.between(-16, 16), -BLOT_UP - 6],
      [home + away * 8 + pen.between(-9, 9), -BLOT_UP * 0.5],
    ];
    for (let y = -10; y < h - 60; y += pen.between(58, 96)) {
      const x = home + pen.between(-13, 13);
      points.push([Math.max(wide * 0.36, Math.min(w - wide * 0.36, x)), y]);
    }
    const foot = home + away * pen.between(12, 40);
    points.push([foot, h - pen.between(4, 9)]);
    out += sinew(points, wide);
    // A toe of ink holds on to the ground.
    if (Math.abs(away) > 0.45) {
      const way = Math.sign(away);
      out += path(
        `M${foot - way * 8} ${h - 20}Q${foot + way * 12} ${h - 16} ${foot + way * 24} ${h + 3}H${foot - way * 12}Z`,
        BLOT,
        'stroke="#0b0d0c" stroke-width="2.5"',
      );
    }
    if (n % 2 === 1 && swallowed.length) out += swallowed.pop();
  }
  for (let i = 0; i < w / 14; i++) {
    const [x, y] = [pen.between(12, w - 12), pen.between(10, h * 0.75)];
    const long = pen.between(18, 60);
    out += stroke(`M${x} ${y}v${long}`, '#0b0d0c', 5);
    out += `<ellipse cx="${x}" cy="${y + long}" rx="5" ry="8" fill="#0b0d0c"/>`;
    out += stroke(`M${x - 1.5} ${y + long - 1}v4`, BLOT_RIM, 2);
  }
  for (const one of eyes) out += eye(...one);
  return {
    ...{ w: w + BLOT_SIDE * 2, h: h + BLOT_UP + 8, scale: 1 },
    pivot: [BLOT_SIDE, BLOT_UP],
    body: at(BLOT_SIDE, BLOT_UP, out),
  };
}

/** Light that shows through the broken ink. Same frame as its blot. */
function cracks(seed, w, h, starts) {
  const pen = new Pen(seed);
  let lines = '';
  const grow = (x, y, angle, length, wide) => {
    let [cx, cy, a] = [x, y, angle];
    let d = `M${cx.toFixed(1)} ${cy.toFixed(1)}`;
    for (let left = length; left > 0; ) {
      const step = pen.between(13, 27);
      a = angle + pen.between(-0.85, 0.85);
      cx = Math.max(5, Math.min(w - 5, cx + Math.cos(a) * step));
      cy = Math.max(4, Math.min(h - 8, cy + Math.sin(a) * step));
      d += `L${cx.toFixed(1)} ${cy.toFixed(1)}`;
      left -= step;
      if (wide > 2.6 && pen.chance(0.3)) {
        grow(cx, cy, a + pen.pick([-1.1, 1.1]), length * 0.24, wide * 0.55);
      }
    }
    lines += stroke(d, '#0b0e0f', wide + 5) + stroke(d, '#e4ead2', wide);
  };
  for (const [x, y, angle, length] of starts) {
    grow(x, y, angle, length, 4.6);
  }
  // The outlines go below all the light.
  const parts = lines.match(/<path[^>]*>/g);
  const sorted = [
    ...parts.filter((part) => part.includes('#0b0e0f')),
    ...parts.filter((part) => !part.includes('#0b0e0f')),
  ].join('');
  return {
    ...{ w: w + BLOT_SIDE * 2, h: h + BLOT_UP + 8, scale: 1 },
    pivot: [BLOT_SIDE, BLOT_UP],
    body: at(BLOT_SIDE, BLOT_UP, sorted),
  };
}

/** Books left on the ground. Low, dark and round, to not look like a step. */
function heap(seed, w, count, grade = 0.3) {
  const pen = new Pen(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const wide = pen.between(40, 66);
    const x = pen.between(0, w - wide);
    const middle = 1 - Math.abs((x + wide / 2) / w - 0.5) * 2;
    const y = 74 - pen.between(0, 34) * middle;
    out += at(
      x + wide / 2,
      y,
      lyingBook(pen, -wide / 2, 4, wide, pen.between(10, 16)),
      pen.between(-24, 24),
    );
  }
  out += at(w * 0.4, 78, book(pen, 0, 0, 15, 52), 62);
  return { w, h: 84, pivot: [w / 2, 78], scale: 0.8, grade, body: out };
}

function ladder() {
  const pen = new Pen(12);
  let out = '';
  for (let y = 30; y < 500; y += 34) {
    if (y > 200 && y < 260) continue;
    out += pen.box(8, y, 52, 7, '#5d4c38', { line: 2 });
  }
  for (const x of [2, 56]) {
    out += pen.box(x, 0, 9, 516, '#4e4030', { line: 2.4 });
    out += pen.line(
      [
        [x + 6, 6],
        [x + 6, 508],
      ],
      '#7b684b',
      1.6,
    );
  }
  return {
    w: 68,
    h: 520,
    pivot: [34, 516],
    scale: 0.7,
    grade: 0.36,
    body: out,
  };
}

/** A stair that climbs around a pole and ends in the air. */
function stair() {
  const pen = new Pen(8);
  let back = '';
  let front = '';
  const steps = 27;
  for (let i = 0; i < steps; i++) {
    const angle = i * 0.42;
    const y = 590 - i * 19;
    const reach = Math.cos(angle) * 104;
    const near = Math.sin(angle) > 0;
    const depth = 7 + 6 * Math.abs(Math.sin(angle));
    const tone = near ? '#5a4a37' : '#352c21';
    const step = [
      [130, y],
      [130 + reach, y - 3],
      [130 + reach * 0.98, y + depth],
      [130, y + depth - 1],
    ];
    const rail = pen.line(
      [
        [130 + reach, y],
        [130 + reach, y - 62],
      ],
      near ? '#40352a' : '#2a231b',
      3,
    );
    const next = Math.cos(angle + 0.42) * 104;
    const hand =
      i < steps - 1
        ? stroke(
            `M${130 + reach} ${y - 62}L${130 + next} ${y - 81}`,
            near ? '#6d5b43' : '#2a231b',
            5,
          )
        : '';
    const one = pen.shape(step, tone, { line: 2.2 }) + rail + hand;
    if (near) front += one;
    else back += one;
  }
  const pole =
    pen.box(122, 40, 16, 556, '#4e4030', { line: 2.6 }) +
    pen.line(
      [
        [133, 50],
        [133, 590],
      ],
      '#7b684b',
      2,
    );
  return {
    w: 260,
    h: 602,
    pivot: [130, 598],
    scale: 0.75,
    grade: 0.4,
    body: back + pole + front,
  };
}

/** Someone in stone who stopped reading. The hood is empty. */
function reader() {
  const pen = new Pen(30);
  const stone = '#69685a';
  const dark = '#33342c';
  const light = '#8f8f7a';
  let out = pen.box(8, 372, 164, 46, stone, { line: 3, bump: 2 });
  out += pen.box(20, 352, 140, 22, '#5a594d', { line: 3, bump: 1.6 });
  out += path(
    'M34 354Q44 250 40 180Q36 120 62 92Q66 34 92 22Q122 34 124 92Q148 122 144 182Q140 260 150 354Z',
    stone,
    `stroke="${INK}" stroke-width="3.4"`,
  );
  for (const d of [
    'M58 352Q66 262 60 206',
    'M84 352Q84 280 78 226',
    'M110 352Q104 280 112 224',
    'M132 350Q124 262 130 206',
  ]) {
    out += stroke(d, dark, 6);
    out += stroke(d, light, 1.8, 'transform="translate(6 0)" opacity=".7"');
  }
  out += path('M70 90Q70 48 92 38Q114 48 114 90Q92 116 70 90Z', '#0d0e0b');
  out += stroke('M64 92Q66 38 92 25Q100 28 106 36', light, 2.4);
  out += path(
    'M40 176Q58 206 88 208L90 190Q64 184 56 150Z',
    '#5f5e51',
    `stroke="${INK}" stroke-width="2.6"`,
  );
  out += path(
    'M144 176Q126 206 98 208L96 190Q120 184 128 150Z',
    '#5f5e51',
    `stroke="${INK}" stroke-width="2.6"`,
  );
  out += path(
    'M50 186Q72 174 92 190Q112 174 134 186L132 210Q112 200 92 214Q72 200 52 210Z',
    '#a9a58a',
    `stroke="${INK}" stroke-width="2.8"`,
  );
  out += stroke('M92 190V213', dark, 2.4);
  for (const [x, y, length] of [
    [80, 92, 92],
    [98, 96, 150],
    [106, 90, 60],
  ])
    out += drip(pen, x, y, 7, length, '#141612');
  return {
    w: 180,
    h: 422,
    pivot: [90, 416],
    scale: 0.8,
    grade: 0.34,
    body: out,
  };
}

function globe() {
  const wood = '#4e4030';
  const out = [
    stroke('M70 132V178M34 186L70 168L106 186', INK, 13),
    stroke('M70 132V178M34 186L70 168L106 186', wood, 8),
    `<circle cx="70" cy="72" r="54" fill="#5f6653" stroke="${INK}" stroke-width="3"/>`,
    path(
      'M40 40Q58 30 66 44Q60 62 48 66Q34 60 40 40ZM76 60Q100 52 108 74Q100 104 86 100Q80 82 72 78Z',
      '#83805f',
    ),
    path(
      'M70 126A54 54 0 0 1 28 38A62 62 0 0 0 98 118A54 54 0 0 1 70 126Z',
      '#23261d',
      'opacity=".7"',
    ),
    stroke('M70 10A62 62 0 0 1 70 134', INK, 10),
    stroke('M70 10A62 62 0 0 1 70 134', '#7b684b', 5),
  ].join('');
  return {
    w: 140,
    h: 194,
    pivot: [70, 190],
    scale: 0.8,
    grade: 0.34,
    body: at(0, 0, out, 0),
  };
}

const chain = (x, from, to, color) => {
  let out = '';
  for (let y = from, i = 0; y < to; y += 13, i++) {
    out +=
      i % 2
        ? stroke(`M${x} ${y}v12`, color, 4)
        : `<ellipse cx="${x}" cy="${y + 6}" rx="4.5" ry="8" fill="none" stroke="${color}" stroke-width="3"/>`;
  }
  return out;
};

/** Hangs from the ceiling, with a crust of old wax. */
function chandelier() {
  const pen = new Pen(5);
  const iron = '#2c2720';
  let out = chain(130, 0, 190, iron);
  out += stroke('M130 188L36 262M130 188L224 262M130 188V262', iron, 5);
  out += `<ellipse cx="130" cy="268" rx="112" ry="19" fill="none" stroke="${INK}" stroke-width="14"/><ellipse cx="130" cy="268" rx="112" ry="19" fill="none" stroke="#51473a" stroke-width="8"/>`;
  const candles = [
    [22, 26],
    [62, 16],
    [104, 30],
    [152, 22],
    [196, 13],
    [238, 28],
  ];
  for (const [x, tall] of candles) {
    out += pen.box(x - 6, 262 - tall, 12, tall, '#9c9478', { line: 2.2 });
    out += drip(pen, x - 2, 263, 6, pen.between(12, 40), '#9c9478');
  }
  return {
    w: 260,
    h: 312,
    pivot: [130, 0],
    scale: 0.75,
    grade: 0.1,
    flames: candles.map(([x, tall]) => [x, 262 - tall]),
    body: out,
  };
}

/** Stone post beside the door of the final room. */
function post() {
  const pen = new Pen(64);
  let out = pen.box(24, 0, 82, 606, '#4a473c', { line: 3.4 });
  for (let y = 0; y < 600; y += 74) {
    out += pen.box(20, y, 90, 68, mix('#4c493e', '#5d594b', pen.next()), {
      line: 2.6,
      bump: 2.4,
    });
    out += pen.line(
      [
        [26, y + 6],
        [102, y + 6],
      ],
      '#7d7862',
      1.8,
      { opacity: 0.6 },
    );
  }
  out += pen.box(6, 548, 118, 58, '#4a473c', { line: 3.4, bump: 2 });
  for (const x of [40, 62, 84])
    out += drip(pen, x, 0, 13, pen.between(160, 420), '#1b1f20');
  return {
    w: 130,
    h: 610,
    pivot: [65, 604],
    scale: 0.75,
    grade: 0.3,
    body: out,
  };
}

/** The door: a bookcase with an iron frame that falls from above. */
function gate() {
  const pen = new Pen(19);
  const [w, h] = [150, 620];
  const iron = '#4b5252';
  const shine = '#8d9997';
  let out = pen.box(4, 0, w - 8, h - 22, '#12100c', { line: 4 });
  // The shelves that it was made from, still full.
  for (let y = 116; y < h - 20; y += 118) {
    out += books(pen, 14, w - 14, y, 96, 0.9);
    out += pen.box(6, y, w - 12, 13, '#51432f', { line: 2.6 });
  }
  for (let x = 0; x < w; x += 34.5) {
    out += pen.box(x, 0, 11, h - 16, iron, { line: 3 });
    out += pen.line(
      [
        [x + 3, 4],
        [x + 3, h - 24],
      ],
      shine,
      2.2,
    );
    out += path(
      `M${x - 3} ${h - 22}H${x + 14}L${x + 5.5} ${h}Z`,
      iron,
      `stroke="${INK}" stroke-width="3"`,
    );
  }
  for (let y = 60; y < h - 20; y += 118) {
    out += pen.box(-3, y, w + 6, 13, iron, { line: 3 });
    out += stroke(`M0 ${y + 3.5}H${w}`, shine, 1.8);
    for (let x = 5.5; x < w; x += 34.5) {
      out += `<circle cx="${x}" cy="${y + 6.5}" r="4.4" fill="${shine}" stroke="${INK}" stroke-width="2"/>`;
    }
  }
  return {
    w: w + 12,
    h: h + 6,
    pivot: [6 + w / 2, h],
    scale: 0.8,
    body: at(6, 0, out),
  };
}

/** Where the mouse comes back. Pale light, as gold belongs to the mouse. */
function inkwell() {
  const pen = new Pen(3);
  let out = lyingBook(pen, 4, 122, 112, 17, '#4b4438', 0.4);
  out += lyingBook(pen, 14, 105, 94, 13, '#3f4638', 0.4);
  out += path(
    'M24 92Q18 58 44 50L46 40H76L78 50Q104 58 98 92Z',
    '#20282a',
    `stroke="${INK}" stroke-width="4"`,
  );
  out += path('M32 86Q30 62 50 56H64Q46 66 46 86Z', '#5d6f70', 'opacity=".75"');
  out += stroke('M91 82Q94 66 82 58', '#a7b8b2', 3);
  out += pen.box(40, 30, 42, 11, '#39423f', { line: 3 });
  out += stroke('M46 33H76', '#97a69e', 2);
  out += drip(pen, 86, 52, 7, 34, '#0f1213');
  return { w: 124, h: 126, pivot: [61, 122], scale: 1, body: out };
}

/** The monster is not here yet: only what it sleeps in. */
function cocoon() {
  const pen = new Pen(93);
  const [cx, top, bottom] = [150, 280, 604];
  const jitter = (reach) => pen.between(-reach, reach);
  let out = '';
  for (let i = 0; i < 8; i++) {
    const x = cx + (i - 3.5) * 11;
    const points = [
      [cx + (i - 3.5) * 40 + jitter(22), -8],
      [x + jitter(20), 90 + jitter(20)],
      [x + jitter(14), 190],
      [cx + (i - 3.5) * 15, top + 60],
    ];
    out += sinew(points, pen.between(5, 15));
  }
  // It hangs crooked: wide shoulders, then a tail that touches the ground.
  const belly = `M${cx - 24} ${top - 14}C${cx - 116} ${top + 14} ${cx - 134} ${top + 120} ${cx - 112} ${top + 196}C${cx - 96} ${bottom - 60} ${cx - 72} ${bottom - 30} ${cx - 92} ${bottom}H${cx + 88}C${cx + 64} ${bottom - 40} ${cx + 118} ${top + 230} ${cx + 126} ${top + 150}C${cx + 134} ${top + 60} ${cx + 82} ${top + 4} ${cx + 22} ${top - 14}Z`;
  out += path(belly, '#101311', 'stroke="#0b0d0c" stroke-width="6"');
  // Bands that cross and tie it, never side by side.
  const bands = [
    [-134, 76, 40, 20, 142, 128, 26],
    [140, 50, -20, 96, -146, 160, 30],
    [-146, 116, 10, 190, 134, 210, 24],
    [146, 164, 0, 214, -134, 230, 28],
    [-130, 268, -10, 250, 122, 290, 22],
    [-34, -10, -92, 90, -84, 250, 20],
    [30, -8, 96, 110, 74, 262, 18],
  ];
  // The bands go around the body, so they end where it does.
  out += `<clipPath id="belly"><path d="${belly}"/></clipPath><g clip-path="url(#belly)">`;
  for (const [ax, ay, mx, my, bx, by, wide] of bands) {
    const d = `M${cx + ax} ${top + ay}Q${cx + mx} ${top + my} ${cx + bx} ${top + by}`;
    out += stroke(d, '#0b0d0c', wide + 5);
    out += stroke(d, '#1d2220', wide);
    out += stroke(
      d,
      '#39413c',
      wide * 0.24,
      `transform="translate(-1 ${-wide * 0.24})"`,
    );
    out += stroke(
      d,
      BLOT_RIM,
      1.4,
      `transform="translate(-1 ${-wide * 0.38})" opacity=".5"`,
    );
  }
  out += '</g>';
  out += at(
    cx - 74,
    top + 96,
    lyingBook(pen, -28, 8, 56, 16, undefined, 0.5),
    -34,
  );
  out += at(
    cx + 88,
    top + 236,
    lyingBook(pen, -26, 8, 50, 16, undefined, 0.5),
    48,
  );
  // A tear in the ink, and something awake behind it.
  out += path(
    `M${cx - 62} ${top + 100}Q${cx - 6} ${top + 66} ${cx + 60} ${top + 92}Q${cx + 10} ${top + 126} ${cx - 62} ${top + 100}Z`,
    '#050605',
    'stroke="#0b0d0c" stroke-width="5"',
  );
  out += eye(cx - 24, top + 97, 14, 8) + eye(cx + 24, top + 93, 9, -14);
  for (const [x, length] of [
    [-92, 60],
    [-52, 44],
    [46, 70],
    [102, 52],
  ]) {
    out += drip(pen, cx + x, top + 196, 8, length, '#0b0d0c');
  }
  for (const [from, to] of [
    [-70, -142],
    [-46, -104],
    [50, 108],
    [70, 146],
  ]) {
    const way = Math.sign(to);
    out += path(
      `M${cx + from} ${bottom - 44}Q${cx + from + way * 14} ${bottom - 12} ${cx + to} ${bottom + 2}H${cx + from - way * 24}Z`,
      '#1d2220',
      'stroke="#0b0d0c" stroke-width="3"',
    );
  }
  return { w: 300, h: 610, pivot: [cx, 604], scale: 0.9, body: out };
}

/** Ink that crawls along the ceiling and hangs between the shelves. */
function web(seed, w) {
  const pen = new Pen(seed);
  const color = '#151816';
  let out = '';
  for (let i = 0; i < 9; i++) {
    const a = pen.between(-20, w * 0.7);
    const b = a + pen.between(w * 0.2, w * 0.45);
    const low = pen.between(70, 230);
    const d = `M${a.toFixed(1)} -10Q${((a + b) / 2 + pen.between(-50, 50)).toFixed(1)} ${(low * 1.5).toFixed(1)} ${b.toFixed(1)} -10`;
    out += stroke(d, color, pen.between(3, 11));
    out += stroke(
      d,
      '#56605a',
      1.2,
      'transform="translate(-2 -1)" opacity=".55"',
    );
  }
  for (let i = 0; i < w / 34; i++) {
    const x = pen.between(20, w - 20);
    out += drip(pen, x, 0, pen.between(9, 26), pen.between(50, 270), color);
  }
  return { w, h: 320, pivot: [w / 2, 0], scale: 0.8, body: out };
}

/** Two slits that watch from the dark between the books. */
const slit = (x, y, w, tilt) =>
  at(
    x,
    y,
    path(`M${-w} 0Q0 ${-w * 0.55} ${w} 0Q0 ${w * 0.4} ${-w} 0Z`, '#cfdbab') +
      `<ellipse rx="${w * 0.13}" ry="${w * 0.24}" fill="#0a0b09"/>`,
    tilt,
  );
const dot = (x, y, size) =>
  `<circle cx="${x}" cy="${y}" r="${size}" fill="#c4cfa4"/><circle cx="${x + size * 0.2}" cy="${y}" r="${size * 0.42}" fill="#0a0b09"/>`;
/** Others that look from the dark: each one is a different creature. */
const stare = (w, h, eyes) => ({
  ...{ w, h, pivot: [w / 2, h / 2], scale: 1 },
  body: `${radial('w', [
    [0, '#0a0b09', 0.95],
    [0.6, '#0a0b09', 0.75],
    [1, '#0a0b09', 0],
  ])}<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="url(#w)"/>${eyes}`,
});

const watcher = () => ({
  ...{ w: 80, h: 44, pivot: [40, 22], scale: 1 },
  body: `${radial('w', [
    [0, '#0a0b09', 0.95],
    [0.5, '#0a0b09', 0.7],
    [1, '#0a0b09', 0],
  ])}<ellipse cx="40" cy="22" rx="40" ry="22" fill="url(#w)"/>${path('M20 19Q29 17 36 25Q26 27 20 19Z', '#cfdbab')}${path('M60 19Q51 17 44 25Q54 27 60 19Z', '#cfdbab')}`,
});

/** Broken side of a gap, below the edge of the ground. */
function lip(seed) {
  const pen = new Pen(seed);
  let out = '';
  // The last slab hangs over the water, broken and with its own lit edge.
  const hang = pen.between(12, 18);
  const slab = [
    [-3, 1],
    [hang - 6, 3],
    [hang, 7],
    [hang - 4, 13],
    [hang * 0.45, 18],
    [-3, 23],
  ];
  out += pen.shape(slab, '#3a332a', { line: 2.6, bump: 1.6, step: 5 });
  out += pen.line(
    [
      [-2, 3],
      [hang - 7, 5],
      [hang - 3, 8],
    ],
    '#b9ae8b',
    3,
  );
  let y = 20;
  // Stones and books that stick out, each one broken in its own way.
  while (y < 122) {
    const tall = pen.between(9, 27);
    const reach = pen.between(5, 27);
    const buried = tall < 15;
    const tone = mix(
      pen.pick(buried ? ['#4d4032', '#3f4335', '#443f45'] : [STONE, '#3d372e']),
      '#0f0d0a',
      0.12 + 0.3 * pen.next(),
    );
    const side = [];
    for (let k = 0; k <= 4; k++) {
      side.push([
        reach * (k === 0 || k === 4 ? 0.8 : 1) + pen.between(-3.5, 3.5),
        y + (tall * k) / 4,
      ]);
    }
    out += pen.shape([[-2, y], ...side, [-2, y + tall]], tone, {
      line: 2.6,
      bump: buried ? 0.5 : 1.8,
      step: 7,
    });
    out += pen.line(
      [
        [0, y + 2.6],
        [side[0][0] - 3, y + 2.6],
      ],
      mix(tone, '#b7ad8c', 0.35),
      1.4,
    );
    y += tall - 1;
  }
  for (let i = 0; i < 9; i++) {
    const x = pen.between(0, 21) * pen.next();
    const long = pen.between(10, 60);
    const bend = pen.between(-7, 9);
    out += stroke(
      `M${x.toFixed(1)} 9q${bend.toFixed(1)} ${(long / 2).toFixed(1)} ${(bend * 0.4).toFixed(1)} ${long.toFixed(1)}`,
      pen.pick(['#4c5440', '#3c4233', '#33291d']),
      pen.between(1.3, 3),
    );
  }
  return { w: 46, h: 126, pivot: [2, 0], scale: 1, body: at(2, 0, out) };
}

const WAX = '#d3c8a6';

/** A candle on (x, y) that has melted for years. */
function candle(pen, x, y, w, h) {
  const half = w / 2;
  let out = path(
    `M${x - half - 7} ${y}Q${x - half - 3} ${y - 6} ${x - half} ${y - 8}V${y - h}Q${x} ${y - h - 4} ${x + half} ${y - h + 2}V${y - 9}Q${x + half + 5} ${y - 6} ${x + half + 8} ${y}Z`,
    WAX,
    `stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
  );
  out += path(
    `M${x + half * 0.2} ${y - h + 3}H${x + half - 1}V${y - 8}L${x + half + 4} ${y - 2}H${x}Z`,
    '#948a6b',
    'opacity=".8"',
  );
  for (let i = 0; i < 3; i++) {
    const at_ = pen.between(-half, half * 0.8);
    out += drip(
      pen,
      x + at_,
      y - h + 2,
      4.5,
      h * pen.between(0.25, 0.7),
      '#e9e0c2',
    );
  }
  return out + stroke(`M${x} ${y - h}v-6`, INK, 2);
}

function candles() {
  const pen = new Pen(44);
  let out = lyingBook(pen, 6, 88, 92, 15, '#4c4434', 0.4);
  out += lyingBook(pen, 16, 73, 74, 12, '#454c3b', 0.4);
  out += candle(pen, 34, 61, 14, 26);
  out += candle(pen, 72, 62, 12, 16);
  out += candle(pen, 53, 63, 16, 42);
  out += candle(pen, 106, 89, 13, 24);
  return {
    ...{ w: 124, h: 92, pivot: [58, 88], scale: 0.9 },
    flames: [
      [34, 29],
      [72, 40],
      [53, 15],
      [106, 59],
    ],
    body: out,
  };
}

function stub() {
  const pen = new Pen(45);
  let out = `<ellipse cx="24" cy="36" rx="19" ry="5" fill="#4a4538" stroke="${INK}" stroke-width="2"/>`;
  out += candle(pen, 24, 35, 13, 20);
  return {
    ...{ w: 48, h: 44, pivot: [24, 40], scale: 1 },
    flames: [[24, 9]],
    body: out,
  };
}

/** An iron stand, taller than the mouse. */
function candelabra() {
  const pen = new Pen(46);
  const iron = '#39352c';
  const shine = '#7f7a66';
  const arms =
    'M80 262V74M80 150Q30 158 24 96M80 150Q130 158 136 96M80 128Q56 130 52 86M80 128Q104 130 108 86';
  let out = stroke('M80 250L44 276M80 250L116 276M80 250V278', INK, 11);
  out += stroke('M80 250L44 276M80 250L116 276M80 250V278', iron, 6);
  out += stroke(arms, INK, 10) + stroke(arms, iron, 5.6);
  out += stroke(arms, shine, 1.4, 'transform="translate(-1.6 0)"');
  for (const y of [178, 214]) {
    out += `<ellipse cx="80" cy="${y}" rx="9" ry="6" fill="${iron}" stroke="${INK}" stroke-width="2.4"/>`;
  }
  const tops = [
    [24, 96, 24],
    [52, 86, 15],
    [80, 74, 30],
    [108, 86, 21],
    [136, 96, 12],
  ];
  for (const [x, y, tall] of tops) {
    out += `<ellipse cx="${x}" cy="${y}" rx="14" ry="4.5" fill="${iron}" stroke="${INK}" stroke-width="2.2"/>`;
    out += candle(pen, x, y, 11, tall);
    out += drip(pen, x + 6, y + 2, 4.5, pen.between(12, 34), WAX);
  }
  return {
    ...{ w: 160, h: 284, pivot: [80, 278], scale: 0.85 },
    flames: tops.map(([x, y, tall]) => [x, y - tall - 5]),
    body: out,
  };
}

/** A cage of iron with one candle, on a long chain. */
function lantern() {
  const pen = new Pen(47);
  const iron = '#38352d';
  let out = chain(40, 0, 210, iron);
  out += path('M40 204L70 232H10Z', iron, `stroke="${INK}" stroke-width="3"`);
  out += stroke('M22 230L30 210', '#7f7a66', 2);
  out += path('M15 233H65L60 298H20Z', '#8a7a57', 'opacity=".35"');
  out += candle(pen, 40, 297, 14, 26);
  for (const [a, b] of [
    [15, 20],
    [65, 60],
    [40, 40],
  ]) {
    out +=
      stroke(`M${a} 233L${b} 298`, INK, 5) +
      stroke(`M${a} 233L${b} 298`, iron, 2.6);
  }
  out += pen.box(13, 296, 54, 10, iron, { line: 2.6 });
  out += drip(pen, 30, 306, 5, 18, WAX);
  return {
    ...{ w: 80, h: 330, pivot: [40, 0], scale: 0.8 },
    flames: [[40, 265]],
    body: out,
  };
}

/** Iron bowl on three chains, with old wood that still burns. */
function brazier() {
  const pen = new Pen(49);
  const iron = '#2b2625';
  let out = chain(60, 0, 212, iron);
  out += stroke('M60 210L14 288M60 210L106 288', INK, 5);
  out += stroke('M60 210L14 288M60 210L106 288', '#4a4442', 2.4);
  for (const [x, turn] of [
    [38, -14],
    [58, 4],
    [78, 17],
  ]) {
    out += `<rect x="${x - 6}" y="268" width="11" height="26" rx="2" fill="#2a1a15" stroke="${INK}" stroke-width="2.4" transform="rotate(${turn} ${x} 290)"/>`;
  }
  out += path(
    'M8 288H112Q108 322 78 332L82 342H38L42 332Q12 322 8 288Z',
    iron,
    `stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"`,
  );
  out += stroke('M15 293H105', '#8b5a4c', 2.4);
  out += stroke('M20 303Q28 320 46 327', '#6a5a55', 2);
  for (const x of [26, 49, 72, 95]) {
    out += `<circle cx="${x}" cy="299" r="2.6" fill="#6a5a55"/>`;
  }
  out +=
    drip(pen, 47, 340, 6, 20, '#17130f') + drip(pen, 70, 340, 5, 12, '#17130f');
  return {
    ...{ w: 120, h: 368, pivot: [60, 0], scale: 0.8 },
    flames: [[60, 288]],
    body: out,
  };
}

/** Somebody was still writing here. */
function desk() {
  const pen = new Pen(48);
  const wood = '#5a4935';
  const dark = '#2c241a';
  let out = '';
  for (const x of [22, 212]) {
    out += pen.box(x, 74, 15, 126, wood, { line: 2.8 });
    out += pen.box(x + 2, 84, 5, 110, dark);
  }
  out += pen.box(30, 150, 186, 10, dark, { line: 2.4 });
  out += pen.box(14, 74, 222, 30, wood, { line: 3 });
  out += pen.box(82, 81, 84, 17, dark, { line: 2 });
  out += `<circle cx="124" cy="89" r="3.4" fill="#8d8265"/>`;
  out += pen.box(4, 64, 242, 12, '#6b583f', { line: 3 });
  out += stroke('M10 67H238', '#978260', 1.8);
  // Open book, pages that fall over the edge, ink pots and a skull of paper.
  out += path(
    'M70 63Q92 48 116 58Q140 46 166 60L164 66Q140 56 117 66Q92 58 72 67Z',
    '#bcb18f',
    `stroke="${INK}" stroke-width="2.4"`,
  );
  out += stroke('M80 60Q96 53 110 60M124 60Q140 52 156 60', '#6b6250', 1.4);
  out += at(180, 64, pen.box(0, 0, 30, 44, '#b0a583', { line: 2 }), 9);
  out += stroke('M184 76l18 3M183 84l18 3M182 92l12 2', '#6b6250', 1.4);
  out += path(
    'M34 63V50Q28 46 32 40H48Q52 46 46 50V63Z',
    '#22292a',
    `stroke="${INK}" stroke-width="2.4"`,
  );
  out += stroke('M44 42Q52 20 68 6M52 24Q62 20 66 10', '#a7a695', 2.4);
  out += candle(pen, 204, 64, 14, 30);
  for (const x of [196, 210])
    out += drip(pen, x, 65, 6, pen.between(18, 40), WAX);
  out += lyingBook(pen, 60, 150, 70, 16) + lyingBook(pen, 66, 134, 58, 13);
  return {
    ...{ w: 250, h: 204, pivot: [125, 200], scale: 0.85, grade: 0.14 },
    flames: [[204, 28]],
    body: out,
  };
}

/** Whoever it was, somebody scratched the face out. */
function portrait() {
  const pen = new Pen(49);
  let out = stroke('M70 4L22 40M70 4L118 40', '#4a4233', 2.4);
  out += pen.box(8, 38, 124, 156, '#5d4c35', { line: 3.4, bump: 1.6 });
  out += pen.box(14, 44, 112, 144, '#7c6a4a', { line: 1.6 });
  out += pen.box(24, 54, 92, 124, '#23261f', { line: 2.6 });
  out += path(
    'M34 178Q36 134 58 126Q44 108 52 86Q70 66 88 86Q96 108 82 126Q104 134 106 178Z',
    '#4c4b3e',
  );
  out += path(
    'M54 88Q70 70 86 88Q92 106 82 120Q70 128 58 120Q48 106 54 88Z',
    '#8c866d',
  );
  for (let i = 0; i < 9; i++) {
    const y = pen.between(80, 124);
    out += stroke(
      `M${pen.between(38, 56).toFixed(1)} ${y.toFixed(1)}L${pen.between(82, 104).toFixed(1)} ${(y + pen.between(-22, 22)).toFixed(1)}`,
      '#0d0e0b',
      pen.between(2, 4.5),
    );
  }
  out +=
    drip(pen, 62, 104, 8, 60, '#0d0e0b') + drip(pen, 78, 100, 7, 84, '#0d0e0b');
  return {
    w: 140,
    h: 200,
    pivot: [70, 4],
    scale: 0.75,
    grade: 0.12,
    body: out,
  };
}

/** Sheets that nobody picked up. They lie flat: nothing to step on. */
function sheets() {
  const pen = new Pen(50);
  let out = '';
  for (let i = 0; i < 9; i++) {
    const [x, y] = [pen.between(6, 170), pen.between(15, 27)];
    const w = pen.between(20, 34);
    const lean = pen.between(-9, 9);
    out += path(
      `M${x.toFixed(1)} ${y.toFixed(1)}q${(w / 2).toFixed(1)} -7 ${w.toFixed(1)} ${(-lean / 4).toFixed(1)}l${lean.toFixed(1)} 6q${(-w / 2).toFixed(1)} -5 ${(-w).toFixed(1)} 1z`,
      mix('#8f8667', '#5f583f', pen.next()),
      `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`,
    );
  }
  return {
    w: 214,
    h: 36,
    pivot: [107, 32],
    scale: 0.8,
    grade: 0.12,
    body: out,
  };
}

/** Absorbable ink: the only blue of the level. */
function puddle(full) {
  const body =
    'M4 15Q8 6 34 8Q52 2 82 6Q112 1 140 6Q170 3 188 8Q206 9 210 16Q206 25 178 24Q156 31 124 27Q92 33 62 26Q20 28 4 15Z';
  const out = full
    ? path(body, '#12283f', 'stroke="#0d1620" stroke-width="3"') +
      path(
        'M14 15Q22 9 44 11Q78 6 108 9Q150 5 182 11Q200 12 200 16Q186 21 150 21Q100 27 62 21Q24 22 14 15Z',
        '#2f5d8a',
      ) +
      stroke('M26 13Q60 8 104 10M128 9Q160 7 184 12', '#a9cdec', 2.2)
    : path(body, '#171b20', 'opacity=".5"') +
      stroke(body, '#33475a', 2, 'stroke-dasharray="14 9"');
  return { w: 214, h: 34, pivot: [107, 14], scale: 1, body: out };
}

/** Out of focus, between the player and the level. */
const near = (w, h, pivot, body) => ({
  ...{ w, h, pivot, scale: 0.4, blur: 2.6 },
  body,
});
const SHADE = '#0b0a08';

function nearBooks(seed, w) {
  const pen = new Pen(seed);
  let out = '';
  let x = 16;
  while (x < w - 40) {
    const hill = Math.sin((Math.PI * x) / w);
    if (pen.chance(0.55)) {
      const wide = pen.between(18, 32);
      const tall = pen.between(46, 70) + 38 * hill;
      out += at(
        x,
        150,
        pen.box(0, -tall, wide, tall + 20, SHADE),
        pen.between(-5, 12),
      );
      x += wide + 3;
    } else {
      const wide = pen.between(70, 120);
      let y = 150;
      for (let i = pen.pick([2, 3, 4]); i > 0; i--) {
        const tall = pen.between(15, 24);
        out += pen.box(x + pen.between(-7, 7), y - tall, wide, tall + 1, SHADE);
        y -= tall + 2;
      }
      x += wide + 8;
    }
  }
  return near(w, 150, [w / 2, 150], out);
}

function nearRoof(seed, w) {
  const pen = new Pen(seed);
  let out = path(
    `M0 0H${w}V6Q${w * 0.8} 34 ${w * 0.62} 20Q${w * 0.4} 46 ${w * 0.22} 18Q${w * 0.1} 30 0 6Z`,
    SHADE,
  );
  for (let i = 0; i < w / 48; i++) {
    out += drip(
      pen,
      pen.between(30, w - 30),
      8,
      pen.between(10, 26),
      pen.between(24, 96),
      SHADE,
    );
  }
  out += chain(w * 0.3, 0, 118, SHADE) + chain(w * 0.72, 0, 84, SHADE);
  out += at(
    w * 0.72,
    84,
    pen.box(-15, 0, 30, 38, SHADE) + stroke('M-15 2Q0 -18 15 2', SHADE, 4),
  );
  return near(w, 140, [w / 2, 0], out);
}

export const PIECES = {
  'near-a': shelf(
    101,
    { w: 300, h: 560, rows: 5, broken: 2, top: 'peak', ink: 1 },
    0.9,
    0.2,
  ),
  'near-b': shelf(
    202,
    { w: 430, h: 470, rows: 4, bays: 2, top: 'arch' },
    0.9,
    0.2,
  ),
  'near-c': shelf(
    303,
    { w: 220, h: 610, rows: 6, top: 'ruin', ink: 4 },
    0.9,
    0.2,
  ),
  'near-d': shelf(
    404,
    {
      w: 380,
      h: 390,
      rows: 3,
      bays: 2,
      broken: 1,
      top: 'ruin',
      ink: 2,
      full: 0.74,
    },
    0.9,
    0.2,
  ),
  'near-e': shelf(
    828,
    { w: 310, h: 540, rows: 5, broken: 3, top: 'ruin', ink: 2, full: 0.8 },
    0.9,
    0.2,
  ),
  'near-f': shelf(
    909,
    { w: 250, h: 590, rows: 6, top: 'arch', ink: 1 },
    0.9,
    0.2,
  ),
  'near-g': shelf(
    117,
    { w: 440, h: 540, rows: 5, bays: 2, broken: 0, top: 'peak', ink: 3 },
    0.9,
    0.2,
  ),
  'far-a': shelf(505, { w: 260, h: 600, rows: 7, top: 'arch' }, 0.5, 0.66),
  'far-b': shelf(
    606,
    { w: 460, h: 520, rows: 6, bays: 3, top: 'peak' },
    0.5,
    0.66,
  ),
  'far-c': shelf(
    707,
    { w: 200, h: 660, rows: 8, broken: 4, top: 'ruin' },
    0.5,
    0.64,
  ),
  ladder: ladder(),
  stair: stair(),
  reader: reader(),
  globe: globe(),
  chandelier: chandelier(),
  post: post(),
  'heap-a': heap(21, 190, 9),
  'heap-b': heap(22, 130, 6),
  'fallen-a': solid(256, 90, fallen, 31),
  'fallen-b': solid(256, 90, fallen, 32),
  'tomes-low': solid(192, 90, tomes, 33),
  'tomes-high': solid(192, 180, tomes, 36),
  'blot-thin': blot(51, 96, 360, [], 6),
  'blot-thin-1': cracks(61, 96, 360, [
    [30, 0, 1.4, 220],
    [92, 250, 3.4, 120],
  ]),
  'blot-big': blot(
    52,
    128,
    400,
    [
      [50, 142, 22, 10],
      [96, 108, 11, -12],
      [92, 182, 9, 24],
      [36, 88, 7, -6],
    ],
    8,
  ),
  'blot-big-1': cracks(62, 128, 400, [
    [40, 0, 1.4, 210],
    [2, 250, 0.3, 90],
  ]),
  'blot-big-2': cracks(63, 128, 400, [
    [96, 396, -1.8, 300],
    [126, 60, 2.6, 150],
    [4, 330, -0.5, 130],
  ]),
  gate: gate(),
  inkwell: inkwell(),
  cocoon: cocoon(),
  'web-a': web(81, 760),
  'web-b': web(84, 520),
  watcher: watcher(),
  'watcher-one': stare(96, 66, slit(48, 33, 24, -8)),
  'watcher-round': stare(64, 40, dot(24, 20, 5.5) + dot(41, 21, 4.2)),
  'watcher-many': stare(
    110,
    76,
    dot(30, 40, 5) +
      dot(46, 28, 7) +
      dot(66, 32, 5.5) +
      dot(80, 45, 3.6) +
      dot(52, 48, 3),
  ),
  'watcher-tall': stare(56, 90, slit(28, 32, 12, 74) + slit(30, 60, 9, 104)),
  candles: candles(),
  stub: stub(),
  candelabra: candelabra(),
  lantern: lantern(),
  brazier: brazier(),
  desk: desk(),
  portrait: portrait(),
  sheets: sheets(),
  'lip-a': lip(17),
  'lip-b': lip(23),
  puddle: puddle(true),
  'puddle-dry': puddle(false),
  'front-books-a': nearBooks(71, 520),
  'front-books-b': nearBooks(72, 360),
  'front-roof-a': nearRoof(73, 620),
  'front-roof-b': nearRoof(74, 440),
  beam: {
    ...{ w: 420, h: 640, pivot: [320, 0], scale: 0.3, blur: 12 },
    body: '<defs><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#dfe5c4" stop-opacity=".5"/><stop offset=".85" stop-color="#dfe5c4" stop-opacity="0"/></linearGradient></defs><path d="M280 0H360L240 620H40Z" fill="url(#b)"/>',
  },
  // Behind the texts, so that they can be read over any window.
  plate: {
    ...{ w: 900, h: 130, pivot: [450, 65], scale: 0.25, blur: 14 },
    body: '<path d="M70 64Q200 34 450 36Q700 30 830 62Q700 98 450 94Q200 100 70 64Z" fill="#0e0e0b" opacity=".78"/>',
  },
  drop: {
    ...{ w: 24, h: 24, pivot: [12, 12], scale: 1 },
    body: '<path d="M12 2Q20 12 19 16A7 7 0 0 1 5 16Q4 12 12 2Z" fill="#1a2023"/>',
  },
  splash: {
    ...{ w: 20, h: 20, pivot: [10, 10], scale: 1 },
    body: '<circle cx="10" cy="10" r="7" fill="#aeb8a0"/>',
  },
  page: {
    ...{ w: 48, h: 36, pivot: [24, 18], scale: 1, grade: 0.2 },
    body: `<path d="M5 10Q17 1 27 9Q35 15 44 10L41 28Q32 33 23 26Q14 20 6 27Z" fill="#c9bf9d"/><path d="M27 9Q35 15 44 10L41 28Q32 33 23 26Q28 18 27 9Z" fill="#a59b7c"/><path d="M10 14Q17 9 23 13M10 18Q17 13 23 17M10 22Q16 17 22 21" stroke="#6b6250" stroke-width="1.2" fill="none"/>`,
  },
};
