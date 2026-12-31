import { defineConfig, devices } from '@playwright/test';

/** Porta própria: não briga com um GameFamily aberto na 3000. */
export const PORT = 3199;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Cada teste abre de 2 a 4 celulares; mais que isto em paralelo sufoca um notebook comum.
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    trace: 'off',
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: 'npm run build && npm start',
    // Sem banco: partidas de teste não entram no histórico da família.
    env: { PORT: String(PORT), DATABASE_URL: '' },
    url: `http://localhost:${PORT}/api/info`,
    timeout: 120_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
