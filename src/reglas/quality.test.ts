import { describe, expect, it } from 'vitest';
import { LOWEST_QUALITY, Quality } from './quality';

function run(quality: Quality, seconds: number, fps: number): void {
  for (let i = 0; i < seconds * fps; i++) quality.frame(1000 / fps);
}

describe('automatic quality', () => {
  it('keeps everything while the game is smooth', () => {
    const quality = new Quality();
    run(quality, 60, 60);
    expect(quality.level).toBe(0);
  });

  it('takes the goal of 95 % in 20 ms, not the mean', () => {
    // 52 frames a second in the mean, but one of each five is late.
    const quality = new Quality();
    for (let i = 0; i < 600; i++) quality.frame(i % 5 === 0 ? 33.3 : 16.7);
    expect(quality.level).toBeGreaterThan(0);
  });

  it('does not mind a screen of 50 or 144 times a second', () => {
    for (const fps of [50, 144]) {
      const quality = new Quality();
      run(quality, 30, fps);
      expect(quality.level).toBe(0);
    }
  });

  it('does not mind a late frame now and then', () => {
    const quality = new Quality();
    for (let i = 0; i < 3000; i++) quality.frame(i % 20 === 0 ? 33.3 : 16.7);
    expect(quality.level).toBe(0);
  });

  it('keeps everything in a screen that only draws 30 times a second', () => {
    const quality = new Quality();
    run(quality, 60, 30);
    expect(quality.level).toBe(0);
    run(quality, 6, 15);
    expect(quality.level).toBeGreaterThan(0);
  });

  it('knows a slow game in a fast screen, though its pace is even', () => {
    const quality = new Quality();
    run(quality, 0.5, 60);
    run(quality, 6, 30);
    expect(quality.level).toBeGreaterThan(0);
  });

  it('goes down one level at a time while it is slow', () => {
    const quality = new Quality();
    run(quality, 5, 24);
    expect(quality.level).toBe(1);
    run(quality, 10, 24);
    expect(quality.level).toBe(LOWEST_QUALITY);
  });

  it('soon reaches the lowest level without a graphics card', () => {
    const quality = new Quality();
    run(quality, 11, 8);
    expect(quality.level).toBe(LOWEST_QUALITY);
  });

  it('does not mind a short stop nor a hidden tab', () => {
    const quality = new Quality();
    run(quality, 5, 60);
    run(quality, 1, 20);
    run(quality, 5, 60);
    quality.frame(9000);
    run(quality, 5, 60);
    expect(quality.level).toBe(0);
  });

  it('never goes up again, so that the picture does not jump', () => {
    const quality = new Quality();
    run(quality, 5, 24);
    run(quality, 60, 60);
    expect(quality.level).toBe(1);
  });
});
