import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "pnpm --filter @scalengi/modeling-studio dev --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/?scenario=collaboration",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
