// Every sound event of docs/diseno.md, section 5: which files it uses, how loud
// it is and whether it loops. No Phaser. docs/audio.md explains how to play them.
// The files are built by herramientas/sonidos/crear.mjs.

export type Sound = {
  channel: 'music' | 'sfx';
  /** 0 to 1, before the player's volume. */
  volume: number;
  /**
   * For a loop, the seconds of the file that repeat. The file carries a little
   * of the loop before and after them, so that the codec cannot leave a click.
   */
  loop: { start: number; end: number } | null;
  /** Names in public/audio/. More than one: play them as variants. */
  files: readonly string[];
};

/** Volume settings go from 0 to 10. */
export const VOLUME_STEPS = 10;
export const DEFAULT_VOLUMES = { music: 7, sfx: 8 } as const;

/**
 * Room for the music and one effect to add up at volume 10 without clipping.
 * It scales both channels alike, so the balance between sounds does not change.
 */
export const HEADROOM = 0.65;

/** Highest sample of the decoded music files and effect files. */
export const FILE_PEAK = { music: 0.6, sfx: 0.95 } as const;

/** When the fade of the exploration music starts and how long it takes. */
export const MUSIC_FADE_MS = 1500;

function music(volume: number, name: string, end: number): Sound {
  const loop = { start: 0.5, end };
  return { channel: 'music', volume, loop, files: [name] };
}

/** An effect with one file, or with `variants` numbered files. */
function sfx(volume: number, name: string, variants = 1): Sound {
  const files =
    variants === 1
      ? [name]
      : Array.from({ length: variants }, (_, i) => `${name}-${i + 1}`);
  return { channel: 'sfx', volume, loop: null, files };
}

export const SOUNDS = {
  music_explore: music(0.65, 'musica-explorar', 44.461179),
  music_boss: music(0.75, 'musica-pelea', 44.944444),
  ui_move: sfx(0.75, 'menu-mover', 2),
  ui_confirm: sfx(0.5, 'menu-elegir'),
  ui_back: sfx(0.31, 'menu-volver'),
  mouse_step: sfx(0.75, 'raton-paso', 5),
  mouse_jump: sfx(0.62, 'raton-salto', 3),
  mouse_land: sfx(0.68, 'raton-caida', 3),
  mouse_swing: sfx(1, 'raton-golpe', 3),
  mouse_swing_charged: sfx(0.98, 'raton-golpe-cargado', 2),
  mouse_hurt: sfx(1, 'raton-dano', 3),
  mouse_defeat: sfx(0.7, 'raton-derrota'),
  puddle_enter: sfx(0.85, 'charco'),
  absorb_start: sfx(0.66, 'absorber-inicio'),
  absorb_done: sfx(0.61, 'absorber-listo'),
  blot_hit: sfx(1, 'mancha-golpe', 3),
  blot_break: sfx(1, 'mancha-rota'),
  checkpoint: sfx(0.52, 'tintero'),
  arena_close: sfx(1, 'sala-cierra'),
  boss_appear: sfx(1, 'monstruo-aparece'),
  boss_warn_1: sfx(1, 'aviso-manotazo'),
  boss_warn_2: sfx(1, 'aviso-gota'),
  boss_warn_3: sfx(1, 'aviso-ola'),
  boss_slam: sfx(1, 'manotazo', 2),
  boss_drop_launch: sfx(1, 'gota-sale'),
  boss_drop_land: sfx(1, 'gota-cae', 2),
  boss_wave: sfx(0.99, 'ola'),
  boss_tired: sfx(0.66, 'cansado'),
  boss_hurt: sfx(0.9, 'monstruo-herido', 3),
  boss_block: sfx(0.92, 'rebote', 2),
  boss_phase_2: sfx(1, 'monstruo-fase-2'),
  boss_defeat: sfx(1, 'monstruo-derrota'),
  victory: sfx(0.78, 'victoria'),
} satisfies Record<string, Sound>;

export type SoundId = keyof typeof SOUNDS;

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

/**
 * While one of these sounds plays, the music drops to `level` times its gain, so
 * that the warning is heard on any speaker. It falls in `attackMs` and comes
 * back in `releaseMs` after the sound ends.
 */
export const MUSIC_DUCK = {
  sounds: [
    'boss_appear',
    'boss_warn_1',
    'boss_warn_2',
    'boss_warn_3',
    'boss_phase_2',
  ],
  level: 0.45,
  attackMs: 60,
  releaseMs: 350,
} as const satisfies {
  sounds: readonly SoundId[];
  level: number;
  attackMs: number;
  releaseMs: number;
};

/** Where a file of the manifest is, inside public/. */
export function soundPath(name: string): string {
  return `audio/${name}.ogg`;
}

/** Gain to play a sound with, for a volume setting from 0 to 10. */
export function gain(id: SoundId, setting: number): number {
  return (SOUNDS[id].volume * HEADROOM * setting) / VOLUME_STEPS;
}

/**
 * The file to play now. It is never the one played just before when there are
 * others. `random` gives a number from 0 to 1, without the 1.
 */
export function pickFile(
  id: SoundId,
  previous: string | null,
  random: () => number,
): string {
  const { files }: Sound = SOUNDS[id];
  const others = files.filter((name) => name !== previous);
  const list = others.length > 0 ? others : files;
  return list[Math.floor(random() * list.length)];
}
