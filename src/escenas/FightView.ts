import Phaser from 'phaser';
import { GROUND, MONSTER_BOX, MONSTER_X } from '../reglas/arena';
import { DIFFICULTIES, SCREEN } from '../reglas/contract';
import type { GameEvent } from '../reglas/events';
import { type Fight, LAUNCH_MS, SPLASH, WAVE } from '../reglas/fight';
import type { Level } from '../reglas/level';
import { monsterFrame, type PoseInfo } from '../reglas/monsterPose';
import { STEP_MS } from '../reglas/mouse';
import {
  type AnimationInfo,
  animationsOf,
  loadPagedCharacter,
} from './characters';
import { drawPuddle } from './grey';

const CHARACTER = 'monstruo';
/** Blue is only for the ink that can be absorbed, so what hurts is black. */
const INK = 0x14110e;
const EDGE = 0xe9e2d0;
const BAR = { y: 40, width: 440, height: 18, lost: 0x55504a } as const;
/** Highest point of the drop, over the straight line of its flight. */
const FLIGHT_RISE = 250;
const SPLASH_MS = 420;
const SPARK_MS = 260;
const BAR_SHOCK_MS = 200;

/** Shake of the camera: how long and how much of the screen. */
const SHAKES: Partial<Record<GameEvent, [number, number]>> = {
  arena_close: [220, 0.004],
  boss_slam: [220, 0.008],
  boss_drop_land: [200, 0.006],
  boss_wave: [160, 0.003],
  boss_phase_2: [500, 0.005],
  boss_defeat: [900, 0.006],
  mouse_hurt: [120, 0.004],
  mouse_defeat: [300, 0.006],
};

interface Launch {
  launch?: { x: number; y: number };
}
interface Effect {
  kind: 'splash' | 'hurt' | 'block';
  x: number;
  y: number;
  ms: number;
}
type Graphics = Phaser.GameObjects.Graphics;
const { Linear } = Phaser.Math;

