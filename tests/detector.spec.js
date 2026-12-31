const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE = pathToFileURL(path.join(__dirname, 'fixtures/feed.html')).href;
const DETECTOR = path.join(ROOT, 'src/detector.js');
const CSS = path.join(ROOT, 'src/block.css');

const HIDDEN_CASES = [
  ['new-promoted', 'label'],
  ['new-promoted-late-header', 'label'],
  ['new-sponsored', 'label'],
  ['marker-other-language', 'marker'],
  ['split-label', 'label'],
  ['old-promoted', 'label'],
  ['marker-only', 'marker'],
  ['nested-promoted', 'label'],
  ['nested-body-first-promoted', 'label'],
];

const KEEP_CASES = [
  'organic-body',
  'organic-body-exact',
  'hidden-label',
  'organic-comment',
  'organic-company-name',
  'suggested',
  'nested-organic',
  'nested-body-first-inner-organic',
  'outside-feed',
];

async function loadFixture(page) {
  await page.goto(FIXTURE);
  await page.addScriptTag({ path: DETECTOR });
  await page.addStyleTag({ path: CSS });
}

async function scanFeed(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="mainFeed"]');
    return window.CalmFeedDetector.scan(root)
      .map((el) => ({ case: el.dataset.case, rule: el.getAttribute('data-liad-rule') }));
  });
}

test('hides promoted cards and leaves organic cards alone', async ({ page }) => {
  await loadFixture(page);
  const marked = await scanFeed(page);

  for (const [name, rule] of HIDDEN_CASES) {
    const card = page.locator(`[data-case="${name}"]`);
    await expect(card).toHaveAttribute('data-liad-hidden', 'true');
    await expect(card).toHaveAttribute('data-liad-rule', rule);
    await expect(card).toHaveCSS('display', 'none');
  }

  for (const name of KEEP_CASES) {
    const card = page.locator(`[data-case="${name}"]`);
    await expect(card).not.toHaveAttribute('data-liad-hidden', /.*/);
    await expect(card).not.toHaveCSS('display', 'none');
  }

  const outside = page.locator('[data-case="outside-feed"]');
  expect(await outside.getAttribute('data-liad-hidden')).toBeNull();
  expect(await outside.getAttribute('data-liad-rule')).toBeNull();
  expect(await outside.evaluate((el) => getComputedStyle(el).display)).not.toBe('none');

  expect(new Set(marked.map((item) => item.case))).toEqual(new Set(HIDDEN_CASES.map(([name]) => name)));
});

test('a second scan keeps marked cards marked', async ({ page }) => {
  await loadFixture(page);
  await scanFeed(page);
  await scanFeed(page);

  for (const [name] of HIDDEN_CASES) {
    await expect(page.locator(`[data-case="${name}"]`)).toHaveAttribute('data-liad-hidden', 'true');
  }
});

test('revalidation unmarks a card when React-style reuse replaces the ad with organic content', async ({ page }) => {
  await loadFixture(page);
  await scanFeed(page);

  const promoted = page.locator('[data-case="new-promoted"]');
  await expect(promoted).toHaveAttribute('data-liad-hidden', 'true');

  await page.evaluate(() => {
    const card = document.querySelector('[data-case="new-promoted"]');
    card.querySelector('p[componentkey="h-a3"] > span').textContent = 'Organic update';
  });
  await scanFeed(page);

  await expect(promoted).not.toHaveAttribute('data-liad-hidden', /.*/);
  await expect(promoted).not.toHaveCSS('display', 'none');
});
