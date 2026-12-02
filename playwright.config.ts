import { defineConfig, devices } from '@playwright/test'

const PORT = 5191
// The mocked suite never reaches the API (page.route answers /api/*); REAL_API=1 runs point this at a live one.
const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4200'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/account/login`,
    timeout: 600_000,
    reuseExistingServer: false,
    env: { API_URL },
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
