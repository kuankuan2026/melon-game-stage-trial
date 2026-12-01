const { defineConfig } = require('@playwright/test');

const baseURL = 'http://127.0.0.1:8765';

module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.js',
  outputDir: './tests/e2e/artifacts',
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'python3 -m http.server 8765 --bind 127.0.0.1',
    url: baseURL + '/index.html',
    reuseExistingServer: false,
  },
});
