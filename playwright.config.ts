import { defineConfig, devices } from "@playwright/test"

const live = process.env.BASE_URL
const baseURL = live ?? "http://127.0.0.1:3997"

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  workers: live ? 4 : undefined,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: live ? undefined : { command: "pnpm exec next start -p 3997 -H 127.0.0.1", url: baseURL, reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    // Pixel 7 emulation (touch, mobile UA) at the 360px width the brief asks for.
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } } },
  ],
})
