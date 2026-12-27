// Where the drawings of the library go. None of this changes the rules: the
// solid shapes are in src/reglas/level.ts.

/** A drawing standing on its own point. `turn` is in degrees. */
export interface Placed {
  name: string;
  x: number;
  y?: number;
  turn?: number;
  flip?: boolean;
  /** Nobody lit these candles. */
  out?: boolean;
}

/** How much each layer moves with the camera: 1 is the ground of the mouse. */
export const DEPTHS = {
  wall: 0.12,
  far: 0.32,
  haze: 0.42,
  hall: 0.45,
  near: 0.6,
  front: 1.35,
} as const;

/** Place in a layer that is seen at the middle of the screen from `x`. */
const from = (depth: number) => (x: number) => 640 + (x - 640) * depth;
const near = from(DEPTHS.near);
const front = from(DEPTHS.front);

/** From here the fire is cold, and from here it is red. */
const FIRES = { teal: 7680, red: 8960 } as const;

/** Colour of a flame by the place of the level where it is seen. */
export function fireAt(x: number, depth: number): 'warm' | 'teal' | 'red' {
  const place = 640 + (x - 640) / depth;
  if (place >= FIRES.red) return 'red';
  return place >= FIRES.teal ? 'teal' : 'warm';
}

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
  { name: 'globe', x: 1172, turn: -7 },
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

/** Columns, galleries and arches of the great hall, behind the shelves. */
export const HALL: readonly Placed[] = [
  { name: 'arcade-a', x: 364, y: 352 },
  { name: 'arcade-b', x: 884, y: 352 },
  { name: 'arcade-b', x: 1980, y: 338, flip: true },
  { name: 'arcade-a', x: 2500, y: 338 },
  { name: 'arcade-b', x: 3240, y: 346 },
  ...[104, 624, 1144, 1720, 2240, 2760, 2980, 3500, 4076].map((x) => ({
    ...{ name: 'column', x },
  })),
];

/** Beams of the roof, from which the lamps hang. */
export const BEAMS_OF_WOOD: readonly Placed[] = [
  { name: 'truss', x: 705, y: 14, turn: -1 },
  { name: 'truss', x: 2290, y: 20, turn: 2, flip: true },
  { name: 'truss', x: 3140, y: 10, turn: -3 },
  { name: 'truss', x: 4262, y: 16, turn: 1, flip: true },
  { name: 'truss', x: 5270, y: 18, turn: -2 },
];

/** Colour of the air in each stretch, from the warm entrance to the cold end. */
export const AIR = [
  { until: 1300, near: 0xffeed2 },
  { until: 2600, near: 0xf6f3dc },
  { until: 3900, near: 0xe6eedd },
  { until: 5300, near: 0xc9d3c6 },
  { until: 9000, near: 0xcfdfdf },
] as const;

/** Light in the layer of the shelves. The candles burn, so each one lights. */
export const LAMPS: readonly Placed[] = [
  { name: 'chandelier', x: 705, y: -40 },
  { name: 'lantern', x: 1690, y: -40 },
  { name: 'chandelier', x: 2680, y: 0 },
  { name: 'lantern', x: 3140, y: -80, flip: true },
  { name: 'chandelier', x: 3600, y: -50, flip: true },
  { name: 'lantern', x: 4262, y: -30 },
  { name: 'chandelier', x: 4760, y: -70 },
  // The cold fire of the silent room.
  { name: 'lantern', x: 5208, y: -34 },
  { name: 'lantern', x: 5336, y: -84, flip: true },
  // The final room burns in red, always over the head of whoever fights.
  { name: 'brazier', x: 5652, y: -40 },
  { name: 'brazier', x: 5862, y: 6 },
  { name: 'brazier', x: 6064, y: -16 },
  { name: 'brazier', x: 6234, y: -88 },
  { name: 'brazier', x: 6566, y: -92 },
];

/** Webs between two points in the layer of the shelves. */
export const THREADS: readonly {
  from: readonly [number, number];
  to: readonly [number, number];
}[] = [
  { from: [330, 112], to: [500, 40] },
  { from: [705, 96], to: [955, 20] },
  { from: [1170, 60], to: [1345, 206] },
  { from: [1690, 110], to: [1800, 40] },
  { from: [2120, 40], to: [2375, 10] },
  { from: [2680, 130], to: [2560, 20] },
  { from: [3075, 60], to: [3340, 30] },
  { from: [3600, 90], to: [3820, 168] },
  { from: [4200, 60], to: [4350, 30] },
  { from: [4985, 60], to: [5140, 190] },
];

/** Candles on the boards: shelf of NEAR, board from the top and -1 to 1. */
export const SHELF_CANDLES: readonly (readonly [number, number, number])[] = [
  [0, 1, -0.55],
  [1, 3, -0.2],
  [3, 2, 0.3],
  [5, 1, -0.6],
  [8, 2, 0.1],
  [9, 3, 0.62],
  [11, 0, -0.5],
  [14, 1, 0.55],
  [18, 3, 0.3],
];

export const FURNITURE: readonly Placed[] = [
  { name: 'portrait', x: 395, y: 190, turn: -7 },
  { name: 'desk', x: 1285, turn: 0 },
  { name: 'portrait', x: 1722, y: 210, turn: 9, flip: true },
  { name: 'desk', x: 2650, turn: 0, flip: true },
  { name: 'portrait', x: 3130, y: 200, turn: -12 },
  { name: 'portrait', x: 4255, y: 180, turn: 6 },
];

