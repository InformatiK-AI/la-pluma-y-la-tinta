import { expect, test } from 'vitest';
import atlas from '../../public/arte/monstruo.json';
import { ARENA_X } from './arena';
import { DIFFICULTIES, type Difficulty } from './contract';
import { createLevel, GATE_X, stepLevel } from './level';
import { monsterFrame, type PoseInfos } from './monsterPose';
import { NO_INPUT } from './mouse';

const infos: PoseInfos = atlas.textures[0].meta.animations;
const names = new Set(
  atlas.textures.flatMap(({ frames }) => frames.map((f) => f.filename)),
);
/** Every frame of a fight, with the state in which it was drawn. */
function watch(mode: Difficulty, seconds: number, hits: boolean) {
  const level = createLevel(mode);
  level.mouse.x = GATE_X;
  stepLevel(level, NO_INPUT);
  const seen: { state: string; frame: string }[] = [];
  for (let i = 0; i < seconds * 60 && level.fight; i++) {
    level.mouse.x = ARENA_X + 800;
    level.mouse.invulnerableMs = 1000;
    stepLevel(level, {
      ...NO_INPUT,
      hit: hits && level.fight.state === 'tired',
    });
    const frame = monsterFrame(level.fight, infos, 0);
    seen.push({ state: level.fight.state, frame });
  }
  return seen;
}

test('every moment of a whole fight has a drawing in the atlas', () => {
  for (const mode of Object.keys(DIFFICULTIES) as Difficulty[]) {
    const seen = watch(mode, 100, true);
    for (const { frame } of seen) expect(names.has(frame), frame).toBe(true);
    expect(seen.at(-1)?.frame).toBe('derrota_47');
    const animations = new Set(seen.map(({ frame }) => frame.slice(0, -3)));
    // The whole atlas is used.
    expect([...animations].sort()).toEqual(Object.keys(infos).sort());
  }
});

test('the monster stands up from each pause and warns from the first frame', () => {
  const seen = watch('normal', 20, false);
  const changes = seen.flatMap(({ state, frame }, i) =>
    i > 0 && seen[i - 1].state !== state
      ? [{ from: seen[i - 1], to: { state, frame } }]
      : [],
  );
  for (const { from, to } of changes) {
    if (to.state === 'telegraph') {
      expect(to.frame).toMatch(/_00$/);
      expect(from.frame).toMatch(/^quieto_0[01]$/);
    }
    if (from.state === 'tired') expect(to.frame).toBe('cansado_28');
    if (to.state === 'tired') expect(to.frame).toBe('cansado_00');
  }
});

test('without a fight it breathes', () => {
  expect(monsterFrame(null, infos, 0)).toBe('quieto_00');
  expect(monsterFrame(null, infos, 800)).toBe('quieto_14');
  expect(monsterFrame(null, infos, 1600)).toBe('quieto_00');
});
