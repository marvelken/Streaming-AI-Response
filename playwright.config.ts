import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 240_000,
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], headless: true, baseURL: 'http://localhost:4173' },
});
