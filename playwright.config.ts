// Browser tests on the built game: npm run build && npm run prueba:navegador
// GAME_URL points them at a published copy instead. CHROME_PATH sets the Chrome.
import { defineConfig } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

const { CHROME_PATH, CI, GAME_URL } = process.env;
const PORT = 4175;
// Without the final slash the relative paths of the tests would drop the folder.
const baseURL = GAME_URL
  ? GAME_URL.replace(/\/?$/, '/')
  : `http://127.0.0.1:${PORT}/`;

export default defineConfig({
  testDir: 'pruebas',
  outputDir: 'capturas/navegador',
  timeout: 90_000,
  workers: 1,
  forbidOnly: Boolean(CI),
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: {
        browserName: 'chromium',
        channel: CHROME_PATH ? undefined : 'chrome',
        // The runners have no graphics card. With a screen, Chrome draws there
        // through Mesa, more than twice as fast as with SwiftShader, which
        // is too slow for the lit library.
        headless: !CI,
        launchOptions: {
          executablePath: CHROME_PATH,
          args: [
            '--enable-unsafe-swiftshader',
            ...(CI ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : []),
          ],
        },
      },
    },
    {
      name: 'firefox',
      use: {
        browserName: 'firefox',
        // Headless Firefox has no WebGL on the runners; CI gives it a screen.
        headless: !CI,
        launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
      },
    },
  ],
  webServer: GAME_URL
    ? undefined
    : {
        command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: baseURL,
        reuseExistingServer: false,
        // Lets Vite remove its lock; a killed server blocks the next run.
        gracefulShutdown: { signal: 'SIGINT', timeout: 3000 },
      },
});
