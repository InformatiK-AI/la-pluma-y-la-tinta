import { beforeAll, expect, test } from 'vitest';
import design from '../../docs/diseno.md?raw';
import licenses from '../../docs/licencias.csv?raw';
import { DIFFICULTIES } from './contract';
import { MUSIC_RATE, renderMusic } from './music';
import {
  DEFAULT_VOLUMES,
  gain,
  HEADROOM,
  render,
  SOUND_IDS,
  SOUNDS,
  type Sound,
  type SoundId,
} from './sounds';
import { type BuildSamples, PEAK } from './synth';

let build: BuildSamples;

beforeAll(async () => {
  // ZzFX opens an audio device when it is imported; only its math is needed.
  Object.assign(globalThis, { AudioContext: class {} });
  const { ZZFX } = await import('zzfx');
  build = (...parameters) => ZZFX.buildSamples(...parameters);
});

/** The files of public/audio/, by name. */
const audioFiles = new Map(
  Object.entries(
    import.meta.glob<string>('../../public/audio/*', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, content]) => [path.split('/').pop() ?? '', content]),
);

/** The first column of the table in section 5 of docs/diseno.md. */
function designEvents(): string[] {
  const section = design.split('## 5. Eventos con sonido')[1].split('\n## ')[0];
  return [...section.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]);
}

test('every event of the design has a sound, and no other', () => {
  expect(SOUND_IDS).toEqual(designEvents());
  expect(SOUND_IDS).toHaveLength(33);
});

test('every file exists and every audio file is used', () => {
  const used: string[] = [];
  for (const sound of Object.values<Sound>(SOUNDS)) {
    if (sound.source.kind !== 'file') continue;
    const name = sound.source.path.replace('audio/', '');
    expect(audioFiles.get(name)?.length, name).toBeGreaterThan(0);
    used.push(name);
  }
  expect([...audioFiles.keys()].sort()).toEqual(used.sort());
});

test('every file has a row in the license list', () => {
  for (const name of audioFiles.keys()) {
    expect(licenses).toContain(`public/audio/${name},`);
  }
});

test('every sound made in code can be heard and does not clip', () => {
  for (const id of SOUND_IDS) {
    const built = render(id, build);
    if (!built) continue;
    let peak = 0;
    for (const s of built.samples) peak = Math.max(peak, Math.abs(s));
    expect(peak, id).toBeCloseTo(0.9, 5);
    expect(SOUNDS[id].volume, id).toBeGreaterThan(0);
    expect(SOUNDS[id].volume, id).toBeLessThanOrEqual(1);
  }
});

const seconds = (id: SoundId) => {
  const built = render(id, build);
  return built ? built.samples.length / built.sampleRate : Number.NaN;
};

test('each warning fits the shortest warning of its attack', () => {
  const ids = ['boss_warn_1', 'boss_warn_2', 'boss_warn_3'] as const;
  const lengths = ids.map((id, i) => {
    const shortest = DIFFICULTIES.hard.attacks[i].telegraphMs / 1000;
    expect(seconds(id), id).toBeLessThanOrEqual(shortest);
    expect(seconds(id), id).toBeGreaterThan(shortest * 0.7);
    return seconds(id);
  });
  expect(new Set(lengths).size).toBe(3);
});

test('only the two music tracks loop', () => {
  expect(SOUND_IDS.filter((id) => SOUNDS[id].loop)).toEqual([
    'music_explore',
    'music_boss',
  ]);
});

test('the music loops have no jump at the joint', () => {
  for (const track of ['explore', 'boss'] as const) {
    const loop = renderMusic(track);
    expect(loop.length / MUSIC_RATE).toBeGreaterThan(15);
    let largest = 0;
    for (let i = 1; i < loop.length; i++) {
      largest = Math.max(largest, Math.abs(loop[i] - loop[i - 1]));
    }
    const joint = Math.abs(loop[0] - loop[loop.length - 1]);
    expect(joint, track).toBeLessThanOrEqual(largest);
    expect(joint, track).toBeLessThan(0.05);
  }
});

test('music and effects have separate volumes', () => {
  expect(DEFAULT_VOLUMES).toEqual({ music: 7, sfx: 8 });
  expect(gain('music_boss', 0)).toBe(0);
  expect(gain('ui_move', 10)).toBeCloseTo(SOUNDS.ui_move.volume * HEADROOM);
});

test('the music and one effect do not clip at volume 10', () => {
  const loudest = (channel: 'music' | 'sfx') =>
    Math.max(
      ...SOUND_IDS.filter((id) => SOUNDS[id].channel === channel).map((id) =>
        gain(id, 10),
      ),
    );
  // PEAK bounds the sounds made in code; the stored files peak below it.
  expect(PEAK * (loudest('music') + loudest('sfx'))).toBeLessThanOrEqual(1);
});