/** Draws the monster and its attacks. It only reads the state of the fight. */
export class FightView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly infos: Record<string, AnimationInfo & PoseInfo & Launch>;
  private readonly back: Graphics;
  private front!: Graphics;
  private bar!: Graphics;
  private effects: Effect[] = [];

  static preload(scene: Phaser.Scene): void {
    loadPagedCharacter(scene, CHARACTER);
  }

  /** What goes behind the mouse. */
  constructor(private readonly scene: Phaser.Scene) {
    this.infos = animationsOf(scene, CHARACTER);
    this.back = scene.add.graphics();
    this.sprite = scene.add.sprite(MONSTER_X, GROUND, CHARACTER);
  }

  /** What goes over the mouse. */
  addFront(): void {
    this.front = this.scene.add.graphics();
    this.bar = this.scene.add.graphics().setScrollFactor(0);
  }

  /** Reacts to what happened in a step of the rules. */
  hear(event: GameEvent, { mouse, fight }: Level): void {
    const shake = SHAKES[event];
    if (shake) this.scene.cameras.main.shake(shake[0], shake[1], true);
    const contact = { x: MONSTER_BOX.left + 18, y: mouse.y - 56, ms: 0 };
    if (event === 'boss_hurt' || event === 'boss_defeat') {
      this.effects.push({ kind: 'hurt', ...contact });
    }
    if (event === 'boss_block')
      this.effects.push({ kind: 'block', ...contact });
    if (event === 'boss_drop_land' && fight?.splash) {
      this.effects.push({
        kind: 'splash',
        x: fight.splash.x,
        y: GROUND,
        ms: 0,
      });
    }
  }

  /** `blend` is the part of a step since the last one, from 0 to 1. */
  draw({ fight }: Level, timeMs: number, deltaMs: number, blend: number): void {
    this.sprite.setFrame(monsterFrame(fight, this.infos, timeMs));
    this.back.clear();
    this.front.clear();
    this.bar.clear();
    if (!fight) {
      this.effects = [];
      return;
    }
    for (const puddle of fight.puddles) {
      drawPuddle(this.back, puddle, GROUND, true, timeMs);
    }
    if (fight.target !== null) this.drawDrop(fight, fight.target);
    if (fight.wave !== null) {
      const ahead = WAVE.speed * (STEP_MS / 1000) * (1 - blend);
      drawWave(this.front, fight.wave + ahead, timeMs);
    }
    for (const effect of this.effects) {
      effect.ms += deltaMs;
      drawEffect(this.front, effect);
    }
    this.effects = this.effects.filter(
      ({ kind, ms }) => ms < (kind === 'splash' ? SPLASH_MS : SPARK_MS),
    );
    if (fight.state !== 'defeat') this.drawBar(fight);
  }

  /** The shadow where it will fall and, once launched, the drop itself. */
  private drawDrop(fight: Fight, target: number): void {
    const { telegraphMs, attackMs } = DIFFICULTIES[fight.difficulty].attacks[1];
    const attacking = fight.state === 'attack';
    const passed = attacking
      ? telegraphMs + fight.stateMs
      : (fight.stateMs / fight.durationMs) * telegraphMs;
    const share = Math.min(1, passed / (telegraphMs + attackMs));
    const inner = SPLASH.width * share;
    this.front
      .fillStyle(INK, 0.45)
      .fillEllipse(target, GROUND + 2, SPLASH.width, 20)
      .fillStyle(INK, 0.9)
      .fillEllipse(target, GROUND + 2, inner, 20 * share)
      .lineStyle(3, EDGE, 0.95)
      .strokeEllipse(target, GROUND + 2, SPLASH.width, 20);
    // Marks at both ends that close in, so that the area is seen at a glance.
    const lift = 10 + 6 * Math.sin(passed / 70);
    for (const side of [-1, 1]) {
      const x = target + (side * SPLASH.width) / 2;
      this.front
        .fillStyle(INK)
        .fillTriangle(x - 9, 570 - lift, x + 9, 570 - lift, x, 588 - lift)
        .lineStyle(2, EDGE)
        .strokeTriangle(x - 9, 570 - lift, x + 9, 570 - lift, x, 588 - lift);
    }
    if (!attacking || fight.stateMs < LAUNCH_MS) return;
    const from = this.infos.ataque_2.launch ?? { x: -278, y: -193 };
    const at = (t: number) => ({
      x: Linear(MONSTER_X + from.x, target, t),
      y:
        Linear(GROUND + from.y, GROUND - 30, t) - 4 * FLIGHT_RISE * t * (1 - t),
    });
    const t = (fight.stateMs - LAUNCH_MS) / (fight.durationMs - LAUNCH_MS);
    const [now, before] = [at(t), at(t - 0.04)];
    const angle = Math.atan2(now.y - before.y, now.x - before.x);
    drawBlob(this.front, now.x, now.y, Linear(18, 42, t), angle);
  }

  /** One part for each point of health, and a mark where phase 2 begins. */
  private drawBar(fight: Fight): void {
    const { monsterHealth, phase2At } = DIFFICULTIES[fight.difficulty];
    const shock = Math.max(0, 1 - fight.sinceHurtMs / BAR_SHOCK_MS);
    const { y, width, height, lost } = BAR;
    const left = (SCREEN.width - width) / 2;
    const top =
      y + (shock > 0 ? 4 * shock * Math.sin(fight.sinceHurtMs / 14) : 0);
    const part = width / monsterHealth;
    this.bar
      .fillStyle(INK)
      .fillRoundedRect(left - 7, top - 7, width + 14, height + 14, 6);
    for (let i = 0; i < monsterHealth; i++) {
      this.bar
        .fillStyle(i < fight.health ? EDGE : lost)
        .fillRect(left + i * part + 1, top, part - 2, height);
    }
    const x = left + phase2At * part;
    this.bar
      .fillStyle(INK)
      .fillTriangle(
        x - 9,
        top + height + 16,
        x + 9,
        top + height + 16,
        x,
        top + height,
      )
      .fillStyle(EDGE)
      .fillTriangle(
        x - 4,
        top + height + 13,
        x + 4,
        top + height + 13,
        x,
        top + height + 5,
      );
  }
}

/** A drop with its tail behind it. */
function drawBlob(
  graphics: Graphics,
  x: number,
  y: number,
  radius: number,
  angle: number,
): void {
  const shape = (colour: number, size: number) => {
    const r = radius * size;
    const side = (turn: number) => [
      x + r * Math.cos(angle + turn),
      y + r * Math.sin(angle + turn),
    ];
    const [ax, ay] = side(Math.PI / 2 + 0.35);
    const [bx, by] = side(-Math.PI / 2 - 0.35);
    const tail = radius * 2.3 * size;
    graphics
      .fillStyle(colour)
      .fillCircle(x, y, r)
      .fillTriangle(
        ...([ax, ay, bx, by] as [number, number, number, number]),
        x - tail * Math.cos(angle),
        y - tail * Math.sin(angle),
      );
  };
  shape(EDGE, 1);
  shape(INK, 0.88);
  graphics
    .fillStyle(EDGE, 0.8)
    .fillEllipse(
      x - radius * 0.3,
      y - radius * 0.35,
      radius * 0.4,
      radius * 0.22,
    );
}

