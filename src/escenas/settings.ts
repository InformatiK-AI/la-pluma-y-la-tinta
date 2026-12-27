// The player's settings while the page is open, saved in the browser.
import type Phaser from 'phaser';
import {
  type Action,
  type Controls,
  key,
  padControls,
} from '../reglas/actions';
import {
  type Channel,
  DEFAULT_SETTINGS,
  parseSettings,
  type Settings,
  setVolume,
} from '../reglas/settings';

const STORE = 'la-pluma-y-la-tinta/opciones';
/** Heard on `game.events`, with the new volumes, whenever one changes. */
export const VOLUMES_CHANGED = 'volumes-changed';

const load = (): Settings => {
  try {
    return parseSettings(localStorage.getItem(STORE));
  } catch {
    // The browser may forbid saving. The game goes on with the defaults.
    return parseSettings(null);
  }
};

const loaded = load();
/**
 * These objects never change for others: only their contents do. Whoever reads
 * the controls or the volumes always finds the current ones.
 */
export const settings: Settings = {
  controls: { ...loaded.controls },
  volumes: { ...loaded.volumes },
};

/** Controls while playing. The pause always stays in the same place. */
export const playControls: Controls<Action | 'pause'> = {
  ...settings.controls,
  pause: [key('Escape'), padControls.button(9)],
};

function setControls(controls: Controls): void {
  Object.assign(settings.controls, controls);
  Object.assign(playControls, controls);
}

export function changeControls(controls: Controls): void {
  setControls(controls);
  save();
}

export function changeVolume(
  game: Phaser.Game,
  channel: Channel,
  step: number,
): void {
  settings.volumes[channel] = setVolume(settings.volumes[channel] + step);
  save();
  game.events.emit(VOLUMES_CHANGED, settings.volumes);
}

export function resetSettings(game: Phaser.Game): void {
  setControls(DEFAULT_SETTINGS.controls);
  Object.assign(settings.volumes, DEFAULT_SETTINGS.volumes);
  save();
  game.events.emit(VOLUMES_CHANGED, settings.volumes);
}

function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch {
    // See load().
  }
}
