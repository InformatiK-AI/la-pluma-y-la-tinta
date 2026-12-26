// Plays the grey room in Chrome with real keys and a simulated gamepad, and
// measures the jump and the length of each action.
// Usage: npm run build && npm run prueba:sala
//        npm run prueba:sala -- archivo/juego.html   tests the single file (file://)
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const file = process.argv[2];
const SHOTS = 'capturas';
const PORT = 4174;
// docs/contrato.md, in ms.
const LENGTHS = {
  golpe: 450,
  golpe_cargado: 700,
  absorber: 600,
  herido: 400,
  derrota: 1200,
};
const MIN_JUMP = { height: 129, distance: 200 };
const PAD = { jump: 0, absorb: 1, hit: 2, left: 14, right: 15 };

const server = file
  ? null
  : await preview({ preview: { port: PORT, host: '127.0.0.1' } });
const base = file
  ? pathToFileURL(resolve(file)).href
  : `http://127.0.0.1:${PORT}/`;
const url = `${base}?ver=sala`;
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
await mkdir(SHOTS, { recursive: true });

async function open() {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    errors.push(`Failed: ${request.url().slice(0, 120)}`),
  );
  await page.addInitScript(() => {
    globalThis.fakePad = null;
    navigator.getGamepads = () => [globalThis.fakePad];
  });
  await page.goto(url);
  await page.waitForSelector('html[data-renderer]', { timeout: 30_000 });
  await page.evaluate(() => {
    globalThis.greyRoom.trace = [];
  });
  return page;
}

const mouse = (page) => page.evaluate(() => ({ ...greyRoom.room.mouse }));
const until = (page, test, arg) =>
  page.waitForFunction(test, arg, { polling: 'raf', timeout: 15_000 });
const settled = (page) =>
  until(page, () => {
    const { action, grounded } = greyRoom.room.mouse;
    return action === null && grounded;
  });

