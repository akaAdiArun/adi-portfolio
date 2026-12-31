import { defineConfig } from '@playwright/test'
const baseURL = `http://127.0.0.1:${process.env.PORT || 4173}/adi-portfolio/`
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 12000 },
  use: {
    baseURL,
    // Use the full browser compositor for the blended WebGL pixel checks.
    channel: process.env.CI ? 'chromium' : 'chrome',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'node scripts/serve.mjs', url: baseURL, reuseExistingServer: !process.env.CI },
})
