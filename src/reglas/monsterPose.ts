// Which drawing of the monster goes with each moment of the fight. The numbers
// come from the atlas (handoffs/F2-01.md); the time always from the rules.
import type { Fight } from './fight';

export interface PoseInfo {
  frames: number;
  frameRate: number;
  /** Frames that lead back to the first one of `quieto`. */
  exit?: { start: number; frames: number; frameRate: number };
}
export type PoseInfos = Record<string, PoseInfo>;

const HURT_MS = 200;
const ANIMATIONS = {
  slam: { telegraph: 'aviso_1', attack: 'ataque_1' },
  drop: { telegraph: 'aviso_2', attack: 'ataque_2' },
  wave: { telegraph: 'aviso_3', attack: 'ataque_3' },
} as const;

const name = (animation: string, index: number): string =>
  `${animation}_${String(index).padStart(2, '0')}`;

/** Spreads all the frames over the given time and stays in the last one. */
const spread = (frames: number, ms: number, totalMs: number): number =>
  Math.max(0, Math.min(frames - 1, Math.floor((ms / totalMs) * frames + 1e-6)));

/**
 * A loop that is back in its first frame when the time ends. With too little
 * time for a whole one it goes forward and returns, instead of running fast.
 */
function fitLoop(info: PoseInfo, ms: number, totalMs: number): number {
  const loopMs = (info.frames / info.frameRate) * 1000;
  const loops = Math.round(totalMs / loopMs);
  if (loops > 0 && totalMs / loops < loopMs * 1.5) {
    return spread(info.frames, ms % (totalMs / loops), totalMs / loops);
  }
  const there = Math.min(ms, totalMs - ms);
  return spread(info.frames, Math.max(0, there), loopMs);
}

/** Name of the frame to draw. Without a fight, the monster only waits. */
export function monsterFrame(
  fight: Fight | null,
  infos: PoseInfos,
  timeMs: number,
): string {
  const { quieto, cansado, herido, derrota } = infos;
  if (!fight) {
    const loopMs = (quieto.frames / quieto.frameRate) * 1000;
    return name('quieto', spread(quieto.frames, timeMs % loopMs, loopMs));
  }
  const { state, stateMs, durationMs, attack, sinceHurtMs } = fight;
  if (state === 'defeat') {
    return name('derrota', spread(derrota.frames, stateMs, durationMs));
  }
  if (state === 'telegraph' || state === 'attack') {
    const animation = ANIMATIONS[attack][state];
    const { frames } = infos[animation];
    return name(animation, spread(frames, stateMs, durationMs));
  }
  if (sinceHurtMs < HURT_MS) {
    return name('herido', spread(herido.frames, sinceHurtMs, HURT_MS));
  }
  if (state === 'tired') {
    // After a hit, the loop begins again with the time that is left.
    const from = Math.max(0, stateMs - sinceHurtMs + HURT_MS);
    const start = from < stateMs ? from : 0;
    return name(
      'cansado',
      fitLoop(cansado, stateMs - start, durationMs - start),
    );
  }
  // It stands up again after a pause and between the attacks of a pair.
  const afterEntrance = fight.phase === 1 && fight.turn === 1;
  const { exit } = cansado;
  let exitMs = 0;
  if (exit && state !== 'entrance' && !afterEntrance) {
    exitMs = Math.min((exit.frames / exit.frameRate) * 1000, durationMs);
    if (stateMs < exitMs) {
      return name('cansado', exit.start + spread(exit.frames, stateMs, exitMs));
    }
  }
  return name('quieto', fitLoop(quieto, stateMs - exitMs, durationMs - exitMs));
}