/** Thin things that hang beside a fire, from their upper side. */
export const HANGINGS: readonly (Placed & { size?: number })[] = [
  { name: 'sheet-cloth', x: 548, y: 6, turn: 2 },
  { name: 'sheet-paper', x: 868, y: 70, turn: -5 },
  { name: 'sheet-map', x: 1386, y: 330, turn: 4, size: 0.8 },
  { name: 'sheet-cloth', x: 1610, y: 10, turn: -3 },
  { name: 'sheet-paper', x: 2556, y: 96, turn: 4 },
  { name: 'sheet-cloth', x: 2836, y: 30, turn: -2 },
  { name: 'sheet-map', x: 3218, y: 66, turn: -4 },
  { name: 'sheet-paper', x: 3476, y: 74, turn: 3 },
  { name: 'sheet-cloth', x: 3742, y: 2, turn: 3, flip: true },
  { name: 'sheet-map', x: 4350, y: 76, turn: 5 },
  { name: 'sheet-cloth', x: 4906, y: -14, turn: -4 },
  { name: 'sheet-paper', x: 5272, y: 40, turn: 3 },
  { name: 'sheet-cloth', x: 5758, y: -30, turn: 2, size: 0.95 },
  { name: 'sheet-cloth', x: 6150, y: -40, turn: -3, flip: true },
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

/** Something watches from the dark, and never the same thing. */
export const WATCHERS = [
  { name: 'watcher-round', x: 1405, y: 316, size: 0.8 },
  { name: 'watcher', x: 2985, y: 335, size: 0.7 },
  { name: 'watcher-many', x: 3305, y: 330, size: 0.9 },
  { name: 'watcher-one', x: 4040, y: 250, size: 1.35 },
  { name: 'watcher', x: 4118, y: 395, size: 1.15 },
  { name: 'watcher-tall', x: 4452, y: 255, size: 1 },
  { name: 'watcher-round', x: 4390, y: 420, size: 0.65 },
  { name: 'watcher-many', x: 4862, y: 330, size: 1.2 },
] as const;

/** Beside the way of the mouse, sunk behind the edge of the ground. */
export const LITTER: readonly Placed[] = [
  { name: 'heap-a', x: 480 },
  { name: 'sheets', x: 620 },
  { name: 'candelabra', x: 330 },
  { name: 'candles', x: 1180 },
  { name: 'heap-b', x: 1290, flip: true },
  { name: 'heap-a', x: 1700, flip: true },
  { name: 'candles', x: 1812, flip: true },
  { name: 'candelabra', x: 2560 },
  { name: 'heap-b', x: 2640 },
  { name: 'sheets', x: 2960 },
  { name: 'heap-a', x: 3120 },
  { name: 'candles', x: 3985, flip: true },
  { name: 'sheets', x: 4360 },
  { name: 'heap-b', x: 4430, flip: true },
  { name: 'sheets', x: 5690, flip: true },
  { name: 'heap-a', x: 5790 },
  { name: 'candles', x: 6240 },
  { name: 'candles', x: 6985 },
  { name: 'heap-b', x: 6900 },
  { name: 'candelabra', x: 7290 },
  { name: 'heap-a', x: 7600, flip: true },
  { name: 'candles', x: 7800 },
  { name: 'sheets', x: 8020 },
  { name: 'sheets', x: 8700 },
  { name: 'post', x: 8885 },
  { name: 'candles', x: 9120, out: true },
  { name: 'sheets', x: 9330, flip: true },
  { name: 'candles', x: 10190, flip: true, out: true },
];

/** Water that falls from the roof, in the ground of the mouse. */
export const LEAKS = [
  560, 1496, 2330, 2770, 4520, 5880, 6560, 7420, 8180,
] as const;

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
  { x: 1090, size: 1.2 },
  { x: 1980, size: 0.95 },
  { x: 2750, size: 1.2 },
  { x: 3560, size: 1.5 },
] as const;

/**
 * Cracks of the roof, in the ground of the mouse: `x` is where what enters by
 * them falls. None is over a puddle of ink nor in the final room, where only
 * the drop of the monster may fall.
 */
export const CRACKS = [
  { x: 300, wide: 38 },
  { x: 1496, wide: 34 },
  { x: 2770, wide: 46 },
  { x: 4000, wide: 30 },
  { x: 5840, wide: 40 },
  { x: 7420, wide: 40 },
  { x: 8130, wide: 32 },
] as const;
/** What enters by a crack goes this much to the left as it falls. */
export const CRACK_LEAN = 0.1;

/** Windows of the wall, which light the mist in front of them. */
export const WINDOWS = [
  { x: 250, y: 290, radius: 330, power: 0.5 },
  { x: 560, y: 290, radius: 300, power: 0.36 },
  { x: 905, y: 290, radius: 330, power: 0.5 },
  { x: 1210, y: 290, radius: 300, power: 0.36 },
  { x: 1800, y: 300, radius: 560, power: 0.95 },
] as const;

/** Glass of those windows, as half of its width and of its height. */
export const PANES = [
  ...[250, 560, 905, 1210].map((x) => ({
    ...{ x, y: 280, wide: 48, high: 132, round: false },
  })),
  { x: 1800, y: 300, wide: 186, high: 186, round: true },
] as const;
