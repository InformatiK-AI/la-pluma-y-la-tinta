import type Phaser from 'phaser';
import type { GameEvent, MenuEvent } from '../reglas/events';
import type { Page } from '../reglas/menu';

/**
 * The one place to listen to everything that sounds, on `game.events`. It gives
 * the names of docs/diseno.md, section 5, one at a time.
 */
export const HAPPENED = 'happened';

export function tell(game: Phaser.Game, event: GameEvent | MenuEvent): void {
  game.events.emit(HAPPENED, event);
}

/** A menu opened over the game, with its page, or closed, with null. */
export const SCREEN_CHANGED = 'screen-changed';

export function tellScreen(game: Phaser.Game, page: Page | null): void {
  game.events.emit(SCREEN_CHANGED, page);
}
