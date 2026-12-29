import { defineConfig } from "@playwright/test";

// Set BASE_URL to test the deployed site. Otherwise this starts the local production build.
const live = process.env.BASE_URL;
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  use: { baseURL: live ?? "http://localhost:3210", channel: "chrome", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
  webServer: live ? undefined : { command: "npx next start -p 3210", url: "http://localhost:3210", reuseExistingServer: false },
});
