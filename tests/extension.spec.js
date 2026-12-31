const { test, expect, chromium } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const EXTENSION = ROOT;
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/feed.html'), 'utf8');
const POPUP_URL = pathToFileURL(path.join(ROOT, 'popup.html')).href;

test('loads as an unpacked extension, hides fixture ads, and survives a feed-root remount', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'liad-profile-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
    ],
  });

  try {
    await context.route('https://www.linkedin.com/feed/', async (route) => {
      await route.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE });
    });

    const page = await context.newPage();
    const requests = [];
    page.on('request', (request) => requests.push(request.url()));
    await page.goto('https://www.linkedin.com/feed/');

    await expect(page.locator('[data-case="new-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
    await expect(page.locator('[data-case="new-promoted"]')).toHaveCSS('display', 'none');
    await expect(page.locator('[data-case="marker-only"]')).toHaveAttribute('data-liad-rule', 'marker');
    await expect(page.locator('[data-case="organic-body"]')).not.toHaveAttribute('data-liad-hidden', /.*/);
    await expect(page.locator('[data-case="suggested"]')).not.toHaveAttribute('data-liad-hidden', /.*/);
    await expect(page.locator('[data-case="outside-feed"]')).not.toHaveAttribute('data-liad-hidden', /.*/);

    await page.evaluate(() => {
      document.querySelector('[data-testid="mainFeed"]').remove();
      const fresh = document.createElement('main');
      fresh.dataset.testid = 'mainFeed';
      fresh.innerHTML = `
        <div role="listitem" componentkey="update-card-focus-Z" data-case="spa-promoted">
          <p componentkey="z1"><span>Promoted</span></p>
          <div data-testid="expandable-text-box"><p>Body</p></div>
        </div>
        <div role="listitem" componentkey="update-card-focus-Y" data-case="spa-organic">
          <p componentkey="y1"><span>Organic update</span></p>
          <div data-testid="expandable-text-box"><p>Body</p></div>
        </div>`;
      document.body.appendChild(fresh);
    });

    await expect(page.locator('[data-case="spa-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
    await expect(page.locator('[data-case="spa-organic"]')).not.toHaveAttribute('data-liad-hidden', /.*/);

    const externalRequests = requests.filter((url) => !url.startsWith('https://www.linkedin.com/'));
    expect(externalRequests).toEqual([]);
  } finally {
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('popup makes no network requests', async ({ page }) => {
  await page.addInitScript(() => {
    window.chrome = {
      storage: {
        local: {
          get(defaults, callback) {
            callback({ ...defaults, enabled: true });
          },
          set(values, callback) {
            if (callback) callback();
          },
        },
        onChanged: { addListener() {} },
      },
    };
  });
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(POPUP_URL);
  await expect(page.locator('[data-liad-setting="enabled"]')).toBeChecked();

  const network = requests.filter((url) => /^https?:/i.test(url));
  expect(network).toEqual([]);
});
