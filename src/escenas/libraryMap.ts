// Where the drawings of the library go. None of this changes the rules: the
// solid shapes are in src/reglas/level.ts.

/** A drawing standing on its own point. `turn` is in degrees. */
export interface Placed {
  name: string;
  x: number;
  y?: number;
  turn?: number;
  flip?: boolean;
}

/** How much each layer moves with the camera: 1 is the ground of the mouse. */
export const DEPTHS = {
  wall: 0.12,
  far: 0.32,
  near: 0.6,
  front: 1.35,
} as const;

/** Place in a layer that is seen at the middle of the screen from `x`. */
const from = (depth: number) => (x: number) => 640 + (x - 640) * depth;
const near = from(DEPTHS.near);
const front = from(DEPTHS.front);

/** Water line behind the ground: everything in the back stands in it. */
export const WATER_LINE = 562;

export const FAR: readonly Placed[] = [
  { name: 'far-b', x: 40, turn: -1 },
  { name: 'far-c', x: 470, turn: 3 },
  { name: 'far-a', x: 800, turn: -2 },
  { name: 'far-b', x: 1210, turn: 2, flip: true },
  { name: 'far-a', x: 1610, turn: 5, flip: true },
  { name: 'far-c', x: 1800, turn: -4 },
  { name: 'far-b', x: 2200, turn: -2 },
  { name: 'far-c', x: 2600, turn: 6, flip: true },
  { name: 'far-a', x: 2920, turn: -3 },
  { name: 'far-c', x: 4040, turn: 5 },
];

export const NEAR: readonly Placed[] = [
  // Entrance between crooked shelves.
  { name: 'near-b', x: 150, turn: -2 },
  { name: 'near-a', x: 610, turn: 5 },
  { name: 'ladder', x: 800, turn: 13 },
  { name: 'near-f', x: 1040, turn: -5 },
  { name: 'globe', x: 1215, turn: -7 },
  { name: 'near-d', x: 1500, turn: 3 },
  { name: 'near-e', x: 1910, turn: -8, flip: true },
  // First puddle.
  { name: 'stair', x: 2210, turn: 2 },
  { name: 'near-c', x: 2470, turn: 4 },
  { name: 'near-g', x: 2880, turn: -3 },
  { name: 'near-a', x: 3390, turn: 9, flip: true },
  { name: 'near-d', x: 3790, turn: -4, flip: true },
  // The blot that closes the way.
  { name: 'near-e', x: 4090, turn: -11 },
  { name: 'near-c', x: 4420, turn: 8, flip: true },
  { name: 'near-g', x: 4760, turn: 4, flip: true },
  { name: 'ladder', x: 5020, turn: -15 },
  // Silent room: almost empty, and someone waits at both sides.
  { name: 'reader', x: near(8100) },
  { name: 'reader', x: near(8640), flip: true },
  // Final room, open around the round window.
  { name: 'near-f', x: 5500, turn: -11 },
  { name: 'near-d', x: 6620, turn: 9 },
];

/** Colour of the air in each stretch, from the warm entrance to the cold end. */
export const AIR = [
  { until: 1300, near: 0xffeed2 },
  { until: 2600, near: 0xf6f3dc },
  { until: 3900, near: 0xe6eedd },
  { until: 5300, near: 0xc9d3c6 },
  { until: 9000, near: 0xcfdfdf },
] as const;

export const LAMPS: readonly Placed[] = [
  { name: 'chandelier', x: 905, y: -30 },
  { name: 'chandelier', x: 2670, y: 8, flip: true },
  { name: 'chandelier', x: 3590, y: -60 },
];

/** Ink on the ceiling: more and more of it on the way to the final room. */
export const WEBS: readonly Placed[] = [
  { name: 'web-b', x: near(3560), y: -6 },
  { name: 'web-a', x: near(5700), y: -6 },
  { name: 'web-b', x: near(6280), y: -6, flip: true },
  { name: 'web-a', x: near(6900), y: -6, flip: true },
  { name: 'web-b', x: near(8380), y: -40 },
  { name: 'web-a', x: near(9190), y: -30 },
  { name: 'web-b', x: 6560, y: -10 },
];

/** Something watches from the shelves, always above the way. */
export const WATCHERS = [
  { x: 2985, y: 335 },
  { x: 3395, y: 215 },
  { x: 4060, y: 290 },
  { x: 4118, y: 395 },
  { x: 4452, y: 265 },
  { x: 4862, y: 352 },
  { x: 4668, y: 240 },
] as const;

/** Beside the way of the mouse, sunk behind the edge of the ground. */
export const LITTER: readonly Placed[] = [
  { name: 'heap-a', x: 480 },
  { name: 'heap-b', x: 1290, flip: true },
  { name: 'heap-a', x: 1740, flip: true },
  { name: 'heap-b', x: 2590 },
  { name: 'heap-a', x: 3120 },
  { name: 'heap-b', x: 4430, flip: true },
  { name: 'heap-a', x: 5760 },
  { name: 'heap-b', x: 6960 },
  { name: 'heap-a', x: 7600, flip: true },
  { name: 'post', x: 8935 },
];

export const FRONT: readonly Placed[] = [
  { name: 'front-books-a', x: front(1130), y: 742 },
  { name: 'front-books-b', x: front(2330), y: 738 },
  { name: 'front-books-b', x: front(3080), y: 742, flip: true },
  { name: 'front-books-a', x: front(4420), y: 740, flip: true },
  { name: 'front-books-b', x: front(5260), y: 742 },
  { name: 'front-books-a', x: front(6290), y: 742 },
  { name: 'front-books-b', x: front(7010), y: 742, flip: true },
  ...[60, 1150, 2050, 3180, 4300, 5150, 6250, 7300, 8800].map((x, i) => ({
    name: i % 2 ? 'front-roof-b' : 'front-roof-a',
    x: front(x),
    y: -4,
    flip: i % 3 === 1,
  })),
];

/** Light that falls from the high windows, in the layer of the far shelves. */
export const BEAMS = [
  { x: 420, size: 1 },
  { x: 1090, size: 1.25 },
  { x: 1980, size: 0.95 },
  { x: 2750, size: 1.2 },
  { x: 3560, size: 1.5 },
] as const;
