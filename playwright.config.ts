import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'https://roboht.github.io/egoverse-task-registry/',
    // The installed Chrome, so no browser download is needed.
    channel: 'chrome',
    headless: true,
    acceptDownloads: true,
  },
});
