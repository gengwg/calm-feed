// Retakes the README pictures: node docs/screenshots.js
// Uses the invented page in demo.html, never the real site.
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DEMO = path.join(__dirname, 'demo.html');

async function shoot({ name, width, extension, open }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calm-feed-shot-'));
  const context = await chromium.launchPersistentContext(dir, {
    headless: true,
    channel: 'chromium',
    viewport: null,
    args: extension ? [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`] : [],
  });
  await context.route('**/*', (route) => (route.request().url() === 'https://www.linkedin.com/feed/'
    ? route.fulfill({ contentType: 'text/html', path: DEMO })
    : route.abort()));
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: 1600, screenHeight: 900,
  });
  await page.goto('https://www.linkedin.com/feed/');
  if (extension) await page.locator('#liad-ui').waitFor({ state: 'attached' });
  if (open) await page.getByRole('button', { name: 'Feed settings' }).click();
  await page.waitForTimeout(400);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(__dirname, `${name}.png`), Buffer.from(data, 'base64'));
  await context.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

Promise.all([
  shoot({ name: 'full-before', width: 1600 }),
  shoot({ name: 'full-after', width: 1600, extension: true, open: true }),
  shoot({ name: 'half-before', width: 800 }),
  shoot({ name: 'half-after', width: 800, extension: true }),
]);
