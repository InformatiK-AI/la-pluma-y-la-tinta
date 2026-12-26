import Phaser from 'phaser';
import { SCREEN } from '../reglas/contract';

/** Placeholder that proves the engine draws. F1-03 replaces it. */
export class StartScene extends Phaser.Scene {
  constructor() {
    super('Start');
  }

  create(): void {
    const { width, height } = SCREEN;
    this.add.rectangle(width / 2, height - 60, width, 120, 0x1b1712);
    this.add.circle(width / 2, height - 150, 40, 0x2f5d8a);
    this.add
      .text(width / 2, height / 3, 'La pluma y la tinta', {
        fontFamily: '"EB Garamond", serif',
        fontSize: '64px',
        color: '#1b1712',
      })
      .setOrigin(0.5);

    // Read by herramientas/captura.mjs once the first frame is on screen.
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      document.documentElement.dataset.renderer =
        this.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas';
    });
  }
}
