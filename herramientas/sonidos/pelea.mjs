// The music of the fight, composed for the game and played with the same CC0
// orchestra as the fanfare: a steady pulse in D minor that keeps the tension,
// with no hit that stands out and no silence, and room for the warnings.
import { bell, highpass, lowpass, mix, reverbLoop } from './dsp.mjs';
import { note, timpani, tone } from './orquesta.mjs';

const BPM = 132;
const BEAT = 60 / BPM;
const BAR = 4 * BEAT;
const BARS = 24;

/** Seconds of the loop: a whole number of bars. */
export const LENGTH = BARS * BAR;

// Each chord lasts two bars and the four of them make one turn: the eighth
// notes of the cellos, the root of the bass and the high tremolo.
const CHORDS = [
  { eighths: 'D3 D3 A3 D3 A#3 D3 A3 D3', bass: 'D2', high: ['A4', 'D5'] },
  { eighths: 'D3 D3 A3 D3 A#3 D3 A3 F3', bass: 'D2', high: ['A4', 'E5'] },
  { eighths: 'A#2 A#2 F3 A#2 G3 A#2 F3 A#2', bass: 'A#1', high: ['A#4', 'D5'] },
  { eighths: 'A2 A2 E3 A2 F3 A2 E3 C#3', bass: 'A1', high: ['A4', 'C#5'] },
];
/** Groups of three, three and two: it pushes forward without a loud beat. */
const ACCENTS = [1, 0.6, 0.6, 0.85, 0.6, 0.6, 0.8, 0.6];

export function fightMusic() {
  const parts = [];
  const add = (buf, at, gain, pan = 0) => parts.push([buf, at, gain, pan]);
  /** A held note that swells in and overlaps the next one. */
  const held = (name, pitch, at, length, gain, pan) => {
    const buf = tone(name, note(pitch), length, 0.7);
    const rise = 0.5 * 48000;
    const soft = buf.map((ch) => ch.map((s, i) => s * Math.min(1, i / rise)));
    add(soft, at, gain, pan);
  };

  for (let bar = 0; bar < BARS; bar++) {
    const at = bar * BAR;
    const turn = Math.floor(bar / 8);
    const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
    chord.eighths.split(' ').forEach((pitch, i) => {
      const t = at + (i * BEAT) / 2;
      const midi = note(pitch);
      add(tone('celloShort', midi, 0.18, 0.08, i), t, 0.34 * ACCENTS[i], -0.25);
      // The last turn adds the same line one octave up, very soft.
      if (turn === 2) {
        add(tone('celloShort', midi + 12, 0.16, 0.08), t, 0.1, 0.35);
      }
    });
    for (let beat = 0; beat < 4; beat++) {
      const bass = tone('bassShort', note(chord.bass), 0.3, 0.1);
      add(bass, at + beat * BEAT, 0.2);
    }
    // A heartbeat under everything, the same in every bar.
    for (const [beat, gain] of [
      [0, 0.13],
      [0.75, 0.08],
    ]) {
      add(timpani(note('D2')), at + beat * BEAT, gain);
    }
    if (bar % 2) continue;
    held(
      'cello',
      chord.bass.replace(/\d/, (n) => Number(n) + 1),
      at,
      2 * BAR,
      0.16,
    );
    chord.high.forEach((pitch, i) => {
      held('violinTrem', pitch, at, 2 * BAR, 0.085, i ? 0.4 : -0.4);
    });
    // From the second turn on, a horn far behind.
    if (turn > 0) {
      const horn = chord.high[turn - 1].replace(/\d/, (n) => Number(n) - 1);
      held('horn', horn, at, 2 * BAR - 0.3, 0.09, 0.15);
    }
  }

  const dry = mix(parts, { length: LENGTH, channels: 2, wrap: true });
  const room = reverbLoop(dry, 0.3);
  // Less at the top and around the voices of the warnings. The filters run
  // over two turns and keep the second, so that they leave no step at the joint.
  const twice = room.map((ch) => {
    const out = new Float32Array(2 * ch.length);
    out.set(ch);
    out.set(ch, ch.length);
    return out;
  });
  const soft = lowpass(bell(highpass(twice, 40), 1100, -4, 0.8), 6500);
  return soft.map((ch) => ch.slice(ch.length / 2));
}
