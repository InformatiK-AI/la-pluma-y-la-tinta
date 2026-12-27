import Phaser from 'phaser';
import type { GameEvent, MenuEvent } from '../reglas/events';
import type { Fight } from '../reglas/fight';
import { type Level, musicOf } from '../reglas/level';
import type { Page } from '../reglas/menu';
import { createMix, type Mix, stepMix } from '../reglas/mixer';
import {
  AMBIENCE,
  AMBIENCE_DETAILS,
  ambienceGain,
  fightGain,
  gain,
  isFightSound,
  MUSIC_DUCK,
  nextDetail,
  pickFile,
  SOUND_IDS,
  SOUNDS,
  type Sound,
  type SoundId,
  soundPath,
} from '../reglas/sounds';
import { assetUrl } from './assets';
import { HAPPENED, SCREEN_CHANGED } from './gameEvents';
import { JOURNEY } from './LevelScene';
import { settings, VOLUMES_CHANGED } from './settings';

/** Phaser's types leave out what only some browsers have. */
type AnySound =
  | Phaser.Sound.WebAudioSound
  | Phaser.Sound.HTML5AudioSound
  | Phaser.Sound.NoAudioSound;
/** An effect or a detail of the ambience while it sounds. */
interface Playing {
  id: string;
  sound: AnySound;
  /** Its gain for a volume setting of the effects. */
  gain: (setting: number) => number;
}

const LOOP = 'loop';
/** A sound that the browser allows later than this would seem a mistake. */
const LATE_MS = 500;
const LOG_LENGTH = 400;
const DUCKING: ReadonlySet<string> = new Set(MUSIC_DUCK.sounds);
const isMenuSound = (id: string) => id.startsWith('ui_');
/** Menus and the details of the library do not belong to a fight. */
const outlivesFight = (id: string) =>
  isMenuSound(id) || id.startsWith('ambient_');
const isWarning = (id: string) => id.startsWith('boss_warn_');

declare global {
  /** Read by the browser tests. The game never uses it. */
  var gameSound:
    | {
        /** The last effects that began, in order. */
        log: string[];
        state: () => {
          music: string | null;
          musicVolume: number;
          bedVolume: number;
          effects: string[];
          paused: boolean;
        };
      }
    | undefined;
}

/**
 * Everything that is heard. It draws nothing and runs beside the other Scenes
 * all the time, so the music goes on from one to the next.
 */
export class SoundScene extends Phaser.Scene {
  private level: Level | null = null;
  /** The fight whose sounds are playing. */
  private fight: Fight | null = null;
  private screen: Page | null = null;
  private hidden = false;
  private paused = false;
  private mix: Mix = createMix(null);
  private music: { id: SoundId; sound: AnySound } | null = null;
  private bed: AnySound | null = null;
  private readonly playing = new Set<Playing>();
  /** The absorption that is under way, cut if it is cancelled. */
  private absorbing: Playing | null = null;
  private detail = nextDetail(null, Math.random);
  private detailMs = this.detail.delayMs;
  private readonly lastFile: Partial<Record<SoundId, string>> = {};
  /** The key that lets the browser play is heard a moment before it does. */
  private waiting: { id: SoundId; at: number } | null = null;
  private readonly log: string[] = [];

  constructor() {
    super({ key: 'Sound', active: true });
  }

