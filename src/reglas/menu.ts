// The screens of docs/diseno.md, section 4: what each one has and how the
// selection moves. No Phaser.
import type { Action } from './actions';
import type { Difficulty } from './contract';
import { ACTIONS } from './settings';

export type Page =
  'title' | 'difficulty' | 'options' | 'pause' | 'defeat' | 'win';

/** The controls to change are named by their device and their action. */
export type Item =
  | 'menu_play'
  | 'menu_options'
  | 'menu_resume'
  | 'menu_quit'
  | 'menu_back'
  | `diff_${Difficulty}`
  | `key:${Action}`
  | `pad:${Action}`
  | 'opt_music'
  | 'opt_sfx'
  | 'opt_reset'
  | 'defeat_retry'
  | 'defeat_change'
  | 'win_again'
  | 'win_menu';

/** Rows from top to bottom. Only the controls have two columns. */
export const PAGES: Record<Page, readonly (readonly Item[])[]> = {
  title: [['menu_play'], ['menu_options']],
  difficulty: [['diff_easy'], ['diff_normal'], ['diff_hard'], ['menu_back']],
  options: [
    ...ACTIONS.map((action): Item[] => [`key:${action}`, `pad:${action}`]),
    ['opt_music'],
    ['opt_sfx'],
    ['opt_reset'],
    ['menu_back'],
  ],
  pause: [['menu_resume'], ['menu_options'], ['menu_quit']],
  defeat: [['defeat_retry'], ['defeat_change']],
  win: [['win_again'], ['win_menu']],
};

export type Direction = 'up' | 'down' | 'left' | 'right';

/** The selection goes around from the last row to the first one. */
export function nextItem(page: Page, item: Item, to: Direction): Item {
  const rows = PAGES[page];
  const row = rows.findIndex((items) => items.includes(item));
  const column = rows[row].indexOf(item);
  if (to === 'left' || to === 'right') {
    return rows[row][column + (to === 'left' ? -1 : 1)] ?? item;
  }
  const step = to === 'up' ? -1 : 1;
  const next = rows[(row + step + rows.length) % rows.length];
  return next[Math.min(column, next.length - 1)];
}
