import '@fontsource/eb-garamond/latin-400.css';
import Phaser from 'phaser';
import { ArtScene } from './escenas/ArtScene';
import { watchEffects } from './escenas/effects';
import { showFluency } from './escenas/fluencyPanel';
import { LevelScene } from './escenas/LevelScene';
import { MenuScene } from './escenas/MenuScene';
import { RoomScene } from './escenas/RoomScene';
import { SoundScene } from './escenas/SoundScene';
import { SCREEN } from './reglas/contract';

// Phaser draws text once, so the font has to be ready before the first Scene.
await document.fonts.load('64px "EB Garamond"');

const query = new URLSearchParams(window.location.search);
// ?ver=arte opens the page where every animation can be judged, and ?ver=sala
// the room where the controls are tried.
const views = new Map<string | null, new () => Phaser.Scene>([
  ['arte', ArtScene],
  ['sala', RoomScene],
]);

const view = views.get(query.get('ver'));

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'juego',
  width: SCREEN.width,
  height: SCREEN.height,
  backgroundColor: '#e8dcc0',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { gamepad: true },
  physics: { default: 'arcade' },
  scene: view ? [view] : [LevelScene, MenuScene, SoundScene],
});
watchEffects(game, query);
if (query.get('medir') === '1') showFluency(game);
