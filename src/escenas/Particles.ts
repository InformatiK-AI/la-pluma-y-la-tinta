// What floats and what jumps: smoke of the fires, steam of the cold water, and
// the drops and the dust that a step, a fall or a blow of the monster raises.
// Drops are small and pale, so that they are never taken for an attack.
import Phaser from 'phaser';
import { MONSTER_BOX } from '../reglas/arena';
import type { GameEvent } from '../reglas/events';
import { GROUND, type Level } from '../reglas/level';
import { effectOn } from './effects';
import { noise, some } from './haze';
import type { Lights } from './Lights';
import { CRACKS, DEPTHS, WATER_LINE } from './libraryMap';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
const PUFF = 'puff';
const BEAD = 'bead';
const SMOKE = { warm: 0xd9c3a0, teal: 0xa9d6cf, red: 0xc9756c } as const;
const STEAM = 0xb9c6c0;
const DUST = 0xc0b08e;
/** Milliseconds between two of them, in all of the screen. */
const EVERY = { smoke: 30, steam: 80, rain: 45 } as const;
const { FloatBetween } = Phaser.Math;

function createTextures({ textures }: Phaser.Scene): void {
  if (textures.exists(PUFF)) return;
  const puff = textures.createCanvas(PUFF, 96, 96);
  const bead = textures.createCanvas(BEAD, 12, 12);
  if (!puff || !bead) return;
  const image = puff.context.createImageData(96, 96);
  for (let i = 0; i < 96 * 96; i++) {
    const [x, y] = [i % 96, Math.floor(i / 96)];
    const far = Math.hypot(x / 47.5 - 1, y / 47.5 - 1);
    const cloud =
      0.65 * noise(x / 17, y / 17, 99, 71) + 0.35 * noise(x / 7, y / 7, 99, 73);
    const thick = Math.max(0, 1 - far) ** 0.9 * Math.max(0, cloud * 2.6 - 0.6);
    image.data.set([255, 255, 255, 255 * Math.min(1, thick)], i * 4);
  }
  puff.context.putImageData(image, 0, 0);
  puff.refresh();
  const shine = bead.context.createRadialGradient(5, 5, 0, 6, 6, 6);
  shine.addColorStop(0, 'rgba(255, 255, 255, 1)');
  shine.addColorStop(0.5, 'rgba(222, 232, 214, .9)');
  shine.addColorStop(1, 'rgba(180, 196, 180, 0)');
  bead.context.fillStyle = shine;
  bead.context.fillRect(0, 0, 12, 12);
  bead.refresh();
}

export class Particles {
  private readonly on: boolean;
  /** One for each layer, so that they move with their fire. */
  private readonly smoke = new Map<number, Emitter>();
  private readonly steam: Emitter[] = [];
  private beads: Emitter | null = null;
  private dust: Emitter | null = null;
  private tint: number = SMOKE.warm;
  private readonly wait = { smoke: 0, steam: 0, rain: 0 };

  /** What floats goes behind the mouse. */
  constructor(private readonly scene: Phaser.Scene) {
    this.on = scene.renderer.type === Phaser.WEBGL;
    if (!this.on) return;
    createTextures(scene);
    for (const depth of [DEPTHS.near, 1]) {
      this.smoke.set(
        depth,
        this.puffs(depth, {
          speedY: { min: -74, max: -38 },
          speedX: { min: -9, max: 14 },
          accelerationX: { min: -7, max: 9 },
          scaleX: { start: 0.09, end: 0.95 },
          scaleY: { start: 0.2, end: 1.35 },
          alpha: this.breath(1),
          lifespan: { min: 2300, max: 3900 },
        }),
      );
      this.steam.push(
        this.puffs(depth, {
          speedY: { min: -26, max: -9 },
          speedX: { min: -14, max: 14 },
          scaleX: { start: 0.7, end: 2.7 },
          scaleY: { start: 0.35, end: 1.5 },
          alpha: this.breath(0.56),
          lifespan: { min: 3200, max: 5600 },
        }),
      );
    }
  }

  /** What jumps goes in front of it. */
  addFront(): void {
    if (!this.on) return;
    this.dust = this.puffs(1, {
      speedX: { min: -120, max: 120 },
      speedY: { min: -46, max: -6 },
      scaleX: { start: 0.16, end: 0.85 },
      scaleY: { start: 0.1, end: 0.5 },
      alpha: this.breath(0.9),
      lifespan: { min: 420, max: 950 },
    });
    this.beads = this.scene.add.particles(0, 0, BEAD, {
      speedX: { min: -130, max: 130 },
      speedY: { min: -330, max: -90 },
      gravityY: 1050,
      scale: { start: 0.85, end: 0.3 },
      alpha: { start: 1, end: 0.35 },
      lifespan: { min: 260, max: 560 },
      emitting: false,
    });
  }

