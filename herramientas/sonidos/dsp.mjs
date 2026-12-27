// Small audio toolkit for the sound build: sample loading through FFmpeg,
// filters, mixing, one shared reverb and Opus encoding. No dependencies.
// A buffer is an array of one (mono) or two (stereo) Float32Array channels.
import { execFileSync } from 'node:child_process';

export const RATE = 48000;

export const seconds = (buf) => buf[0].length / RATE;
export const frames = (s) => Math.max(0, Math.round(s * RATE));
export const silence = (s, channels = 1) =>
  Array.from({ length: channels }, () => new Float32Array(frames(s)));

export function decode(path, channels = 1) {
  const raw = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      path,
      '-ac',
      `${channels}`,
      '-ar',
      `${RATE}`,
      '-f',
      'f32le',
      '-',
    ],
    { maxBuffer: 1 << 29 },
  );
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  return Array.from({ length: channels }, (_, c) => {
    const out = new Float32Array(all.length / channels);
    for (let i = 0; i < out.length; i++) out[i] = all[i * channels + c];
    return out;
  });
}

export function peak(buf) {
  let p = 0;
  for (const ch of buf) for (const s of ch) p = Math.max(p, Math.abs(s));
  return p;
}

export const scale = (buf, g) => buf.map((ch) => ch.map((s) => s * g));

export function normalize(buf, target = 1) {
  const p = peak(buf);
  return p > 0 ? scale(buf, target / p) : buf;
}

/** Cuts the silence before the sound starts and after it has died away. */
export function trim(buf, open = 0.02, close = 0.004) {
  const p = peak(buf);
  const n = buf[0].length;
  const loud = (i, k) => buf.some((ch) => Math.abs(ch[i]) > p * k);
  let a = 0;
  while (a < n - 1 && !loud(a, open)) a++;
  let b = n - 1;
  while (b > a && !loud(b, close)) b--;
  a = Math.max(0, a - frames(0.002));
  return buf.map((ch) => ch.slice(a, b + 1));
}

export const slice = (buf, from, to = seconds(buf)) =>
  buf.map((ch) => ch.slice(frames(from), frames(to)));

export const reverse = (buf) => buf.map((ch) => ch.slice().reverse());

