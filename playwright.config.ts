import { defineConfig, devices } from "@playwright/test";
import { consentCookie } from "./e2e/fixtures/consent";

const PORT = Number(process.env.E2E_PORT ?? 3000);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const isCI = Boolean(process.env.CI);

const FAKE_CAMERA = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  workers: isCI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: isCI
    ? [["github"], ["html", { open: "never" }], ["blob"]]
    : [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL,
    extraHTTPHeaders: process.env.E2E_EXTRA_HEADERS
      ? (JSON.parse(process.env.E2E_EXTRA_HEADERS) as Record<string, string>)
      : undefined,
    storageState: { cookies: [consentCookie(baseURL)], origins: [] },
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { args: FAKE_CAMERA } },
    },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"], launchOptions: { args: FAKE_CAMERA } } },
    { name: "mobile-safari", use: { ...devices["iPhone 15"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm start --hostname 127.0.0.1 --port ${PORT}`,
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 120_000,
        env: { ENABLE_DEV_UI: "1" },
      },
});