/** It fills its box of 64 x 56, which is what hurts, and leaves ink behind. */
function drawWave(graphics: Graphics, left: number, timeMs: number): void {
  const { width, height } = WAVE;
  const beat = Math.sin(timeMs / 60);
  const right = left + width;
  graphics.fillStyle(INK, 0.55);
  for (const [i, size] of [30, 22, 14].entries()) {
    const x = right + 18 + i * 34;
    if (x < MONSTER_BOX.left + 90) {
      graphics.fillEllipse(x, GROUND - size / 4, 46, size + 3 * beat);
    }
  }
  // The crest leans forwards, over the claw that touches the ground first.
  const crest = [
    ...[0, 0, 5, -14, 14, -26, 8, -34, 2, -height + 6],
    ...[18, -height, 36, -height + 4, 50, -34, 58, -16, width, 0],
  ];
  const points = [];
  for (let i = 0; i < crest.length; i += 2) {
    const sway = (crest[i + 1] / height) * -2 * beat;
    points.push(
      new Phaser.Math.Vector2(left + crest[i] + sway, GROUND + crest[i + 1]),
    );
  }
  graphics
    .fillStyle(INK)
    .fillPoints(points, true)
    .lineStyle(4, EDGE)
    .strokePoints(points.slice(0, 7), false)
    .fillStyle(EDGE)
    .fillCircle(left + 6, GROUND - height - 4 + 3 * beat, 4)
    .fillCircle(left + 24, GROUND - height - 9 - 3 * beat, 3);
}

function drawEffect(graphics: Graphics, { kind, x, y, ms }: Effect): void {
  if (kind === 'splash') {
    // Whole while it hurts, and then it falls.
    const { activeMs, width } = SPLASH;
    const rise = Math.min(1, 0.55 + ms / 90);
    const fall = Math.max(0, (ms - activeMs) / (SPLASH_MS - activeMs));
    const height = (GROUND - SPLASH.top) * rise * (1 - fall ** 1.5);
    const heights = [0.45, 0.8, 1, 0.75, 0.5];
    const part = width / heights.length;
    for (const [colour, inset] of [
      [EDGE, 0],
      [INK, 4],
    ]) {
      graphics.fillStyle(colour);
      heights.forEach((share, i) => {
        const left = x - width / 2 + i * part;
        const lean = (i - 2) * 14;
        const top = y - height * share + inset * 2.5;
        graphics.fillTriangle(
          ...([left - 12 + inset, y] as const),
          ...([left + part + 12 - inset, y] as const),
          ...([left + part / 2 + lean, Math.min(y, top)] as const),
        );
      });
      graphics.fillEllipse(x, y, width - inset * 2, (22 - inset) * (1 - fall));
    }
    return;
  }
  const t = ms / SPARK_MS;
  const rays = kind === 'hurt' ? 7 : 5;
  for (let i = 0; i < rays; i++) {
    // The blood of the monster flies back; a rebound opens like a fan.
    const angle = Math.PI + (i / (rays - 1) - 0.5) * 2.4;
    const far = kind === 'hurt' ? 90 : 60;
    const distance = 14 + far * (1 - (1 - t) ** 2) * (i % 2 ? 0.7 : 1);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    if (kind === 'hurt') {
      const drop = [
        x + cos * distance,
        y + sin * distance + 60 * t * t,
      ] as const;
      graphics
        .fillStyle(EDGE, 1 - t)
        .fillCircle(...drop, 10 * (1 - t) + 2)
        .fillStyle(INK, 1 - t)
        .fillCircle(...drop, 8 * (1 - t) + 1);
    } else {
      const start = distance * 0.6;
      graphics
        .lineStyle(6, INK, 1 - t)
        .lineBetween(
          x + cos * start,
          y + sin * start,
          x + cos * distance,
          y + sin * distance,
        )
        .lineStyle(3, EDGE, 1 - t)
        .lineBetween(
          x + cos * start,
          y + sin * start,
          x + cos * distance,
          y + sin * distance,
        );
    }
  }
}
