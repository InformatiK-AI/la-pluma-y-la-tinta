// Volume for the drawings: light from the top left, shadow under and to the
// right of everything that stands out, and carved shapes. It gives SVG text.
const LIGHT = '#f6e6bd';
const DARK = '#080604';

const gradient = (id, down, stops) =>
  `<linearGradient id="${id}"${down ? ' x2="0" y2="1"' : ''}>${stops.map(([at, color, opacity]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')}</linearGradient>`;

/** Every drawing has them: see `wash`. */
export const SHADING = `<defs>${[
  // A round thing that stands, like a spine or a column.
  gradient('round', false, [
    [0, DARK, 0.42],
    [0.12, DARK, 0.05],
    [0.28, LIGHT, 0.26],
    [0.5, LIGHT, 0],
    [0.62, DARK, 0.06],
    [1, DARK, 0.66],
  ]),
  // A round thing that lies, like a moulding or a rail.
  gradient('roll', true, [
    [0, LIGHT, 0.2],
    [0.22, LIGHT, 0.32],
    [0.5, LIGHT, 0],
    [1, DARK, 0.68],
  ]),
  // A hollow that lies: the light falls in its lower half.
  gradient('cove', true, [
    [0, DARK, 0.6],
    [0.6, DARK, 0.12],
    [1, LIGHT, 0.2],
  ]),
  // Shadow of what is above, on the left and on the right.
  gradient('under', true, [
    [0, DARK, 0.86],
    [0.35, DARK, 0.42],
    [1, DARK, 0],
  ]),
  gradient('beside', false, [
    [0, DARK, 0.74],
    [1, DARK, 0],
  ]),
  gradient('before', false, [
    [0, DARK, 0],
    [1, DARK, 0.7],
  ]),
  // Less light near the ground.
  gradient('foot', true, [
    [0, DARK, 0],
    [1, DARK, 0.62],
  ]),
].join('')}</defs>`;

const n = (value) => Math.round(value * 10) / 10;

/** Light or shadow over an area. `kind` is one of the gradients of SHADING. */
export const wash = (x, y, w, h, kind, opacity = 1) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="url(#${kind})"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

export const poly = (points, fill, rest = '') =>
  `<path d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z" fill="${fill}" ${rest}/>`;

const rule = (d, light, width, opacity) =>
  `<path d="${d}" fill="none" stroke="${light ? LIGHT : DARK}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;

/** Edges cut at an angle: light above and on the left, dark on the others. */
export function bevel(x, y, w, h, size = 3, strength = 1) {
  const [r, b] = [x + w, y + h];
  const side = (points, light, opacity) =>
    poly(points, light ? LIGHT : DARK, `opacity="${n(opacity * 100) / 100}"`);
  return [
    [
      [
        [x, y],
        [r, y],
        [r - size, y + size],
        [x + size, y + size],
      ],
      1,
      0.34,
    ],
    [
      [
        [x, y],
        [x + size, y + size],
        [x + size, b - size],
        [x, b],
      ],
      1,
      0.16,
    ],
    [
      [
        [r, y],
        [r, b],
        [r - size, b - size],
        [r - size, y + size],
      ],
      0,
      0.42,
    ],
    [
      [
        [x, b],
        [x + size, b - size],
        [r - size, b - size],
        [r, b],
      ],
      0,
      0.58,
    ],
  ]
    .map(([points, light, opacity]) => side(points, light, opacity * strength))
    .join('');
}

/** A panel sunk in the wood: its edges are lit the other way round. */
export const sunk = (x, y, w, h, fill, size = 3) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>` +
  poly(
    [
      [x, y],
      [x + w, y],
      [x + w - size, y + size],
      [x + size, y + size],
      [x + size, y + h - size],
      [x, y + h],
    ],
    DARK,
    'opacity=".7"',
  ) +
  poly(
    [
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x + size, y + h - size],
      [x + w - size, y + h - size],
      [x + w - size, y + size],
    ],
    LIGHT,
    'opacity=".24"',
  );