/** Changes speed and pitch together, as a tape would. */
export function pitch(buf, semitones) {
  if (!semitones) return buf;
  const ratio = 2 ** (semitones / 12);
  return buf.map((ch) => {
    const out = new Float32Array(Math.floor((ch.length - 1) / ratio));
    for (let i = 0; i < out.length; i++) {
      const x = i * ratio;
      const k = Math.floor(x);
      const t = x - k;
      const p0 = ch[k - 1] ?? 0;
      const p1 = ch[k];
      const p2 = ch[k + 1] ?? 0;
      const p3 = ch[k + 2] ?? 0;
      // Catmull-Rom interpolation.
      out[i] =
        p1 +
        0.5 *
          t *
          (p2 -
            p0 +
            t *
              (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    }
    return out;
  });
}

/** Linear fade in and out, in seconds. The curve is squared on the way out. */
export function fade(buf, fadeIn = 0, fadeOut = 0) {
  const a = frames(fadeIn);
  const b = frames(fadeOut);
  return buf.map((ch) => {
    const out = ch.slice();
    const n = out.length;
    for (let i = 0; i < Math.min(a, n); i++) out[i] *= i / a;
    for (let i = 0; i < Math.min(b, n); i++) out[n - 1 - i] *= (i / b) ** 2;
    return out;
  });
}

// Biquad filters, from the Audio EQ Cookbook.
function biquad(buf, type, freq, q = Math.SQRT1_2, db = 0) {
  const w = (2 * Math.PI * freq) / RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const A = 10 ** (db / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') {
    [b0, b1, b2] = [1 + alpha * A, -2 * cos, 1 - alpha * A];
    [a0, a1, a2] = [1 + alpha / A, -2 * cos, 1 - alpha / A];
  } else {
    if (type === 'low') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else [b0, b1, b2] = [(1 + cos) / 2, -1 - cos, (1 + cos) / 2];
    [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
  }
  return buf.map((ch) => {
    const out = new Float32Array(ch.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
    return out;
  });
}

/**
 * Loudest 400 ms of a sound in LUFS, weighted as ITU-R BS.1770 weighs it. It
 * works on sounds too short for the integrated loudness of FFmpeg.
 */
export function momentary(buf) {
  const size = frames(0.4);
  const step = frames(0.01);
  const sum = new Float64Array(buf[0].length);
  for (const ch of buf) {
    // The two stages of the K weighting at 48 kHz.
    const shelf = direct(
      [ch],
      [1.53512486, -2.69169619, 1.19839281],
      [-1.69065929, 0.73248077],
    );
    const [k] = direct(shelf, [1, -2, 1], [-1.99004745, 0.99007225]);
    for (let i = 0; i < k.length; i++) sum[i] += k[i] ** 2;
  }
  let best = 0;
  let acc = 0;
  for (let i = 0; i < sum.length + size; i++) {
    acc += (sum[i] ?? 0) - (sum[i - size] ?? 0);
    if (i % step === 0) best = Math.max(best, acc);
  }
  return -0.691 + 10 * Math.log10(best / size + 1e-12);
}

function direct(buf, [b0, b1, b2], [a1, a2]) {
  return buf.map((ch) => {
    const out = new Float32Array(ch.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
    return out;
  });
}

export const lowpass = (buf, f, q) => biquad(buf, 'low', f, q);
export const highpass = (buf, f, q) => biquad(buf, 'high', f, q);
export const bell = (buf, f, db, q = 1) => biquad(buf, 'peak', f, q, db);

/**
 * Adds harmonics of the low end, so that a deep sound is still heard on small
 * speakers that cannot play its fundamental.
 */
export function harmonics(buf, amount = 0.5, below = 180) {
  const low = normalize(lowpass(lowpass(buf, below), below));
  const dirty = low.map((ch) => ch.map((s) => Math.tanh(4 * s) + 0.3 * s * s));
  const upper = lowpass(highpass(highpass(dirty, 170), 170), 1600);
  const p = peak(buf);
  return mix([
    [buf, 0, 1],
    [normalize(upper), 0, amount * p],
  ]);
}

/**
 * Adds a saturated copy of everything under 500 Hz between 450 and 3000 Hz.
 * Small speakers, which lose the body of a deep sound, still play that copy.
 */
export function presence(buf, amount) {
  const low = normalize(lowpass(lowpass(buf, 500), 500));
  const dirty = low.map((ch) => ch.map((s) => Math.tanh(6 * s)));
  const upper = lowpass(highpass(highpass(dirty, 450), 450), 3000);
  return mix([
    [buf, 0, 1],
    [normalize(upper), 0, amount * peak(buf)],
  ]);
}

/**
 * Sums parts given as [buffer, start in seconds, gain]. A mono part goes to
 * both channels of a stereo result, moved by the optional fourth value, a pan
 * from -1 (left) to 1 (right).
 */
export function mix(parts, { length, channels, wrap = false } = {}) {
  const n =
    length === undefined
      ? Math.max(...parts.map(([b, at]) => frames(at) + b[0].length))
      : frames(length);
  const c = channels ?? Math.max(...parts.map(([b]) => b.length));
  const out = Array.from({ length: c }, () => new Float32Array(n));
  for (const [buf, at, g = 1, pan = 0] of parts) {
    const start = frames(at);
    for (let k = 0; k < c; k++) {
      const src = buf[Math.min(k, buf.length - 1)];
      const side = c === 2 ? 1 + (k === 0 ? -pan : pan) : 1;
      for (let i = 0; i < src.length; i++) {
        let j = start + i;
        if (j >= n) {
          if (!wrap) break;
          // A loop keeps its tails: what passes the end comes back at the start.
          j %= n;
        }
        out[k][j] += src[i] * g * side;
      }
    }
  }
  return out;
}

// In-place radix-2 FFT.
function fft(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

function convolve(x, h) {
  let size = 1;
  while (size < x.length + h.length) size <<= 1;
  const ar = new Float64Array(size);
  const ai = new Float64Array(size);
  const br = new Float64Array(size);
  const bi = new Float64Array(size);
  ar.set(x);
  br.set(h);
  fft(ar, ai, false);
  fft(br, bi, false);
  for (let i = 0; i < size; i++) {
    const r = ar[i] * br[i] - ai[i] * bi[i];
    ai[i] = ar[i] * bi[i] + ai[i] * br[i];
    ar[i] = r;
  }
  fft(ar, ai, true);
  const out = new Float32Array(x.length + h.length - 1);
  for (let i = 0; i < out.length; i++) out[i] = ar[i] / size;
  return out;
}

/** A repeatable random generator, so that every build gives the same files. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The room every sound shares: a large stone library under water. Early
// reflections, then a tail of noise that loses its highs as it decays.
const ROOM_SECONDS = 2.2;
let room;
function impulse() {
  room ??= [11, 29].map((seed) => {
    const rnd = random(seed);
    const h = new Float32Array(frames(ROOM_SECONDS));
    let low = 0;
    for (let i = frames(0.024); i < h.length; i++) {
      const t = i / RATE;
      const cut = 700 + 5000 * Math.exp(-t / 0.45);
      const k = 1 - Math.exp((-2 * Math.PI * cut) / RATE);
      low += k * (rnd() * 2 - 1 - low);
      h[i] = low * Math.exp((-6.9 * t) / ROOM_SECONDS);
    }
    for (let e = 0; e < 9; e++) {
      const at = frames(0.011 + rnd() * 0.07);
      h[at] += (rnd() < 0.5 ? -1 : 1) * (0.5 - e * 0.035);
    }
    const energy = Math.sqrt(h.reduce((sum, s) => sum + s * s, 0));
    return h.map((s) => s / energy);
  });
  return room;
}

/**
 * Sends a sound through the room. `wet` is the amount of reverb and `tail` how
 * many seconds of it are kept after the dry sound ends.
 */
export function reverb(buf, wet, tail = 1, channels = buf.length) {
  const ir = impulse();
  const length = buf[0].length + frames(tail);
  return Array.from({ length: channels }, (_, k) => {
    const dry = buf[Math.min(k, buf.length - 1)];
    const echo = convolve(dry, ir[k]);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      out[i] = (dry[i] ?? 0) + (echo[i] ?? 0) * wet;
    }
    return out;
  });
}

/** Reverb of a loop: the tail of the end is heard at the start. */
export function reverbLoop(buf, wet) {
  const n = buf[0].length;
  const out = reverb(buf, wet, ROOM_SECONDS, 2);
  return out.map((ch) => {
    const loop = ch.slice(0, n);
    for (let i = n; i < ch.length; i++) loop[i - n] += ch[i];
    return loop;
  });
}

/**
 * Peak limiter with look-ahead. Raises the average level of a sound without
 * letting it pass `ceiling`. A loop is treated as circular.
 */
export function limit(buf, ceiling, drive = 1, { loop = false } = {}) {
  const n = buf[0].length;
  const look = frames(0.004);
  const release = Math.exp(-1 / (0.12 * RATE));
  const need = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const ch of buf) s = Math.max(s, Math.abs(ch[i] * drive));
    if (s > ceiling) need[i] = ceiling / s;
  }
  const gain = new Float32Array(n);
  let g = 1;
  // Two rounds over a loop, so that the start knows how the end left the gain.
  for (let round = loop ? 0 : 1; round < 2; round++) {
    for (let i = 0; i < n; i++) {
      let t = 1;
      for (let j = 0; j <= look; j += 8) {
        const k = loop ? (i + j) % n : Math.min(n - 1, i + j);
        t = Math.min(t, need[k]);
      }
      g = t < g ? g + (t - g) * 0.08 : t + (g - t) * release;
      gain[i] = Math.min(g, need[i]);
    }
  }
  return buf.map((ch) => ch.map((s, i) => s * drive * gain[i]));
}

/** Integrated loudness in LUFS, measured by FFmpeg. */
export function loudness(buf) {
  const run = execFileSync(
    'bash',
    [
      '-c',
      'ffmpeg -nostats -f f32le -ar "$0" -ac "$1" -i - -af ebur128 -f null - 2>&1',
      `${RATE}`,
      `${buf.length}`,
    ],
    { input: interleave(buf), maxBuffer: 1 << 29 },
  ).toString();
  return Number(
    run
      .match(/I:\s+(-?[\d.]+) LUFS/g)
      .at(-1)
      .split(/\s+/)[1],
  );
}

function interleave(buf) {
  const c = buf.length;
  const all = new Float32Array(buf[0].length * c);
  for (let k = 0; k < c; k++) {
    for (let i = 0; i < buf[0].length; i++) all[i * c + k] = buf[k][i];
  }
  return Buffer.from(all.buffer);
}

/** Writes an Ogg file with Opus audio. */
export function encode(buf, path, kbps) {
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ar',
      `${RATE}`,
      '-ac',
      `${buf.length}`,
      '-i',
      '-',
      '-map_metadata',
      '-1',
      '-fflags',
      '+bitexact',
      '-flags:a',
      '+bitexact',
      '-c:a',
      'libopus',
      '-b:a',
      `${kbps}k`,
      path,
    ],
    { input: interleave(buf), maxBuffer: 1 << 29 },
  );
}
