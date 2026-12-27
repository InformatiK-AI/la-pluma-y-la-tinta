import type Phaser from 'phaser';
import type { GameEvent, MenuEvent } from '../reglas/events';

/**
 * The one place to listen to everything that sounds, on `game.events`. It gives
 * the names of docs/diseno.md, section 5, one at a time.
 */
export const HAPPENED = 'happened';

export function tell(game: Phaser.Game, event: GameEvent | MenuEvent): void {
  game.events.emit(HAPPENED, event);
}
