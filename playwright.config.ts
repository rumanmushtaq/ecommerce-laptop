import { defineConfig, devices } from '@playwright/test'

const PORT = 5191
// Browser calls are answered by page.route in each test. Server-rendered store pages (/product/…) fetch API_URL
// directly, so the mocked suite starts e2e/mocks/store-server.ts there (shop + product fixtures). REAL_API=1 runs set API_URL to a live API.
const MOCK_STORE = !process.env.API_URL
const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4200'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // Generous: the first server render of each page is slow on a busy 8 GB machine
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    ...(MOCK_STORE
      ? [
          {
            command: 'node_modules/.bin/jiti e2e/mocks/store-server.ts',
            url: `${API_URL}/health`,
            timeout: 20_000,
            reuseExistingServer: false,
            env: { MOCK_STORE_PORT: new URL(API_URL).port },
            stdout: 'ignore' as const,
            stderr: 'pipe' as const,
          },
        ]
      : []),
    {
      command: `npm run build && npm run start -- --port ${PORT}`,
      url: `http://127.0.0.1:${PORT}/account/login`,
      timeout: 600_000,
      reuseExistingServer: false,
      env: { API_URL },
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
})
