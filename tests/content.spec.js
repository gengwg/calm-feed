const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE = pathToFileURL(path.join(__dirname, 'fixtures/feed.html')).href;
const [SCRIPTS] = require('../manifest.json').content_scripts;
const POPUP = pathToFileURL(path.join(ROOT, 'popup.html')).href;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function installStorageStub(page, { enabled = true, delay = 0 } = {}) {
  await page.addInitScript(({ initialEnabled, initialDelay }) => {
    window.__liad = {
      enabled: initialEnabled,
      delay: initialDelay,
      listeners: [],
    };
    window.chrome = {
      storage: {
        local: {
          get(defaults, callback) {
            const value = { ...defaults, enabled: window.__liad.enabled };
            setTimeout(() => callback(value), window.__liad.delay);
          },
          set(values, callback) {
            window.__liad.enabled = values.enabled;
            if (callback) callback();
          },
        },
        onChanged: {
          addListener(fn) {
            window.__liad.listeners.push(fn);
          },
        },
      },
    };
  }, { initialEnabled: enabled, initialDelay: delay });
}

async function loadContent(page) {
  for (const file of SCRIPTS.css) await page.addStyleTag({ path: path.join(ROOT, file) });
  for (const file of SCRIPTS.js) await page.addScriptTag({ path: path.join(ROOT, file) });
}

async function openFeed(page, options) {
  await installStorageStub(page, options);
  await page.goto(FIXTURE);
}

async function emitEnabled(page, value) {
  await page.evaluate((newValue) => {
    window.__liad.listeners.forEach((fn) => {
      fn({ enabled: { oldValue: !newValue, newValue } }, 'local');
    });
  }, value);
}

test('enabled by default: hides promoted cards and keeps organic cards', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);

  await expect(page.locator('[data-case="new-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
  await expect(page.locator('[data-case="nested-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
  await expect(page.locator('[data-case="organic-body"]')).not.toHaveAttribute('data-liad-hidden', /.*/);
  await expect(page.locator('[data-case="outside-feed"]')).not.toHaveAttribute('data-liad-hidden', /.*/);
});

test('disabled at startup: no cards are marked, even after DOM mutations', async ({ page }) => {
  await openFeed(page, { enabled: false });
  await loadContent(page);
  await wait(150);
  await page.evaluate(() => {
    const clone = document.querySelector('[data-case="new-promoted"]').cloneNode(true);
    clone.dataset.case = 'late-promoted';
    document.querySelector('[data-testid="mainFeed"]').appendChild(clone);
  });
  await wait(250);

  await expect(page.locator('[data-liad-hidden]')).toHaveCount(0);
});

test('a stale initial read does not override a disable event', async ({ page }) => {
  await openFeed(page, { enabled: true, delay: 150 });
  await loadContent(page);
  await page.waitForFunction(() => window.__liad.listeners.length === 1);
  await emitEnabled(page, false);
  await wait(300);

  await expect(page.locator('[data-liad-hidden]')).toHaveCount(0);
  await expect(page.locator('[data-case="new-promoted"]')).not.toHaveCSS('display', 'none');
});

test('a late insert is hidden after the debounce', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);
  await page.evaluate(() => {
    const clone = document.querySelector('[data-case="new-promoted"]').cloneNode(true);
    clone.dataset.case = 'late-promoted';
    document.querySelector('[data-testid="mainFeed"]').appendChild(clone);
  });

  await expect(page.locator('[data-case="late-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
});

test('a characterData label edit is noticed', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);

  await page.evaluate(() => {
    const span = document.querySelector('[data-case="organic-company-name"] p[componentkey="h-k1"] > span');
    span.firstChild.nodeValue = 'Promoted';
  });

  await expect(page.locator('[data-case="organic-company-name"]')).toHaveAttribute('data-liad-hidden', 'true');
});

test('node reuse for organic content removes the mark', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);
  const promoted = page.locator('[data-case="new-promoted"]');
  await expect(promoted).toHaveAttribute('data-liad-hidden', 'true');

  await page.evaluate(() => {
    const span = document.querySelector('[data-case="new-promoted"] p[componentkey="h-a3"] > span');
    span.textContent = 'Organic update';
  });

  await expect(promoted).not.toHaveAttribute('data-liad-hidden', /.*/);
  await expect(promoted).not.toHaveCSS('display', 'none');
});

