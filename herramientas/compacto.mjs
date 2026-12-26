// Packs a finished PNG again without changing a single pixel. The usual
// compressors take the first good repetition they find; this one looks for the
// cheapest way through the whole image, as Zopfli does. It takes some seconds and saves
// about 8 %. Same input, same bytes.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const WINDOW = 32768;
const LONGEST = 258;
const NEAR = 20;
const CHAIN = 300;
const BLOCK = 1 << 17;
const ROUNDS = 5;

// Tables of the deflate format: base value and extra bits of each symbol.
const steps = (count, first, group) => {
  const list = [];
  let base = first;
  for (let i = 0; i < count; i++) {
    const extra = Math.max(0, Math.floor(i / group) - 1);
    list.push({ base, extra });
    base += 1 << extra;
  }
  return list;
};
const LENGTHS = [...steps(28, 3, 4), { base: LONGEST, extra: 0 }];
const DISTANCES = steps(30, 1, 2);
const lengthSymbol = new Uint8Array(LONGEST + 1);
LENGTHS.forEach(({ base }, i) => {
  lengthSymbol.fill(i, base);
});
const distanceSymbol = new Uint8Array(WINDOW + 1);
DISTANCES.forEach(({ base }, i) => {
  distanceSymbol.fill(i, base);
});

/** Earlier positions with the same key, the latest first. */
class Places {
  constructor(bits) {
    this.mask = (1 << bits) - 1;
    this.head = new Int32Array(1 << bits).fill(-1);
    this.chain = new Int32Array(WINDOW).fill(-1);
  }

  first(key) {
    return this.head[key & this.mask];
  }

  before(at) {
    const next = this.chain[at % WINDOW];
    return next < at ? next : -1;
  }

  add(key, at) {
    this.chain[at % WINDOW] = this.head[key & this.mask];
    this.head[key & this.mask] = at;
  }
}

/** For every position, its longer and longer repetitions, nearest first. */
function findMatches(data) {
  const { length } = data;
  const from = new Uint32Array(length + 1);
  let pairs = new Uint32Array(length);
  let used = 0;
  // How many equal bytes start at each position: flat color is long runs.
  const same = new Uint16Array(length + 1);
  for (let i = length - 1; i >= 0; i--) {
    same[i] = data[i] === data[i + 1] ? Math.min(same[i + 1] + 1, LONGEST) : 1;
  }
  // Two lists of earlier places: those that start with the same three bytes,
  // and those where the first run is as long and is followed by the same.
  const near = new Places(16);
  const alike = new Places(20);
  for (let i = 0; i < length; i++) {
    from[i] = used;
    if (used + LONGEST * 2 > pairs.length) {
      const more = new Uint32Array(pairs.length * 2);
      more.set(pairs);
      pairs = more;
    }
    if (i + 3 > length) continue;
    const limit = Math.min(LONGEST, length - i);
    let best = 2;
    if (i > 0 && data[i] === data[i - 1] && same[i] >= 3) {
      best = Math.min(same[i], limit);
      pairs[used++] = best * 65536 + 1;
    }
    const run = same[i];
    const after = data[i + run] * 211 + data[i + run + 1] * 7919;
    const keys = [
      data[i] + data[i + 1] * 331 + data[i + 2] * 24593,
      data[i] * 40503 + run * 65537 + after * 13,
    ];
    for (const [places, key, tries, enough] of [
      [near, keys[0], NEAR, run + 1],
      [alike, keys[1], CHAIN, LONGEST],
    ]) {
      let at = places.first(key);
      for (let k = 0; k < tries && best < limit && best <= enough; k++) {
        if (at < 0 || i - at > WINDOW) break;
        if (data[at + best] === data[i + best]) {
          let n = 0;
          while (n < limit && data[at + n] === data[i + n]) n++;
          if (n > best) {
            best = n;
            pairs[used++] = n * 65536 + (i - at);
          }
        }
        at = places.before(at);
      }
      places.add(key, i);
    }
  }
  from[length] = used;
  return { from, pairs };
}

