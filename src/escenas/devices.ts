import Phaser from 'phaser';
import {
  type Action,
  ActionReader,
  type ActionState,
  type Controls,
  type Device,
  key,
} from '../reglas/actions';

/** Connects the keyboard and every gamepad of the browser to the actions. */
export class Devices<A extends string = Action> {
  private readonly actions: ActionReader<A>;

  constructor(scene: Phaser.Scene, controls: Controls<A | Action>) {
    this.actions = new ActionReader(controls);
    const { keyboard } = scene.input;
    const { ANY_KEY_DOWN, ANY_KEY_UP } = Phaser.Input.Keyboard.Events;
    // Keeps the page from scrolling.
    keyboard?.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    keyboard?.on(ANY_KEY_DOWN, (event: KeyboardEvent) => {
      // Browser shortcuts such as Ctrl+D are not for the game.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      this.actions.down(key(event.code), event.repeat);
    });
    keyboard?.on(ANY_KEY_UP, (event: KeyboardEvent) =>
      this.actions.up(key(event.code)),
    );

    const release = () => this.actions.releaseKeys();
    const { game } = scene;
    game.events.on(Phaser.Core.Events.BLUR, release);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      game.events.off(Phaser.Core.Events.BLUR, release),
    );
    this.forget();
  }

  /**
   * Call after a time without reading, such as a pause: what is still held does
   * not count as pressed again.
   */
  forget(): void {
    this.actions.releaseKeys();
    this.read();
  }

  /** What the player used last. */
  get device(): Device {
    return this.actions.device;
  }

  /** Call once per frame. Reads the gamepads as they are right now. */
  read(): ActionState<A | Action> {
    return this.actions.read(navigator.getGamepads?.() ?? []);
  }
}
