// Optional Playwright E2E config — run with:
//   npx -p @playwright/test playwright test --config=frontend/playwright.config.js
export default {
  testDir: './e2e',
  timeout: 30000,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'https://foodcircle-liard.vercel.app',
    headless: true,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],
};
