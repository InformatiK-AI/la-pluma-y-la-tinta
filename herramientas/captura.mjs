// Opens the built game in Chrome, saves a screenshot and reports the renderer.
// Usage: npm run build && npm run captura
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4173, host: '127.0.0.1' } });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('http://127.0.0.1:4173/');
  await page.waitForSelector('html[data-renderer]', { timeout: 30_000 });
  const renderer = await page.locator('html').getAttribute('data-renderer');

  await mkdir('capturas', { recursive: true });
  await page.screenshot({ path: 'capturas/inicio.png' });

  console.log(`Renderer: ${renderer}. Screenshot: capturas/inicio.png`);
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  await server.close();
}