/** Saves the canvas in the same frame in which the condition holds. */
async function shoot(page, name, condition) {
  const image = page.evaluate(
    ([source, limit]) =>
      new Promise((done, fail) => {
        const test = new Function('m', `return ${source}`);
        const from = performance.now();
        const look = () => {
          if (test(greyRoom.room.mouse)) {
            done(document.querySelector('canvas').toDataURL('image/png'));
          } else if (performance.now() - from > limit) {
            fail(new Error(`Never happened: ${source}`));
          } else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
    [condition, 10_000],
  );
  return image.then((data) =>
    writeFile(
      `${SHOTS}/${name}.png`,
      Buffer.from(data.split(',')[1], 'base64'),
    ),
  );
}

/** Colour on the screen, read in the frame in which it is drawn. */
const colourAt = (page, x, y) =>
  page.evaluate(
    ([px, py]) =>
      new Promise((done) => {
        requestAnimationFrame(() => {
          const { width, height } = document.querySelector('canvas');
          const copy = new OffscreenCanvas(width, height).getContext('2d');
          copy.drawImage(document.querySelector('canvas'), 0, 0);
          const [r, g, b] = copy.getImageData(px, py, 1, 1).data;
          done(((r << 16) | (g << 8) | b).toString(16).padStart(6, '0'));
        });
      }),
    [x, y],
  );

/** The drawn frame right after the first frame that follows the input. */
async function answerToKey(page, code, expected) {
  await page.evaluate((wanted) => {
    globalThis.answer = new Promise((done) => {
      addEventListener(
        'keydown',
        ({ code: pressed }) => {
          if (pressed !== wanted) return;
          // The game asked for this frame before, so it has already run.
          requestAnimationFrame(() => done(greyRoom.frame()));
        },
        { capture: true, once: true },
      );
    });
  }, code);
  await page.keyboard.down(code);
  const frame = await page.evaluate(() => globalThis.answer);
  assert.ok(
    frame.startsWith(`${expected}_`),
    `${code}: ${frame}, expected ${expected}`,
  );
  await page.keyboard.up(code);
}

async function answerToPad(page, change, expected) {
  await setPad(page, change);
  const frame = await page.evaluate(() => globalThis.padAnswer);
  assert.ok(
    frame.startsWith(`${expected}_`),
    `pad ${JSON.stringify(change)}: ${frame}, expected ${expected}`,
  );
}

const setPad = (page, change) =>
  page.evaluate((next) => {
    globalThis.fakePad = next && {
      id: 'Simulated',
      index: 0,
      connected: true,
      mapping: 'standard',
      timestamp: performance.now(),
      axes: [next.x ?? 0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => {
        const pressed = (next.buttons ?? []).includes(i);
        return { pressed, touched: pressed, value: pressed ? 1 : 0 };
      }),
    };
    globalThis.padAnswer = new Promise((done) => {
      requestAnimationFrame(() => done(greyRoom.frame()));
    });
  }, change);

/** Length of every complete action in the trace, in game and real time. */
function measureActions(trace) {
  const found = {};
  let start = 0;
  for (let i = 1; i < trace.length; i++) {
    if (
      trace[i].action === trace[start].action &&
      trace[i].actionMs >= trace[i - 1].actionMs
    )
      continue;
    const { action } = trace[start];
    if (action) {
      found[action] ??= [];
      found[action].push({
        game: trace[i].stepMs - trace[start].stepMs,
        real: trace[i].realMs - trace[start].realMs,
      });
    }
    start = i;
  }
  return found;
}

/** Every jump that ends at the height where it started. */
function measureJumps(trace) {
  const jumps = [];
  for (let i = 1; i < trace.length; i++) {
    if (!(trace[i - 1].grounded && trace[i].vy < -600)) continue;
    const end = trace.findIndex((line, j) => j > i && line.grounded);
    if (end < 0) break;
    const from = trace[i - 1];
    const top = Math.min(...trace.slice(i, end).map(({ y }) => y));
    jumps.push({
      height: from.y - top,
      distance: Math.abs(trace[end].x - from.x),
      airMs: trace[end].stepMs - trace[i - 1].stepMs,
      level: trace[end].y === from.y,
    });
  }
  return jumps;
}

function report(name, trace) {
  const best = measureJumps(trace)
    .filter(({ level }) => level)
    .sort((a, b) => b.distance - a.distance)[0];
  console.log(
    `${name}: jump ${best.height.toFixed(1)} px high, ${best.distance.toFixed(1)} px long, ${best.airMs.toFixed(0)} ms`,
  );
  assert.ok(best.height >= MIN_JUMP.height, 'the jump is too low');
  assert.ok(best.distance >= MIN_JUMP.distance, 'the jump is too short');

  const actions = measureActions(trace);
  for (const [action, expected] of Object.entries(LENGTHS)) {
    const [whole] = (actions[action] ?? []).sort((a, b) => b.game - a.game);
    if (!whole) continue;
    console.log(
      `${name}: ${action} ${whole.game.toFixed(0)} ms (${whole.real.toFixed(0)} real), expected ${expected}`,
    );
    assert.ok(Math.abs(whole.game - expected) < 1, `${action} length`);
  }
  return actions;
}

async function playWithKeyboard() {
  const page = await open();
  const { keyboard } = page;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/sala-quieto.png` });
  // The block must be on the screen, not only in the rules.
  assert.equal(await colourAt(page, 1136, 500), '8d8a84', 'block not drawn');

  // Every key answers in the frame of the press.
  await answerToKey(page, 'KeyA', 'correr');
  await answerToKey(page, 'ArrowRight', 'correr');
  await answerToKey(page, 'KeyJ', 'golpe');
  await settled(page);
  await answerToKey(page, 'Space', 'saltar');
  await settled(page);

  // A key held through its automatic repeats counts once.
  await keyboard.down('Space');
  await keyboard.down('Space');
  await page.waitForTimeout(1100);
  assert.equal((await mouse(page)).y, 600, 'a held key jumps again');
  await keyboard.up('Space');

  // Losing the focus releases the keys.
  await keyboard.down('KeyD');
  await until(page, () => greyRoom.room.mouse.vx > 200);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await until(page, () => greyRoom.room.mouse.vx === 0);
  await keyboard.up('KeyD');

  // Up the step, down to the puddle.
  await keyboard.down('KeyD');
  await until(page, () => greyRoom.room.mouse.x === 296);
  await keyboard.press('Space');
  await until(page, () => greyRoom.room.mouse.y === 510);
  const wading = shoot(page, 'sala-charco', 'm.grounded && m.x > 640');
  await until(page, () => greyRoom.room.mouse.x > 640);
  assert.equal((await mouse(page)).vx, 150, 'speed in the puddle');
  await wading;
  await keyboard.up('KeyD');

  const drinking = shoot(page, 'sala-absorber', 'm.actionMs > 330');
  await keyboard.press('KeyK');
  await drinking;
  await until(page, () => greyRoom.room.mouse.charged);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/sala-cargado.png` });

  // A charged swing in the air keeps the charge.
  const raising = shoot(
    page,
    'sala-golpe-cargado-brillo',
    "m.action === 'golpe_cargado' && m.actionMs > 140",
  );
  await keyboard.press('KeyJ');
  await raising;
  await settled(page);
  assert.equal((await mouse(page)).charged, true, 'a miss spends the charge');

  // The longest gap, then the block.
  await keyboard.down('ArrowRight');
  await until(page, () => greyRoom.room.mouse.x > 775);
  await keyboard.press('Space');
  await until(page, () => greyRoom.room.mouse.x === 1064);
  await keyboard.up('ArrowRight');
  await settled(page);
  const charged = shoot(
    page,
    'sala-golpe-cargado-trazo',
    "m.action === 'golpe_cargado' && m.actionMs >= 280",
  );
  await keyboard.press('KeyJ');
  await charged;
  await settled(page);
  const block = () => page.evaluate(() => greyRoom.room.block.health);
  assert.equal(await block(), 4, 'a charged hit takes 2');
  assert.equal((await mouse(page)).charged, false);
  const normal = shoot(
    page,
    'sala-golpe-trazo',
    "m.action === 'golpe' && m.actionMs >= 120",
  );
  await keyboard.press('KeyJ');
  await normal;
  await settled(page);
  assert.equal(await block(), 3, 'a hit takes 1');
  for (let i = 0; i < 3; i++) {
    await keyboard.press('KeyJ');
    await until(page, () => greyRoom.room.mouse.action === 'golpe');
    await settled(page);
  }
  assert.equal(await block(), 0, 'the block breaks');
  await page.screenshot({ path: `${SHOTS}/sala-bloque-roto.png` });
  await until(page, () => greyRoom.room.block.health === 6);

  // Five hits: hurt four times, then the defeat and the return. Looking left,
  // the damage pushes it towards the block and not into the gap.
  await keyboard.press('KeyA');
  for (let left = 4; left > 0; left--) {
    const hurt = left === 4 && shoot(page, 'sala-herido', 'm.actionMs > 130');
    await keyboard.press('KeyH');
    await until(page, (n) => greyRoom.room.mouse.health === n, left);
    await hurt;
    await until(page, () => greyRoom.room.mouse.invulnerableMs === 0);
  }
  const defeat = shoot(
    page,
    'sala-derrota',
    "m.action === 'derrota' && m.actionMs > 1000",
  );
  await keyboard.press('KeyH');
  await defeat;
  await until(page, () => greyRoom.room.mouse.health === 5);
  assert.equal((await mouse(page)).x, 160, 'it returns to the start');
  await answerToKey(page, 'KeyJ', 'golpe');

  const actions = report('keyboard', await page.evaluate(() => greyRoom.trace));
  for (const name of Object.keys(LENGTHS)) {
    assert.ok(actions[name], `${name} was not measured`);
  }

  await page.setViewportSize({ width: 1024, height: 600 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/sala-1024x600.png` });
  await page.close();
}

async function playWithPad() {
  const page = await open();
  const press = async (button) => {
    await setPad(page, { buttons: [button] });
    await page.waitForTimeout(80);
    await setPad(page, {});
  };
  await answerToPad(page, { x: 0.9 }, 'correr');
  await answerToPad(page, {}, 'quieto');
  await answerToPad(page, { buttons: [PAD.left] }, 'correr');
  await answerToPad(page, { buttons: [PAD.hit] }, 'golpe');
  await setPad(page, {});
  await settled(page);
  await answerToPad(page, { buttons: [PAD.jump] }, 'saltar');
  await setPad(page, {});
  await settled(page);

  await setPad(page, { x: 1 });
  await until(page, () => greyRoom.room.mouse.x === 296);
  await setPad(page, { x: 1, buttons: [PAD.jump] });
  await until(page, () => greyRoom.room.mouse.x > 600);
  await setPad(page, {});
  await press(PAD.absorb);
  await until(page, () => greyRoom.room.mouse.charged);
  await setPad(page, { buttons: [PAD.right] });
  await until(page, () => greyRoom.room.mouse.x > 775);
  await setPad(page, { buttons: [PAD.right, PAD.jump] });
  await until(page, () => greyRoom.room.mouse.x === 1064);
  await setPad(page, {});
  await settled(page);
  await press(PAD.hit);
  await settled(page);
  assert.equal(
    await page.evaluate(() => greyRoom.room.block.health),
    4,
    'a charged hit with the gamepad',
  );

  // Unplugged while running: it must stop.
  await setPad(page, { x: -1 });
  await until(page, () => greyRoom.room.mouse.vx < -200);
  await setPad(page, null);
  await until(page, () => greyRoom.room.mouse.vx === 0);
  report('gamepad', await page.evaluate(() => greyRoom.trace));
  await page.close();
}

try {
  await playWithKeyboard();
  await playWithPad();
  assert.deepEqual(errors, [], 'browser errors');
  console.log(`Grey room: passed (${file ? 'file://' : 'http'})`);
} finally {
  await browser.close();
  await server?.close();
}
