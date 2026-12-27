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

  it('keeps everything a little over the limit', () => {
    const quality = new Quality();
    run(quality, 60, 48);
    expect(quality.level).toBe(0);
  });

  it('goes down one level at a time while it is slow', () => {
    const quality = new Quality();
    run(quality, 4, 30);
    expect(quality.level).toBe(1);
    run(quality, 10, 30);
    expect(quality.level).toBe(LOWEST_QUALITY);
  });

  it('soon reaches the lowest level without a graphics card', () => {
    const quality = new Quality();
    run(quality, 9, 8);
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
    run(quality, 4, 30);
    run(quality, 60, 60);
    expect(quality.level).toBe(1);
  });
});
