import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const installed = '/opt/pw-browsers/chromium' // a preinstalled browser, if this machine has one

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: Number(process.env.W ?? 390), height: Number(process.env.H ?? 844) },
    permissions: ['accelerometer', 'gyroscope'],
    launchOptions: existsSync(installed) ? { executablePath: installed } : {},
    trace: 'off',
  },
  webServer: [
    { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
    { command: 'npx vite --port 4174 --strictPort', url: 'http://localhost:4174/e2e/gallery/', reuseExistingServer: false }, // scenes only
  ],
})
