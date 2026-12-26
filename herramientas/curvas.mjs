// Reads the movement of poses.json. Every channel has its own track, so the
// parts of the body do not all start and stop on the same key.
//
// A track is text: "0 -26, 80 -20, 220 -31". Each key is a time in ms and a
// value, with an optional letter:
//   l  straight line to the next key (a foot that stays on the ground)
//   h  hit: arrives accelerating, as under gravity, and leaves the same way
//   s  stop: arrives and leaves without speed
import { clamp } from './trazos.mjs';

function parse(text) {
  return text.split(',').map((part) => {
    const [time, value, mark] = part.trim().split(/\s+/);
    if (!Number.isFinite(Number(time)) || !Number.isFinite(Number(value))) {
      throw new Error(`Bad track key: ${part}`);
    }
    return { t: Number(time), v: Number(value), mark };
  });
}

/** Returns value(ms). Without marks, the curve is smooth and never overshoots. */
export function track(text, period, shift = 0) {
  const own = parse(text);
  if (own.length === 1) return () => own[0].v;
  const keys = period
    ? [-1, 0, 1].flatMap((turn) =>
        own.map((key) => ({ ...key, t: key.t + turn * period })),
      )
    : own;
  const last = keys.length - 1;
  const slope = (i) =>
    (keys[i + 1].v - keys[i].v) / (keys[i + 1].t - keys[i].t);
  const enter = [];
  const leave = [];
  for (let i = 0; i <= last; i++) {
    const [a, b] = [slope(Math.max(0, i - 1)), slope(Math.min(last - 1, i))];
    let m = 0;
    if (i > 0 && i < last && a * b > 0) {
      const width = [keys[i].t - keys[i - 1].t, keys[i + 1].t - keys[i].t];
      m = (a * width[1] + b * width[0]) / (width[0] + width[1]);
      const limit = 2.6 * Math.min(Math.abs(a), Math.abs(b));
      m = clamp(m, -limit, limit);
    }
    enter[i] = leave[i] = keys[i].mark === 's' ? 0 : m;
    if (keys[i].mark === 'h') {
      enter[i] = 2 * a;
      leave[i] = i < last ? 2 * b : 0;
    }
  }
  for (let i = 0; i < last; i++) {
    if (keys[i].mark !== 'l') continue;
    leave[i] = enter[i + 1] = slope(i);
    if (keys[i - 1]?.mark !== 'l') enter[i] = slope(i);
    if (keys[i + 1].mark !== 'l') leave[i + 1] = slope(i);
  }
  return (ms) => {
    const time = period ? (((ms - shift) % period) + period) % period : ms;
    if (time <= keys[0].t) return keys[0].v;
    if (time >= keys[last].t) return keys[last].v;
    const i = keys.findIndex(({ t }) => t > time) - 1;
    const width = keys[i + 1].t - keys[i].t;
    const t = (time - keys[i].t) / width;
    const u = 1 - t;
    return (
      (1 + 2 * t) * u * u * keys[i].v +
      t * u * u * width * leave[i] +
      t * t * (3 - 2 * t) * keys[i + 1].v -
      t * t * u * width * enter[i + 1]
    );
  };
}

/**
 * Second order follower: the part arrives late, passes its target a little and
 * settles, like a real mass. `speed` in Hz, `damping` 1 = no overshoot, `pull`
 * above 0 reacts at once, below 0 first moves the other way.
 */
export function follower([speed, damping, pull], start) {
  const k1 = damping / (Math.PI * speed);
  const k2 = 1 / (2 * Math.PI * speed) ** 2;
  const k3 = (pull * damping) / (2 * Math.PI * speed);
  let before = start;
  let value = start;
  let rate = 0;
  return (target, dt) => {
    const drive = (target - before) / dt;
    before = target;
    value += rate * dt;
    rate += (dt * (target + k3 * drive - value - k1 * rate)) / k2;
    return value;
  };
}