test('toggling off removes marks and toggling on reapplies them', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);
  await expect(page.locator('[data-case="new-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');

  await emitEnabled(page, false);
  await expect(page.locator('[data-liad-hidden]')).toHaveCount(0);
  await expect(page.locator('[data-case="new-promoted"]')).not.toHaveCSS('display', 'none');

  await emitEnabled(page, true);
  await expect(page.locator('[data-case="new-promoted"]')).toHaveAttribute('data-liad-hidden', 'true');
});

test('disable during the debounce prevents a pending mark', async ({ page }) => {
  await openFeed(page, { enabled: true });
  await loadContent(page);
  await page.evaluate(() => {
    const clone = document.querySelector('[data-case="new-promoted"]').cloneNode(true);
    clone.dataset.case = 'late-promoted';
    document.querySelector('[data-testid="mainFeed"]').appendChild(clone);
    window.__liad.listeners.forEach((fn) => {
      fn({ enabled: { oldValue: true, newValue: false } }, 'local');
    });
  });
  await wait(250);

  await expect(page.locator('[data-liad-hidden]')).toHaveCount(0);
  await expect(page.locator('[data-case="late-promoted"]')).not.toHaveCSS('display', 'none');
});

test('a page with no feed root causes no errors and no marks', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openFeed(page, { enabled: true });
  await page.evaluate(() => {
    document.querySelector('[data-testid="mainFeed"]').remove();
  });
  await loadContent(page);
  await wait(200);

  expect(errors).toEqual([]);
  await expect(page.locator('[data-liad-hidden]')).toHaveCount(0);
});

test('popup reflects and updates the stored toggle across reopening', async ({ page }) => {
  await page.addInitScript(() => {
    let stored = false;
    try {
      stored = window.name ? JSON.parse(window.name).enabled === true : false;
    } catch (_) {
      stored = false;
    }
    window.__liad = { enabled: stored };
    window.chrome = {
      storage: {
        local: {
          get(defaults, callback) {
            setTimeout(() => callback({ ...defaults, enabled: window.__liad.enabled }), 0);
          },
          set(values, callback) {
            window.__liad.enabled = values.enabled;
            window.name = JSON.stringify({ enabled: values.enabled });
            if (callback) callback();
          },
        },
        onChanged: { addListener() {} },
      },
    };
  });
  await page.goto(POPUP);

  const checkbox = page.locator('[data-liad-setting="enabled"]');
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  expect(await page.evaluate(() => window.__liad.enabled)).toBe(true);

  await page.reload();
  await expect(page.locator('[data-liad-setting="enabled"]')).toBeChecked();
});

test('popup offers every promotion switch and saves only the one that changed', async ({ page }) => {
  await installStorageStub(page, { enabled: true });
  await page.goto(POPUP);
  await expect(page.locator('[data-liad-setting="hideUpsells"]')).toBeChecked();
  await expect(page.locator('[data-liad-setting="hideSideAds"]')).toBeChecked();
  await expect(page.locator('[data-liad-setting="hideSuggested"]')).not.toBeChecked();
  await page.evaluate(() => {
    window.chrome.storage.local.set = (values) => { window.__saved = values; };
  });
  await page.locator('[data-liad-setting="hideSuggested"]').check();
  expect(await page.evaluate(() => window.__saved)).toEqual({ hideSuggested: true });
});

test('an idle feed page is not rescanned', async ({ page }) => {
  await installStorageStub(page, { enabled: true });
  await page.route('https://www.linkedin.com/feed/', (route) => route.fulfill({ contentType: 'text/html', path: path.join(__dirname, 'fixtures/home.html') }));
  await page.goto('https://www.linkedin.com/feed/');
  await loadContent(page);
  await expect(page.locator('#liad-ui')).toHaveCount(1);
  await wait(500);
  await page.evaluate(() => {
    const { scan } = window.LiadPromos;
    window.__scans = 0;
    window.LiadPromos.scan = (kinds) => { window.__scans += 1; scan(kinds); };
  });
  await wait(1500);
  expect(await page.evaluate(() => window.__scans)).toBe(0);
});
