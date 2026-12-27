import { expect, test } from 'vitest';
import design from '../../docs/diseno.md?raw';
import licenses from '../../docs/licencias.csv?raw';
import { DIFFICULTIES } from './contract';
import {
  AMBIENCE,
  AMBIENCE_DETAILS,
  ambienceGain,
  DEFAULT_VOLUMES,
  DETAIL_IDS,
  FIGHT_LEVELS,
  FILE_PEAK,
  fightGain,
  gain,
  HEADROOM,
  MUSIC_DUCK,
  nextDetail,
  pickFile,
  SOUND_IDS,
  SOUNDS,
  type Sound,
  type SoundId,
} from './sounds';

/** The audio files of public/audio/, by name, as bytes. */
const audioFiles = new Map(
  Object.entries(
    import.meta.glob<string>('../../public/audio/*.ogg', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, url]) => [
    (path.split('/').pop() ?? '').replace('.ogg', ''),
    Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) =>
      c.charCodeAt(0),
    ),
  ]),
);

/**
 * Length of an Ogg Opus file: the sample count of its last page, without the
 * samples that the header tells the player to skip. Opus counts at 48 kHz.
 */
function seconds(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer);
  const text = new TextDecoder('latin1').decode(bytes);
  const skip = view.getUint16(text.indexOf('OpusHead') + 10, true);
  const last = text.lastIndexOf('OggS');
  return (Number(view.getBigUint64(last + 6, true)) - skip) / 48000;
}

const length = (name: string) => seconds(audioFiles.get(name) as Uint8Array);
const sounds = () => Object.values<Sound>(SOUNDS);

/** The first column of the table in section 5 of docs/diseno.md. */
function designEvents(): string[] {
  const section = design.split('## 5. Eventos con sonido')[1].split('\n## ')[0];
  return [...section.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]);
}

test('every event of the design has a sound, and no other', () => {
  expect(SOUND_IDS).toEqual(designEvents());
  expect(SOUND_IDS).toHaveLength(33);
});

test('every file exists and every audio file is used once', () => {
  const used = [
    ...sounds(),
    AMBIENCE.bed,
    ...Object.values(AMBIENCE_DETAILS),
  ].flatMap((sound) => sound.files);
  expect([...used].sort()).toEqual([...audioFiles.keys()].sort());
});

test('every file has a row in the license list, all of them CC0', () => {
  const rows = licenses
    .split('\n')
    .filter((row) => row.startsWith('public/audio/'));
  for (const name of audioFiles.keys()) {
    expect(licenses).toContain(`public/audio/${name}.ogg,`);
  }
  for (const row of rows) {
    const name = row.split(',')[0].replace('public/audio/', '');
    expect(audioFiles.has(name.replace('.ogg', '')), name).toBe(true);
    expect(row).toContain(',CC0-1.0,');
  }
});

test('the audio stays inside its weight budget', () => {
  const total = [...audioFiles.values()].reduce((n, f) => n + f.length, 0);
  expect(total).toBeLessThanOrEqual(1_650_000);
});

test('each warning fits the shortest warning of its attack', () => {
  const ids = ['boss_warn_1', 'boss_warn_2', 'boss_warn_3'] as const;
  const lengths = ids.map((id, i) => {
    const shortest = DIFFICULTIES.hard.attacks[i].telegraphMs / 1000;
    const real = length(SOUNDS[id].files[0]);
    expect(real, id).toBeLessThanOrEqual(shortest);
    expect(real, id).toBeGreaterThan(shortest * 0.9);
    return real;
  });
  expect(new Set(lengths).size).toBe(3);
});

test('the music drops under every warning of the monster', () => {
  for (const id of ['boss_warn_1', 'boss_warn_2', 'boss_warn_3'] as const) {
    expect(MUSIC_DUCK.sounds).toContain(id);
  }
  expect(MUSIC_DUCK.level).toBeGreaterThan(0);
  expect(MUSIC_DUCK.level).toBeLessThan(1);
});

test('a fight lowers its effects but never the warnings', () => {
  for (const [id, part] of Object.entries(FIGHT_LEVELS)) {
    expect(MUSIC_DUCK.sounds, id).not.toContain(id);
    expect(part, id).toBeLessThan(1);
    expect(fightGain(id as SoundId, 8)).toBeCloseTo(
      gain(id as SoundId, 8) * part,
    );
  }
  expect(fightGain('boss_warn_1', 8)).toBe(gain('boss_warn_1', 8));
});

test('only the two music tracks loop, inside their files', () => {
  expect(SOUND_IDS.filter((id) => SOUNDS[id].loop)).toEqual([
    'music_explore',
    'music_boss',
  ]);
  for (const sound of sounds()) {
    if (!sound.loop) continue;
    const real = length(sound.files[0]);
    // Half a second of the loop follows its end.
    expect(real - sound.loop.end).toBeCloseTo(0.5, 2);
    expect(sound.loop.end - sound.loop.start).toBeGreaterThan(30);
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
      ...SOUND_IDS.filter((id) => SOUNDS[id].channel === channel).map(
        (id) => gain(id, 10) * FILE_PEAK[channel],
      ),
    );
  expect(loudest('music') + loudest('sfx')).toBeLessThanOrEqual(1);
});

test('a repeated sound does not use the same file twice in a row', () => {
  const ids: SoundId[] = ['mouse_step', 'mouse_swing', 'boss_hurt'];
  for (const id of ids) {
    let previous: string | null = null;
    for (let i = 0; i < 20; i++) {
      const next = pickFile(id, previous, () => (i % 7) / 7);
      expect(next).not.toBe(previous);
      previous = next;
    }
  }
  expect(pickFile('victory', 'victoria', () => 0)).toBe('victoria');
});

test('the bed loops inside its file', () => {
  const { loop, files } = AMBIENCE.bed;
  expect(length(files[0]) - loop.end).toBeCloseTo(0.5, 2);
  expect(loop.end - loop.start).toBeGreaterThan(30);
  expect(ambienceGain(AMBIENCE.bed.volume, 0)).toBe(0);
});

test('the details come at random, spaced and without repeating a file', () => {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const seen = new Set<string>();
  let previous: string | null = null;
  for (let i = 0; i < 400; i++) {
    const next = nextDetail(previous, random);
    expect(next.file).not.toBe(previous);
    expect(AMBIENCE_DETAILS[next.id].files).toContain(next.file);
    expect(next.delayMs).toBeGreaterThanOrEqual(AMBIENCE.gapMs.min);
    expect(next.delayMs).toBeLessThanOrEqual(AMBIENCE.gapMs.max);
    expect(Math.abs(next.pan)).toBeLessThanOrEqual(AMBIENCE.maxPan);
    seen.add(next.id);
    previous = next.file;
  }
  expect([...seen].sort()).toEqual([...DETAIL_IDS].sort());
});
