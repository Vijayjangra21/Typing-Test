import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const baseURL = 'http://127.0.0.1:4173/Typing-Test/'
export default defineConfig({
  testDir: 'tests',
  outputDir: 'artifacts/test-results',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 3,
  use: {
    baseURL,
    channel: existsSync('/usr/bin/google-chrome') && !process.env.CI ? 'chrome' : undefined,
    trace: 'retain-on-failure',
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
