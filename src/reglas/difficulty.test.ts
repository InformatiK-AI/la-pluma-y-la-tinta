// The simulated difficulty of docs/propuesta.md, section 8, with the real rules.
import { expect, test } from 'vitest';
import { DIFFICULTIES, type Difficulty } from './contract';
import { isWon } from './fight';
import {
  createLevel,
  GATE_X,
  isDefeated,
  retryLevel,
  stepLevel,
} from './level';
import { STEP_MS } from './mouse';
import { ArtificialPlayer, type Skill, TYPICAL } from './player';

declare const process: { env: Record<string, string | undefined> };

const SERIES = 300;
const ATTEMPTS = 3;
const GOAL = 0.8;
const MAX_FIGHT_MS = 10 * 60_000;

/** Repeatable random numbers from 0 to 1. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Attempt in which it wins, or null, and how long that fight was. */
function play(mode: Difficulty, skill: Skill, seed: number) {
  const random = randomFrom(seed * 7919 + 13);
  const level = createLevel(mode);
  level.mouse.x = GATE_X;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const player = new ArtificialPlayer(skill, random);
    for (let ms = 0; ms < MAX_FIGHT_MS; ms += STEP_MS) {
      stepLevel(level, player.press(level));
      if (level.fight && isWon(level.fight)) {
        return { attempt, fightMs: level.fight.totalMs };
      }
      if (isDefeated(level)) break;
    }
    if (!isDefeated(level)) throw new Error('The fight never ends');
    retryLevel(level);
  }
  return null;
}

function rates(mode: Difficulty, skill: Skill) {
  const wins = Array.from({ length: SERIES }, (_, i) =>
    play(mode, skill, i + 1),
  ).filter((win) => win !== null);
  const share = (upTo: number) =>
    wins.filter(({ attempt }) => attempt <= upTo).length / SERIES;
  const total = wins.reduce((sum, { fightMs }) => sum + fightMs, 0);
  const seconds = total / Math.max(1, wins.length) / 1000;
  return { first: share(1), three: share(ATTEMPTS), seconds };
}

const percent = (value: number) => `${Math.round(value * 100)} %`;

const MODES = Object.keys(DIFFICULTIES) as Difficulty[];
// The player who charges the quill takes as long again, so it only plays when
// asked: SIMULADOR=completo npx vitest run difficulty
const PLAYERS = process.env.SIMULADOR === 'completo' ? [false, true] : [false];

test.each(PLAYERS)(
  'three attempts, absorbing ink: %s',
  (absorbs) => {
    const results = MODES.map((mode) => rates(mode, { ...TYPICAL, absorbs }));
    const lines = results.map(
      ({ first, three, seconds }, i) =>
        `${MODES[i]}: ${percent(first)} at the first attempt, ${percent(three)} in three or less, ${Math.round(seconds)} s per fight won`,
    );
    console.log([`Absorbing: ${absorbs}`, ...lines].join('\n'));
    const [easy, normal, hard] = results;
    // The only goal that the proposal sets. The other modes only keep their order.
    expect(easy.three).toBeGreaterThanOrEqual(GOAL);
    expect(normal.three).toBeLessThanOrEqual(easy.three);
    expect(hard.three).toBeLessThan(normal.three);
  },
  120_000,
);
