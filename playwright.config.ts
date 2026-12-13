import { defineConfig } from '@playwright/test';

const local = 'http://127.0.0.1:4173/';
const deployed = process.env.BASE_URL;

export default defineConfig({
  testDir: './tests',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: deployed || local,
    browserName: 'chromium',
    viewport: { width: 1080, height: 640 },
    actionTimeout: 25_000,
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: deployed ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: local,
  },
});
