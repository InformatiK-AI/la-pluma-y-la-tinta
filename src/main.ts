import '@fontsource/eb-garamond/latin-400.css';
import Phaser from 'phaser';
import { StartScene } from './escenas/StartScene';
import { SCREEN } from './reglas/contract';

// Phaser draws text once, so the font has to be ready before the first Scene.
await document.fonts.load('64px "EB Garamond"');

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'juego',
  width: SCREEN.width,
  height: SCREEN.height,
  backgroundColor: '#e8dcc0',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { gamepad: true },
  physics: { default: 'arcade' },
  scene: [StartScene],
});