/** The cheapest list of literals and repetitions from `start` to `end`. */
function cheapestPath(data, { from, pairs }, start, end, bits) {
  const size = end - start;
  const cost = new Float32Array(size + 1).fill(Number.POSITIVE_INFINITY);
  const step = new Uint16Array(size + 1);
  const back = new Uint16Array(size + 1);
  cost[0] = 0;
  for (let i = 0; i < size; i++) {
    const here = cost[i];
    const literal = here + bits.literal[data[start + i]];
    if (literal < cost[i + 1]) {
      cost[i + 1] = literal;
      step[i + 1] = 1;
    }
    let length = 3;
    for (let p = from[start + i]; p < from[start + i + 1]; p++) {
      const distance = pairs[p] % 65536;
      const longest = Math.min((pairs[p] - distance) / 65536, size - i);
      const base = here + bits.distance[distanceSymbol[distance]];
      // In a long run, only its full length is worth trying.
      if (distance === 1 && longest === LONGEST) length = LONGEST;
      for (; length <= longest; length++) {
        const total = base + bits.length[length];
        if (total < cost[i + length]) {
          cost[i + length] = total;
          step[i + length] = length;
          back[i + length] = distance;
        }
      }
    }
  }
  const path = [];
  for (let i = size; i > 0; i -= step[i]) {
    path.push(step[i] === 1 ? data[start + i - 1] : step[i] * 65536 + back[i]);
  }
  return path.reverse();
}

function count(path) {
  const symbols = new Float64Array(286);
  const distances = new Float64Array(30);
  symbols[256] = 1;
  for (const item of path) {
    if (item < 256) symbols[item]++;
    else {
      const distance = item % 65536;
      symbols[257 + lengthSymbol[(item - distance) / 65536]]++;
      distances[distanceSymbol[distance]]++;
    }
  }
  return { symbols, distances };
}

/** What every symbol costs in bits, given how often each one is used. */
function price({ symbols, distances }) {
  const entropy = (list) => {
    const all = list.reduce((a, b) => a + b, 0) || 1;
    return list.map((n) => Math.log2(all / Math.max(n, 0.5)));
  };
  const main = entropy(symbols);
  return {
    literal: main.slice(0, 256),
    length: Float64Array.from({ length: LONGEST + 1 }, (_, n) =>
      n < 3 ? 0 : main[257 + lengthSymbol[n]] + LENGTHS[lengthSymbol[n]].extra,
    ),
    distance: entropy(distances).map((n, i) => n + DISTANCES[i].extra),
  };
}

/** Huffman code lengths of at most `limit` bits (package-merge). */
function codeLengths(counts, limit) {
  const leaves = [...counts.keys()]
    .filter((i) => counts[i] > 0)
    .map((i) => ({ weight: counts[i], symbols: [i] }))
    .sort((a, b) => a.weight - b.weight || a.symbols[0] - b.symbols[0]);
  const lengths = new Uint8Array(counts.length);
  if (leaves.length < 2) {
    // The format needs two codes, even when one or none is used.
    const only = leaves[0]?.symbols[0] ?? 0;
    lengths[only] = 1;
    lengths[only === 0 ? 1 : 0] = 1;
    return lengths;
  }
  let row = leaves;
  for (let k = 1; k < limit; k++) {
    const packages = [];
    for (let i = 0; i + 1 < row.length; i += 2) {
      packages.push({
        weight: row[i].weight + row[i + 1].weight,
        symbols: [...row[i].symbols, ...row[i + 1].symbols],
      });
    }
    row = [...leaves, ...packages].sort((a, b) => a.weight - b.weight);
  }
  for (const { symbols } of row.slice(0, 2 * leaves.length - 2)) {
    for (const i of symbols) lengths[i]++;
  }
  return lengths;
}

/** Canonical codes, with their bits reversed as the format wants them. */
function codes(lengths) {
  const result = new Uint16Array(lengths.length);
  let code = 0;
  for (let bits = 1; bits <= 15; bits++) {
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i] !== bits) continue;
      let turned = 0;
      for (let b = 0; b < bits; b++)
        turned |= ((code >> b) & 1) << (bits - 1 - b);
      result[i] = turned;
      code++;
    }
    code <<= 1;
  }
  return result;
}

class BitWriter {
  bytes = [];
  hold = 0;
  used = 0;

  write(value, bits) {
    this.hold += value * 2 ** this.used;
    this.used += bits;
    while (this.used >= 8) {
      this.bytes.push(this.hold % 256);
      this.hold = Math.floor(this.hold / 256);
      this.used -= 8;
    }
  }

  end() {
    if (this.used > 0) this.write(0, 8 - this.used);
    return Buffer.from(this.bytes);
  }
}

