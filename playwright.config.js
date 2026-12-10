import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: {
    actionTimeout: 5000,
    viewport: { width: 1440, height: 1000 },
    headless: true,
  },
})