  private puffs(
    depth: number,
    config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig,
  ): Emitter {
    return this.scene.add
      .particles(0, 0, PUFF, {
        ...config,
        rotate: { onEmit: () => FloatBetween(0, 360) },
        tint: { onEmit: () => this.tint },
        emitting: false,
      })
      .setScrollFactor(depth, 1);
  }

  /** It appears, and goes away more slowly. */
  private breath(most: number) {
    return {
      onEmit: () => 0,
      onUpdate: (_: unknown, __: string, t: number) =>
        most * Math.min(1, t * 6) * (1 - t) ** 1.2,
    };
  }

  private puff(
    emitter: Emitter | null | undefined,
    tint: number,
    x: number,
    y: number,
    many = 1,
  ): void {
    this.tint = tint;
    emitter?.emitParticleAt(x, y, many);
  }

  /** Reacts to what happened in a step of the rules. */
  hear(event: GameEvent, { mouse, fight }: Level, floorAt: Floor): void {
    if (!this.on || !effectOn('particles')) return;
    const { x, facing } = mouse;
    const splash = (at: number, drops: number, dust: number, wide = 20) => {
      const y = floorAt(at);
      for (let i = 0; i < drops; i++) {
        this.beads?.emitParticleAt(at + FloatBetween(-wide, wide), y - 2, 1);
      }
      for (let i = 0; i < dust; i++) {
        const side = FloatBetween(-wide, wide);
        this.puff(this.dust, DUST, at + side, y - 6);
      }
    };
    if (event === 'mouse_step') splash(x - 14 * facing, 5, 2, 8);
    if (event === 'mouse_jump') splash(x, 7, 4);
    if (event === 'mouse_land') splash(x, 15, 7, 26);
    if (event === 'mouse_defeat') splash(x, 10, 8, 40);
    if (event === 'arena_close') splash(x - 60, 0, 8, 60);
    if (event === 'boss_slam') splash(MONSTER_BOX.left - 50, 34, 16, 110);
    if (event === 'boss_wave') splash(MONSTER_BOX.left - 20, 16, 7, 40);
    if (event === 'boss_drop_land' && fight?.splash) {
      splash(fight.splash.x, 22, 10, 80);
    }
    if (event === 'boss_defeat') splash(MONSTER_BOX.left + 120, 40, 26, 190);
  }

  /** `gaps` are the places of the ground with water. */
  draw(
    lights: Lights,
    floorAt: Floor,
    gaps: readonly { left: number; right: number }[],
    delta: number,
  ): void {
    if (!this.on) return;
    const on = effectOn('particles');
    const all = [...this.smoke.values(), ...this.steam, this.beads, this.dust];
    for (const emitter of all) emitter?.setVisible(on);
    if (!on) return;
    const { scrollX } = this.scene.cameras.main;
    const width = this.scene.scale.width;
    const due = (kind: keyof typeof EVERY): boolean => {
      this.wait[kind] = Math.min(this.wait[kind] + delta, 3 * EVERY[kind]);
      if (this.wait[kind] < EVERY[kind]) return false;
      this.wait[kind] -= EVERY[kind];
      return true;
    };
    if (due('smoke')) {
      const { place, tone } = lights.someFlame() ?? {};
      if (place && tone) {
        const emitter = this.smoke.get(place.depth);
        this.puff(emitter, SMOKE[tone], place.x, place.y);
      }
    }
    if (due('steam')) {
      const x = FloatBetween(-60, width + 60);
      // A block of the ground would be behind it.
      if (floorAt(scrollX + x) >= GROUND) {
        const place = scrollX * DEPTHS.near + x;
        this.puff(this.steam[0], STEAM, place, WATER_LINE - 4);
      }
      for (const { left, right } of gaps) {
        if (right < scrollX - 80 || left > scrollX + width + 80) continue;
        const at = FloatBetween(left + 14, right - 14);
        this.puff(this.steam[1], STEAM, at, GROUND + 14);
      }
    }
    if (!effectOn('rain') || !due('rain')) return;
    for (const [i, { x, wide }] of CRACKS.entries()) {
      if (x < scrollX - 60 || x > scrollX + width + 60) continue;
      const at = x + (2 * some(i + this.scene.time.now) - 1) * wide * 0.9;
      this.beads?.emitParticleAt(at, floorAt(at) - 2, 2);
    }
  }
}

type Floor = (x: number) => number;