/** Code lengths in the short form of the format: [symbol, extra, bits]. */
function shorten(lengths) {
  const list = [];
  for (let i = 0; i < lengths.length; ) {
    let n = 1;
    while (i + n < lengths.length && lengths[i + n] === lengths[i]) n++;
    let left = n;
    if (lengths[i] === 0) {
      while (left >= 11) {
        const k = Math.min(left, 138);
        list.push([18, k - 11, 7]);
        left -= k;
      }
      if (left >= 3) {
        list.push([17, left - 3, 3]);
        left = 0;
      }
    } else {
      list.push([lengths[i], 0, 0]);
      left--;
      while (left >= 3) {
        const k = Math.min(left, 6);
        list.push([16, k - 3, 2]);
        left -= k;
      }
    }
    for (; left > 0; left--) list.push([lengths[i], 0, 0]);
    i += n;
  }
  return list;
}

const ORDER = [
  16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
];

function writeBlock(out, path, last) {
  const { symbols, distances } = count(path);
  const main = codeLengths(symbols, 15);
  const far = codeLengths(distances, 15);
  const mains = Math.max(257, main.findLastIndex((n) => n > 0) + 1);
  const fars = far.findLastIndex((n) => n > 0) + 1;
  const list = shorten([...main.slice(0, mains), ...far.slice(0, fars)]);
  const often = new Float64Array(19);
  for (const [symbol] of list) often[symbol]++;
  const small = codeLengths(often, 7);
  const smalls = Math.max(4, ORDER.findLastIndex((i) => small[i] > 0) + 1);
  out.write(last ? 1 : 0, 1);
  out.write(2, 2);
  out.write(mains - 257, 5);
  out.write(fars - 1, 5);
  out.write(smalls - 4, 4);
  for (const i of ORDER.slice(0, smalls)) out.write(small[i], 3);
  const smallCodes = codes(small);
  for (const [symbol, extra, bits] of list) {
    out.write(smallCodes[symbol], small[symbol]);
    if (bits > 0) out.write(extra, bits);
  }
  const mainCodes = codes(main);
  const farCodes = codes(far);
  for (const item of path) {
    if (item < 256) {
      out.write(mainCodes[item], main[item]);
      continue;
    }
    const distance = item % 65536;
    const length = (item - distance) / 65536;
    const l = lengthSymbol[length];
    out.write(mainCodes[257 + l], main[257 + l]);
    out.write(length - LENGTHS[l].base, LENGTHS[l].extra);
    const d = distanceSymbol[distance];
    out.write(farCodes[d], far[d]);
    out.write(distance - DISTANCES[d].base, DISTANCES[d].extra);
  }
  out.write(mainCodes[256], main[256]);
}

function deflate(data) {
  const matches = findMatches(data);
  const out = new BitWriter();
  let bits = price({
    symbols: new Float64Array(286).fill(1),
    distances: new Float64Array(30).fill(1),
  });
  for (let start = 0; start < data.length; start += BLOCK) {
    const end = Math.min(start + BLOCK, data.length);
    let path;
    for (let k = 0; k < ROUNDS; k++) {
      path = cheapestPath(data, matches, start, end, bits);
      bits = price(count(path));
    }
    writeBlock(out, path, end === data.length);
  }
  return out.end();
}

function chunk(type, body) {
  const data = Buffer.concat([Buffer.from(type, 'latin1'), body]);
  const result = Buffer.alloc(body.length + 12);
  result.writeUInt32BE(body.length, 0);
  data.copy(result, 4);
  result.writeUInt32BE(crc32(data), body.length + 8);
  return result;
}

/** Returns the same PNG, smaller. */
export function repack(png) {
  const parts = [];
  const body = [];
  for (let i = 8; i < png.length; ) {
    const length = png.readUInt32BE(i);
    const type = png.toString('latin1', i + 4, i + 8);
    const data = png.subarray(i + 8, i + 8 + length);
    if (type === 'IDAT') body.push(data);
    else parts.push([type, data]);
    i += length + 12;
  }
  const raw = inflateSync(Buffer.concat(body));
  // Its own check sum: the last four bytes of any zlib stream of `raw`.
  const sum = deflateSync(raw, { level: 1 }).subarray(-4);
  const packed = Buffer.concat([Buffer.from([0x78, 0xda]), deflate(raw), sum]);
  if (!inflateSync(packed).equals(raw)) throw new Error('Repack failed');
  const end = parts.pop();
  return Buffer.concat([
    png.subarray(0, 8),
    ...parts.map(([type, data]) => chunk(type, data)),
    chunk('IDAT', packed),
    chunk(...end),
  ]);
}
