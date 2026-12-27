import { expect, inMenu, openGame, play, test } from './support';

// docs/propuesta.md, section 8, asked for 6 MB; the user later approved 8 MB.
const MAX_FIRST_LOAD = 8_000_000;

test('the game starts and draws the level', async ({ page }, info) => {
  const renderer = await openGame(page);
  console.log(`${info.project.name}: renderer ${renderer}`);
  await expect(page).toHaveTitle('La pluma y la tinta');
  await expect(page.locator('canvas')).toBeVisible();
  await inMenu(page, "m?.page === 'title'");
  await page.screenshot({ path: info.outputPath('title.png') });
  await play(page);

  const start = await page.evaluate(() => ({
    frame: greyLevel?.frame(),
    health: greyLevel?.level.mouse.health,
  }));
  // A missing atlas would leave a frame with another name.
  expect(start.frame).toMatch(/^quieto_\d\d$/);
  expect(start.health).toBe(4);

  // The first shelf in grey values, read in the frame in which it is drawn: its
  // edge is much lighter than its front and than the library behind.
  const greys = await page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        requestAnimationFrame(() => {
          const canvas = document.querySelector('canvas');
          if (!canvas) return done([]);
          const copy = new OffscreenCanvas(canvas.width, canvas.height);
          const context = copy.getContext('2d');
          context?.drawImage(canvas, 0, 0);
          const grey = (y: number, height: number) => {
            const area = context?.getImageData(840, y, 180, height).data ?? [];
            let sum = 0;
            for (let i = 0; i < area.length; i += 4) {
              sum += 0.3 * area[i] + 0.59 * area[i + 1] + 0.11 * area[i + 2];
            }
            return sum / (area.length / 4);
          };
          done([grey(470, 30), grey(511, 3), grey(530, 50)]);
        });
      }),
  );
  const [behind, edge, front] = greys;
  expect(edge, 'shelf not drawn').toBeGreaterThan(190);
  expect(edge - behind).toBeGreaterThan(70);
  expect(edge - front).toBeGreaterThan(120);
  await page.screenshot({ path: info.outputPath('start.png') });
});

test('the art page starts', async ({ page }, info) => {
  await openGame(page, './?ver=arte');
  await expect(page.locator('canvas')).toBeVisible();
  await page.screenshot({ path: info.outputPath('art.png') });
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('art-monster.png') });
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
