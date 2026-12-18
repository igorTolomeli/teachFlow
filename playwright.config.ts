import { defineConfig, devices } from "@playwright/test";

import { assertTestDatabaseUrl, loadTestEnv } from "./tests/support/test-database";

const testEnv = loadTestEnv();
assertTestDatabaseUrl(testEnv.DATABASE_URL);

const PORT = 3201;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm exec next start --port ${PORT}`,
    url: `${baseURL}/entrar`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      ...testEnv,
      // The rate limiter is covered by integration tests; here every request shares one client.
      AUTH_RATE_LIMIT_ENABLED: "false",
      BETTER_AUTH_URL: baseURL,
      // E2E cobre o fallback determinístico; a OpenAI é testada com resposta simulada.
      OPENAI_API_KEY: "",
    },
  },
});