  /** Before the level exists, so that none of its events is lost. */
  init(): void {
    const { HIDDEN, VISIBLE } = Phaser.Core.Events;
    const heard: [string, (...args: never[]) => void][] = [
      [HAPPENED, this.hear],
      [JOURNEY.restarted, this.restart],
      [SCREEN_CHANGED, this.changeScreen],
      [VOLUMES_CHANGED, this.changeVolumes],
      [HIDDEN, this.hide],
      [VISIBLE, this.show],
    ];
    for (const [name, call] of heard) this.game.events.on(name, call, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const [name, call] of heard) this.game.events.off(name, call, this);
    });
    globalThis.gameSound = {
      log: this.log,
      state: () => ({
        music: this.music?.sound.isPlaying ? this.music.id : null,
        musicVolume: this.music?.sound.volume ?? 0,
        bedVolume: this.bed?.isPlaying ? this.bed.volume : 0,
        effects: [...this.playing]
          .filter(({ sound }) => sound.isPlaying)
          .map(({ id }) => id),
        paused: this.paused,
      }),
    };
  }

  override update(_time: number, delta: number): void {
    const { level } = this;
    if (!level) return;
    this.setPaused(this.hidden || this.screen === 'pause');
    if (this.paused || !this.audible) return;
    // Phaser only learns it from its own request, and without it the music
    // would go on when the window loses the focus.
    if (this.sound.locked) Object.assign(this.sound, { unlocked: true });
    if (this.waiting) {
      const { id, at } = this.waiting;
      this.waiting = null;
      if (performance.now() - at < LATE_MS) this.playEffect(id);
    }
    if (this.fight !== level.fight) {
      // The mouse came back to the inkwell: that fight is over.
      if (this.fight) this.stopEffects((id) => !outlivesFight(id));
      this.fight = level.fight;
    }
    if (this.absorbing && level.mouse.action !== 'absorber') {
      this.absorbing.sound.destroy();
      this.absorbing = null;
    }
    const warning = [...this.playing].some(({ id }) => DUCKING.has(id));
    stepMix(this.mix, musicOf(level), warning, delta);
    this.playMusic();
    this.playAmbience(delta);
  }

  /** Until the first key or click, and without focus, nothing can be heard. */
  private get audible(): boolean {
    const { sound } = this;
    return 'context' in sound
      ? sound.context.state === 'running'
      : !sound.locked;
  }

  private hear(id: GameEvent | MenuEvent): void {
    if (id === 'absorb_done') this.absorbing = null;
    if (id === 'boss_defeat') this.stopEffects(isWarning);
    if (this.audible) {
      this.playEffect(id);
      return;
    }
    // Phaser would keep them all and play them at the same time later.
    if (!isMenuSound(id)) return;
    this.waiting = { id, at: performance.now() };
    // Phaser only asks after a key, a click or a touch. A menu can also be
    // used with a gamepad, and some browsers accept its buttons.
    if (this.sound.locked && 'context' in this.sound) {
      this.sound.context.resume().catch(() => {});
    }
  }

  private restart(level: Level): void {
    this.level = level;
    this.fight = null;
    this.absorbing = null;
    this.stopEffects((id) => !outlivesFight(id));
    // The same song goes on from the title to the level, without a cut.
    const wanted = musicOf(level);
    if (this.mix.song !== wanted) {
      this.mix = { ...createMix(wanted), bed: this.mix.bed };
      this.stopMusic();
    }
    // The title is already there: the sounds never make it wait.
    this.loadFiles([
      ...SOUND_IDS.filter((id) => !isFightSound(id)).map((id) => SOUNDS[id]),
      AMBIENCE.bed,
      ...Object.values(AMBIENCE_DETAILS),
    ]);
  }

  private changeScreen(page: Page | null): void {
    this.screen = page;
    // While the player walks to the final room there is time for the rest.
    if (page === null) {
      this.loadFiles(SOUND_IDS.filter(isFightSound).map((id) => SOUNDS[id]));
    }
  }

  /** The music and the bed take the new volume in the next frame. */
  private changeVolumes(): void {
    for (const { sound, gain } of this.playing) {
      sound.setVolume(gain(settings.volumes.sfx));
    }
  }
  private hide(): void {
    this.hidden = true;
    // Nothing else runs until the page is seen again.
    this.setPaused(true);
  }

  private show(): void {
    this.hidden = false;
  }

  /** The menu keeps its sounds, because the pause is one of them. */
  private setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    const sounds = [...this.playing]
      .filter(({ id }) => !isMenuSound(id))
      .map(({ sound }) => sound);
    for (const sound of [...sounds, this.music?.sound, this.bed]) {
      if (paused) sound?.pause();
      else sound?.resume();
    }
  }

  /** What is already loaded or on its way is not asked for again. */
  private loadFiles(sounds: readonly Pick<Sound, 'files'>[]): void {
    for (const name of sounds.flatMap(({ files }) => files)) {
      this.load.audio(name, assetUrl(soundPath(name)));
    }
    this.load.start();
  }

  private playEffect(id: SoundId): void {
    const file = pickFile(id, this.lastFile[id] ?? null, Math.random);
    this.lastFile[id] = file;
    const level = this.level?.fight ? fightGain : gain;
    const effect = this.play(id, file, (setting) => level(id, setting));
    if (id === 'absorb_start') this.absorbing = effect;
  }

  /** A file that is missing, or that the browser cannot read, is just silent. */
  private play(
    id: string,
    file: string,
    gain: Playing['gain'],
    pan = 0,
  ): Playing | null {
    if (!this.cache.audio.exists(file)) return null;
    const sound: AnySound = this.sound.add(file);
    const effect = { id, sound, gain };
    this.playing.add(effect);
    sound.once(Phaser.Sound.Events.DESTROY, () => this.playing.delete(effect));
    sound.once(Phaser.Sound.Events.COMPLETE, () => sound.destroy());
    sound.play({ volume: gain(settings.volumes.sfx), pan });
    this.log.push(id);
    if (this.log.length > LOG_LENGTH) this.log.shift();
    return effect;
  }

  private stopEffects(which: (id: string) => boolean): void {
    for (const { id, sound } of [...this.playing]) {
      if (which(id)) sound.destroy();
    }
  }

  private playMusic(): void {
    const { song, fade, duck } = this.mix;
    if (this.music?.id !== song) this.stopMusic();
    if (!song) return;
    const volume = gain(song, settings.volumes.music) * fade * duck;
    if (this.music) {
      this.music.sound.setVolume(volume);
    } else {
      const sound = this.playLoop(SOUNDS[song], volume);
      if (sound) this.music = { id: song, sound };
    }
  }

  private stopMusic(): void {
    this.music?.sound.destroy();
    this.music = null;
  }

  private playAmbience(delta: number): void {
    const { bed: level, duck } = this.mix;
    const { bed } = AMBIENCE;
    const volume =
      ambienceGain(bed.volume, settings.volumes.sfx) * level * duck;
    if (this.bed) this.bed.setVolume(volume);
    else this.bed = this.playLoop(bed, volume);

    this.detailMs -= delta;
    if (this.detailMs > 0) return;
    const { id, file, pan } = this.detail;
    const { volume: own } = AMBIENCE_DETAILS[id];
    // Drips and moans would only add noise to a fight.
    if (this.mix.song !== 'music_boss') {
      this.play(id, file, (setting) => ambienceGain(own, setting), pan);
    }
    this.detail = nextDetail(file, Math.random);
    this.detailMs = this.detail.delayMs;
  }

  /** Repeats only the part of the file that joins with itself. */
  private playLoop({ files, loop }: Sound, volume: number): AnySound | null {
    const [file] = files;
    if (!loop || !this.cache.audio.exists(file)) return null;
    const sound: AnySound = this.sound.add(file);
    sound.addMarker({
      name: LOOP,
      start: loop.start,
      duration: loop.end - loop.start,
      config: { loop: true },
    });
    sound.play(LOOP, { volume });
    return sound;
  }
}
