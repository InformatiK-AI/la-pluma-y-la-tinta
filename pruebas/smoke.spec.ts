import { expect, openGame, test } from './support';

// docs/propuesta.md, section 8: the first load weighs 6 MB or less.
const MAX_FIRST_LOAD = 6_000_000;

test('the game starts and draws the room', async ({ page }, info) => {
  const renderer = await openGame(page);
  console.log(`${info.project.name}: renderer ${renderer}`);
  await expect(page).toHaveTitle('La pluma y la tinta');
  await expect(page.locator('canvas')).toBeVisible();

  const start = await page.evaluate(() => ({
    frame: greyRoom?.frame(),
    health: greyRoom?.room.mouse.health,
  }));
  // A missing atlas would leave a frame with another name.
  expect(start.frame).toMatch(/^quieto_\d\d$/);
  expect(start.health).toBe(5);

  // The colour of the block, read in the frame in which it is drawn.
  const block = await page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        requestAnimationFrame(() => {
          const canvas = document.querySelector('canvas');
          if (!canvas) return done([]);
          const copy = new OffscreenCanvas(canvas.width, canvas.height);
          const context = copy.getContext('2d');
          context?.drawImage(canvas, 0, 0);
          done([...(context?.getImageData(1136, 500, 1, 1).data ?? [])]);
        });
      }),
  );
  expect(block, 'block not drawn').toEqual([0x8d, 0x8a, 0x84, 255]);
  await page.screenshot({ path: info.outputPath('start.png') });
});

test('the art page starts', async ({ page }, info) => {
  await openGame(page, './?ver=arte');
  await expect(page.locator('canvas')).toBeVisible();
  await page.screenshot({ path: info.outputPath('art.png') });
});

test('the first load is light enough', async ({ page }) => {
  const bodies: Promise<number>[] = [];
  page.on('response', (response) => {
    if (!response.url().startsWith('http') || !response.ok()) return;
    bodies.push(response.body().then((body) => body.length));
  });
  await openGame(page);
  await page.waitForLoadState('networkidle');
  // Sizes without compression, so the real download is never larger.
  const total = (await Promise.all(bodies)).reduce(
    (sum, size) => sum + size,
    0,
  );
  console.log(`First load: ${(total / 1_000_000).toFixed(2)} MB`);
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThanOrEqual(MAX_FIRST_LOAD);
});