/** Carved scroll. `way` 1 turns to the right and -1 to the left. */
export function volute(x, y, r, way, fill, line) {
  const s = (v) => n(x + way * v);
  return (
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${line}" stroke-width="2"/>` +
    rule(
      `M${s(-r * 0.7)} ${n(y + r * 0.1)}A${n(r * 0.72)} ${n(r * 0.72)} 0 0 ${way > 0 ? 1 : 0} ${s(r * 0.66)} ${n(y)}A${n(r * 0.5)} ${n(r * 0.5)} 0 0 ${way > 0 ? 1 : 0} ${s(-r * 0.24)} ${n(y + r * 0.12)}`,
      true,
      1.5,
      0.55,
    ) +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.22)}" fill="${DARK}"/>`
  );
}

/** Bracket that holds a cornice: a scroll above and a small one below. */
export function bracket(x, y, w, h, fill, line) {
  const r = w / 2;
  return (
    `<path d="M${n(x)} ${n(y)}h${n(w)}q${n(w * 0.1)} ${n(h * 0.42)} ${n(-w * 0.2)} ${n(h * 0.62)}q${n(-w * 0.1)} ${n(h * 0.38)} ${n(-w * 0.3)} ${n(h * 0.38)}q${n(-w * 0.24)} 0 ${n(-w * 0.3)} ${n(-h * 0.38)}q${n(-w * 0.34)} ${n(-h * 0.2)} ${n(-w * 0.2)} ${n(-h * 0.62)}z" fill="${fill}" stroke="${line}" stroke-width="2" stroke-linejoin="round"/>` +
    volute(x + r, y + h * 0.3, r * 0.74, 1, fill, line) +
    rule(`M${n(x + r)} ${n(y + h * 0.62)}v${n(h * 0.24)}`, true, 1.4, 0.5)
  );
}

/** Turned wood or stone seen from the side: half widths at each height. */
export function turned(x, y, profile, fill, line, wide = 2) {
  const side = (way, points) => points.map(([r, dy]) => [x + way * r, y + dy]);
  const points = [...side(-1, profile), ...side(1, [...profile].reverse())];
  const r = Math.max(...profile.map(([one]) => one));
  const top = profile[0][1];
  const tall = profile.at(-1)[1] - top;
  const id = `t${Math.round(x * 7)}-${Math.round(y * 7)}-${Math.round(r * 9)}`;
  const rings = profile
    .slice(1, -1)
    .filter(([one], i) => one > profile[i][0])
    .map(([one, dy]) =>
      rule(
        `M${n(x - one + 1)} ${n(y + dy)}H${n(x + one - 1)}`,
        false,
        1.2,
        0.6,
      ),
    )
    .join('');
  return (
    poly(
      points,
      fill,
      `stroke="${line}" stroke-width="${wide}" stroke-linejoin="round"`,
    ) +
    `<clipPath id="${id}">${poly(points, '#000')}</clipPath><g clip-path="url(#${id})">${wash(x - r, y + top, r * 2, tall, 'round')}${rings}</g>`
  );
}

/** Rounded urn with its lid, that stands on (x, y). */
export const urn = (x, y, size, fill, line) =>
  turned(
    x,
    y - size,
    [
      [0.02, 0],
      [0.1, 0.05],
      [0.06, 0.14],
      [0.24, 0.24],
      [0.32, 0.3],
      [0.2, 0.36],
      [0.38, 0.48],
      [0.34, 0.66],
      [0.14, 0.82],
      [0.12, 0.88],
      [0.28, 0.94],
      [0.28, 1],
    ].map(([r, dy]) => [r * size, dy * size]),
    fill,
    line,
  );

/** Small turned ball on a neck, for the corners. */
export const finial = (x, y, size, fill, line) =>
  turned(
    x,
    y - size,
    [
      [0.04, 0],
      [0.26, 0.12],
      [0.36, 0.34],
      [0.26, 0.56],
      [0.12, 0.66],
      [0.3, 0.78],
      [0.3, 1],
    ].map(([r, dy]) => [r * size, dy * size]),
    fill,
    line,
  );

/** Carved flower inside a circle. */
export function rosette(x, y, r, fill, line) {
  let out = `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${line}" stroke-width="2"/>`;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3;
    const [px, py] = [x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52];
    out += `<circle cx="${n(px)}" cy="${n(py)}" r="${n(r * 0.27)}" fill="${LIGHT}" opacity="${n((0.24 - 0.12 * Math.sin(a) - 0.08 * Math.cos(a)) * 100) / 100}"/>`;
  }
  return `${out}<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.24)}" fill="${LIGHT}" opacity=".34"/>`;
}
