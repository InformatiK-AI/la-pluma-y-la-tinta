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
  music_explore: music(0.65, 'musica-explorar', 52.863979),
  music_boss: music(0.9, 'musica-pelea', 44.136354),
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

/** Heard only in the final room, so the title does not have to wait for it. */
export const isFightSound = (id: SoundId): boolean =>
  /^(music_boss|boss_\w+|arena_close|mouse_hurt|mouse_defeat|victory)$/.test(
    id,
  );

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
  // A small and slow step: the warnings come every few seconds, and a deep
  // drop each time would make the music seem to stop and start.
  level: 0.75,
  attackMs: 120,
  releaseMs: 900,
} as const satisfies {
  sounds: readonly SoundId[];
  level: number;
  attackMs: number;
  releaseMs: number;
};

/**
 * During the fight many effects pile up, so these sound at this part of their
 * gain while there is a fight. Outside it they do not change. What is not here,
 * such as the warnings, keeps its whole gain.
 */
export const FIGHT_LEVELS: Partial<Record<SoundId, number>> = {
  mouse_step: 0.6,
  mouse_jump: 0.7,
  mouse_land: 0.7,
  mouse_swing: 0.6,
  mouse_swing_charged: 0.65,
  mouse_hurt: 0.8,
  puddle_enter: 0.5,
  absorb_start: 0.7,
  absorb_done: 0.7,
  boss_slam: 0.6,
  boss_drop_launch: 0.55,
  boss_drop_land: 0.6,
  boss_wave: 0.6,
  boss_tired: 0.45,
  boss_hurt: 0.65,
  boss_block: 0.5,
};

/** Gain of an effect that sounds while there is a fight. */
export function fightGain(id: SoundId, setting: number): number {
  return gain(id, setting) * (FIGHT_LEVELS[id] ?? 1);
}

// The sound of the sunken library. These are not events of docs/diseno.md: the
// bed loops under everything and the game plays the details at random over it.
// Both use the volume of the effects.

export const AMBIENCE = {
  bed: {
    channel: 'sfx',
    volume: 0.6,
    loop: { start: 0.5, end: 32.5 },
    files: ['ambiente-biblioteca'],
  },
  /** While the fight music plays, the bed drops to this part of its gain. */
  bossBedLevel: 0.35,
  /** Silence between the start of one detail and the next. */
  gapMs: { min: 2200, max: 6500 },
  /** Details are placed at random from -maxPan (left) to maxPan (right). */
  maxPan: 0.7,
} as const satisfies Record<string, unknown> & { bed: Sound };

/** `weight`: how often a family is chosen, next to the others. */
export const AMBIENCE_DETAILS = {
  ambient_drip: detail(1, 'ambiente-gota', 4, 5),
  ambient_creak: detail(1, 'ambiente-crujido', 3, 2),
  ambient_paper: detail(0.9, 'ambiente-papel', 3, 2),
  ambient_bubbles: detail(0.9, 'ambiente-burbujas', 2, 2),
  ambient_moan: detail(1, 'ambiente-lamento', 2, 1),
};

export type DetailId = keyof typeof AMBIENCE_DETAILS;

export const DETAIL_IDS = Object.keys(AMBIENCE_DETAILS) as DetailId[];

function detail(
  volume: number,
  name: string,
  variants: number,
  weight: number,
) {
  return { ...sfx(volume, name, variants), weight };
}

/** Gain of the bed or of a detail, for a volume setting of the effects. */
export function ambienceGain(volume: number, setting: number): number {
  return (volume * HEADROOM * setting) / VOLUME_STEPS;
}

/**
 * The detail to play next, how long to wait for it and where to place it. It
 * never repeats the file given as `previous`. `random` gives a number from 0 to
 * 1, without the 1.
 */
export function nextDetail(previous: string | null, random: () => number) {
  const total = DETAIL_IDS.reduce(
    (n, id) => n + AMBIENCE_DETAILS[id].weight,
    0,
  );
  let turn = random() * total;
  const id =
    DETAIL_IDS.find((key) => {
      turn -= AMBIENCE_DETAILS[key].weight;
      return turn < 0;
    }) ?? DETAIL_IDS[0];
  const { min, max } = AMBIENCE.gapMs;
  return {
    id,
    file: pickFrom(AMBIENCE_DETAILS[id].files, previous, random),
    delayMs: Math.round(min + random() * (max - min)),
    pan: (random() * 2 - 1) * AMBIENCE.maxPan,
  };
}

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
  return pickFrom(SOUNDS[id].files, previous, random);
}

function pickFrom(
  files: readonly string[],
  previous: string | null,
  random: () => number,
): string {
  const others = files.filter((name) => name !== previous);
  const list = others.length > 0 ? others : files;
  return list[Math.floor(random() * list.length)];
}
