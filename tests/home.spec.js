// Runs the real unpacked extension against a synthetic LinkedIn home page.
const { test: base, expect, chromium } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const HOME = fs.readFileSync(path.join(__dirname, 'fixtures/home.html'), 'utf8');
const PROFILE = path.join(__dirname, 'fixtures/profile.html');
const NETWORK = path.join(__dirname, 'fixtures/network.html');
const MESSAGING = path.join(__dirname, 'fixtures/messaging.html');
const SCREEN = 3240;
const FULL = 3240;
const HALF = 1620;

const test = base.extend({
  context: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'liad-home-'));
    const context = await chromium.launchPersistentContext(dir, {
      headless: true,
      channel: 'chromium',
      viewport: null,
      args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
    });
    await context.route('https://www.linkedin.com/**', (route) => route.fulfill({ contentType: 'text/html', body: HOME }));
    await use(context);
    await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  },
});

async function resize(page, width, height = 1000) {
  page.cdp ??= await page.context().newCDPSession(page);
  await page.cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false, screenWidth: SCREEN, screenHeight: 2025,
  });
}

async function open(context, width, url = 'https://www.linkedin.com/feed/') {
  const page = await context.newPage();
  await resize(page, width);
  await page.goto(url);
  return page;
}

const el = (page, name) => page.locator(`[data-case="${name}"]`);
const left = (page) => page.locator('aside[aria-label="Sidebar"]');
const right = (page) => page.locator('aside[aria-label="Aside"]');
const center = (page) => page.locator('section[aria-label="Primary content"]');
const widthOf = async (locator) => Math.round((await locator.boundingBox()).width);
const setting = (page, name) => page.locator(`#liad-ui [data-liad-setting="${name}"]`);

async function openSettings(page) {
  await page.getByRole('button', { name: 'Feed settings' }).click();
}

async function drag(page, handle, dx) {
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, 500);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, 500, { steps: 5 });
  await page.mouse.move(x + dx, 500, { steps: 5 });
  await page.mouse.up();
  return x + dx;
}

test.describe('layout', () => {
  test('full width: the feed grows well past LinkedIn\'s 555px with both panels beside it', async ({ context }) => {
    const page = await open(context, FULL);
    await expect.poll(() => widthOf(center(page))).toBeGreaterThan(1200);
    await expect(left(page)).toBeVisible();
    await expect(right(page)).toBeVisible();
    const [l, c, r] = await Promise.all([left(page), center(page), right(page)].map((x) => x.boundingBox()));
    expect(l.x + l.width).toBeLessThanOrEqual(c.x);
    expect(c.x + c.width).toBeLessThanOrEqual(r.x);
    expect(Math.abs(l.y - c.y)).toBeLessThan(2);
  });

  test('half width: both panels are hidden and the feed uses the window', async ({ context }) => {
    const page = await open(context, HALF);
    await expect(left(page)).toBeHidden();
    await expect(right(page)).toBeHidden();
    expect(await widthOf(center(page))).toBeGreaterThan(1300);
  });

  test('dragging a panel edge resizes it, follows the pointer and survives a reload', async ({ context }) => {
    const page = await open(context, FULL);
    const before = await widthOf(left(page));
    const target = await drag(page, page.locator('.liad-handle[data-side="left"]'), 90);
    const box = await left(page).boundingBox();
    expect(Math.round(box.width)).toBeGreaterThan(before + 60);
    const handle = await page.locator('.liad-handle[data-side="left"]').boundingBox();
    expect(Math.abs(handle.x + handle.width / 2 - target)).toBeLessThan(6);

    const saved = Math.round(box.width);
    await page.reload();
    await expect.poll(() => widthOf(left(page))).toBe(saved);
  });

  test('dragging the right edge outward widens the right panel', async ({ context }) => {
    const page = await open(context, FULL);
    const before = await widthOf(right(page));
    await drag(page, page.locator('.liad-handle[data-side="right"]'), -90);
    expect(await widthOf(right(page))).toBeGreaterThan(before + 60);
  });

  test('shortcuts hide and show each panel', async ({ context }) => {
    const page = await open(context, FULL);
    await expect(page.locator('.liad-handle[data-side="left"]')).toBeVisible();
    await page.keyboard.press('Alt+BracketLeft');
    await expect(left(page)).toBeHidden();
    await expect(right(page)).toBeVisible();
    await page.keyboard.press('Alt+BracketRight');
    await expect(right(page)).toBeHidden();
    await page.keyboard.press('Alt+BracketLeft');
    await expect(left(page)).toBeVisible();
  });

  test('shortcuts do nothing while typing', async ({ context }) => {
    const page = await open(context, FULL);
    await expect(page.locator('.liad-handle[data-side="left"]')).toBeVisible();
    await page.getByLabel('search').focus();
    await page.keyboard.press('Alt+BracketLeft');
    await page.waitForTimeout(200);
    await expect(left(page)).toBeVisible();
  });

  test('double-clicking an edge hides the panel and its tab brings it back', async ({ context }) => {
    const page = await open(context, FULL);
    await page.locator('.liad-handle[data-side="left"]').dblclick();
    await expect(left(page)).toBeHidden();
    await page.getByRole('button', { name: 'Show left panel' }).click();
    await expect(left(page)).toBeVisible();
  });

  test('full and half width windows remember separate settings, and resizing switches', async ({ context }) => {
    const page = await open(context, HALF);
    await page.getByRole('button', { name: 'Show right panel' }).click();
    await expect(right(page)).toBeVisible();
    await expect(left(page)).toBeHidden();
    await resize(page, FULL);
    await expect(left(page)).toBeVisible();
    await page.keyboard.press('Alt+BracketRight');
    await expect(right(page)).toBeHidden();
    await resize(page, HALF);
    await expect(right(page)).toBeVisible();
    await expect(left(page)).toBeHidden();
  });

  test('the settings slider limits the feed width', async ({ context }) => {
    const page = await open(context, FULL);
    await openSettings(page);
    await setting(page, 'feedMax').fill('800');
    await expect.poll(() => widthOf(center(page))).toBe(800);
  });

  test('turning layout off restores LinkedIn\'s own layout', async ({ context }) => {
    const page = await open(context, HALF);
    await expect(left(page)).toBeHidden();
    await openSettings(page);
    await setting(page, 'layoutEnabled').uncheck();
    await expect(left(page)).toBeVisible();
    expect(await widthOf(left(page))).toBe(225);
    expect(await widthOf(center(page))).toBe(555);
  });

  test('if the columns cannot be found, the page keeps LinkedIn\'s own layout', async ({ context }) => {
    await context.unroute('https://www.linkedin.com/**');
    const changed = HOME.replaceAll('<aside aria-label="Sidebar">', '<div class="changed">').replaceAll('<aside aria-label="Aside">', '<div class="changed">').replaceAll('</aside>', '</div>');
    await context.route('https://www.linkedin.com/**', (route) => route.fulfill({ contentType: 'text/html', body: changed }));
    const page = await open(context, HALF);
    await expect(el(page, 'promoted-by')).toBeHidden();
    expect(await widthOf(center(page))).toBe(555);
    await expect(page.locator('.changed').first()).toBeVisible();
    await expect(page.locator('.liad-handle')).toHaveCount(0);
  });

  test('columns replaced by the page are laid out again', async ({ context }) => {
    const page = await open(context, HALF);
    await expect(left(page)).toBeHidden();
    await page.evaluate(() => {
      const row = document.querySelector('[data-case="row"]');
      const fresh = document.createElement('div');
      fresh.className = 'x2';
      fresh.innerHTML = row.innerHTML.replaceAll(/ data-liad-[a-z-]+="[^"]*"/g, '');
      row.replaceWith(fresh);
    });
    await expect(left(page)).toBeHidden();
    expect(await widthOf(center(page))).toBeGreaterThan(1300);
  });

  for (const tab of ['foryou', 'following']) {
    test(`the feed's /feed/${tab}/ address gets the layout`, async ({ context }) => {
      const page = await open(context, HALF, `https://www.linkedin.com/feed/${tab}/`);
      await expect(left(page)).toBeHidden();
      expect(await widthOf(center(page))).toBeGreaterThan(1300);
    });
  }

  for (const other of ['company/example/', 'feed/update/urn:li:activity:1/', 'mynetwork/', 'in/example/details/skills/']) test(`other pages are left alone: ${other}`, async ({ context }) => {
    const page = await open(context, HALF, `https://www.linkedin.com/${other}`);
    await page.waitForTimeout(400);
    await expect(left(page)).toBeVisible();
    expect(await widthOf(center(page))).toBe(555);
    await expect(page.locator('#liad-ui')).toHaveCount(0);
  });

  test('leaving and returning to the feed without a reload removes and restores the layout', async ({ context }) => {
    const page = await open(context, HALF);
    await expect(left(page)).toBeHidden();
    const go = (url) => page.evaluate((next) => {
      history.pushState({}, '', next);
      document.body.append(document.createElement('i'));
    }, url);
    await go('/jobs/');
    await expect(left(page)).toBeVisible();
    await go('/feed/');
    await expect(left(page)).toBeHidden();
  });
});

test.describe('promotions', () => {
  test('defaults hide paid posts, upsells and side ads, and nothing else', async ({ context }) => {
    const page = await open(context, FULL);
    for (const name of ['promoted-by', 'promoted-with', 'house-ad', 'nav-upsell', 'left-upsell', 'button-upsell', 'campaign-upsell', 'side-ad']) {
      await expect(el(page, name), name).toBeHidden();
    }
    for (const name of ['organic', 'unfollowed', 'unfollowed-repost', 'organic-headline', 'message-preview', 'organic-links-premium', 'suggested', 'composer', 'profile-card', 'saved-items', 'news', 'site-footer', 'nav-home', 'nav-business']) {
      await expect(el(page, name), name).toBeVisible();
    }
  });

  for (const [name, cases] of [
    ['enabled', ['promoted-by', 'promoted-with']],
    ['hideUpsells', ['house-ad', 'nav-upsell', 'left-upsell', 'button-upsell', 'campaign-upsell']],
    ['hideSideAds', ['side-ad']],
  ]) {
    test(`switching ${name} off shows only its own promotions again`, async ({ context }) => {
      const page = await open(context, FULL);
      const all = ['promoted-by', 'promoted-with', 'house-ad', 'nav-upsell', 'left-upsell', 'button-upsell', 'campaign-upsell', 'side-ad'];
      for (const item of all) await expect(el(page, item), item).toBeHidden();
      await openSettings(page);
      await setting(page, name).uncheck();
      for (const item of cases) await expect(el(page, item), item).toBeVisible();
      for (const item of all.filter((x) => !cases.includes(x))) await expect(el(page, item), item).toBeHidden();
    });
  }

  test('posts from people you do not follow fold to a thin line, only when switched on', async ({ context }) => {
    const page = await open(context, FULL);
    await expect(el(page, 'promoted-by')).toBeHidden();
    const heightOf = async (name) => (await el(page, name).boundingBox()).height;
    expect(await heightOf('unfollowed')).toBeGreaterThan(60);
    await openSettings(page);
    await setting(page, 'hideUnfollowed').check();
    for (const name of ['unfollowed', 'post-by-acme']) {
      await expect.poll(() => heightOf(name), name).toBeLessThan(40);
      // Never to nothing: LinkedIn would keep loading posts to fill the gap.
      expect(await heightOf(name), name).toBeGreaterThan(20);
      await expect(el(page, name).locator('[data-testid="expandable-text-box"]')).toBeHidden();
    }
    for (const name of ['organic', 'unfollowed-repost', 'followed-with-reshare', 'recommendations']) {
      expect(await heightOf(name), name).toBeGreaterThan(60);
    }
    // A later scan must not undo it.
    await page.evaluate(() => document.querySelector('[data-testid="mainFeed"]').append(document.createElement('i')));
    await page.waitForTimeout(400);
    expect(await heightOf('unfollowed')).toBeLessThan(40);
    await setting(page, 'hideUnfollowed').uncheck();
    await expect.poll(() => heightOf('unfollowed')).toBeGreaterThan(60);
  });

  test('Suggested posts hide only when switched on', async ({ context }) => {
    const page = await open(context, FULL);
    await openSettings(page);
    await setting(page, 'hideSuggested').check();
    await expect(el(page, 'suggested')).toBeHidden();
    await expect(el(page, 'organic')).toBeVisible();
    await setting(page, 'hideSuggested').uncheck();
    await expect(el(page, 'suggested')).toBeVisible();
  });
});

test.describe('recommendations', () => {
  const dismiss = (page, name) => page.getByRole('button', { name: `Don't recommend ${name}`, exact: true });

  test('each recommendation gets a dismiss button; posts do not', async ({ context }) => {
    const page = await open(context, FULL);
    for (const name of ['Acme', 'Acme Music', 'Globex AI', 'Initech Industries']) await expect(dismiss(page, name)).toHaveCount(1);
    await expect(el(page, 'post-by-acme').locator('.liad-dismiss')).toHaveCount(0);
  });

  test('dismissing hides only that recommendation, does not open it, and is remembered', async ({ context }) => {
    const page = await open(context, FULL);
    await dismiss(page, 'Acme').click();
    await expect(el(page, 'rec-acme')).toBeHidden();
    await expect(el(page, 'rec-acme-music')).toBeVisible();
    await expect(el(page, 'rec-globex')).toBeVisible();
    await expect(el(page, 'post-by-acme')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/feed/');
    await page.reload();
    await expect(dismiss(page, 'Globex AI')).toBeVisible();
    await expect(el(page, 'rec-acme')).toBeHidden();
  });

  test('names can be typed, match whole words in any case, and removing one brings it back', async ({ context }) => {
    const page = await open(context, FULL);
    await openSettings(page);
    await setting(page, 'mutedNames').fill('initech\nGlob');
    await setting(page, 'mutedNames').blur();
    await expect(el(page, 'rec-initech')).toBeHidden();
    await expect(el(page, 'rec-globex')).toBeVisible();
    await setting(page, 'mutedNames').fill('');
    await setting(page, 'mutedNames').blur();
    await expect(el(page, 'rec-initech')).toBeVisible();
  });

  test('only one recommendation box shows at a time, and the next appears once the first is empty', async ({ context }) => {
    const page = await open(context, FULL);
    await expect(el(page, 'recommendations')).toBeVisible();
    await expect(el(page, 'second-recommendations')).toBeHidden();
    for (const name of ['Acme', 'Acme Music', 'Globex AI', 'Initech Industries']) await dismiss(page, name).click();
    await expect(el(page, 'recommendations')).toBeHidden();
    await expect(el(page, 'second-recommendations')).toBeVisible();
    await expect(dismiss(page, 'Umbrella')).toBeVisible();
  });

  test('the box stays while it still shows someone you followed', async ({ context }) => {
    const page = await open(context, FULL);
    await expect(dismiss(page, 'Acme')).toBeVisible();
    await el(page, 'rec-acme').locator('button').first().evaluate((button) => {
      button.setAttribute('aria-label', 'Following Acme');
      button.textContent = 'Following';
    });
    for (const name of ['Acme Music', 'Globex AI', 'Initech Industries']) await dismiss(page, name).click();
    await expect(el(page, 'rec-initech')).toBeHidden();
    await expect(el(page, 'recommendations')).toBeVisible();
    await expect(el(page, 'rec-acme')).toBeVisible();
  });

  test('the box goes away once every recommendation in it is dismissed', async ({ context }) => {
    const page = await open(context, FULL);
    for (const name of ['Acme', 'Acme Music', 'Globex AI', 'Initech Industries']) await dismiss(page, name).click();
    await expect(el(page, 'recommendations')).toBeHidden();
  });
});

test.describe('profile pages', () => {
  const openProfile = async (context, width) => {
    await context.route('https://www.linkedin.com/in/**', (route) => route.fulfill({ contentType: 'text/html', path: PROFILE }));
    return open(context, width, 'https://www.linkedin.com/in/example/');
  };
  const main = (page) => page.locator('section[aria-label="Primary content"]');

  test('half width: the side panel is hidden, the profile fills the window, and the tab brings the panel back', async ({ context }) => {
    const page = await openProfile(context, HALF);
    await expect(right(page)).toBeHidden();
    expect(await widthOf(main(page))).toBeGreaterThan(1300);
    await expect(page.getByRole('button', { name: 'Show left panel' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Show right panel' }).click();
    await expect(right(page)).toBeVisible();
    const [m, r] = await Promise.all([main(page), right(page)].map((x) => x.boundingBox()));
    expect(m.x + m.width).toBeLessThanOrEqual(r.x);
  });

  test('full width: the panel can be resized and hidden, and the footer stays below', async ({ context }) => {
    const page = await openProfile(context, FULL);
    await expect.poll(() => widthOf(main(page))).toBeGreaterThan(1200);
    const before = await widthOf(right(page));
    await drag(page, page.locator('.liad-handle[data-side="right"]'), -90);
    expect(await widthOf(right(page))).toBeGreaterThan(before + 60);
    await page.keyboard.press('Alt+BracketRight');
    await expect(right(page)).toBeHidden();
    const [m, f] = await Promise.all([main(page), el(page, 'footer')].map((x) => x.boundingBox()));
    expect(f.y).toBeGreaterThanOrEqual(m.y + m.height);
  });

  test('turning layout off restores the original profile layout', async ({ context }) => {
    const page = await openProfile(context, HALF);
    await expect(right(page)).toBeHidden();
    await openSettings(page);
    await setting(page, 'layoutEnabled').uncheck();
    await expect(right(page)).toBeVisible();
    expect(await widthOf(main(page))).toBe(780);
  });
});

test.describe('messaging', () => {
  const SHELL = '<body style="margin:0"><header><nav><a href="/feed/">Home</a></nav></header><iframe data-testid="interop-iframe" src="/preload/" style="position:fixed;inset:0;width:100%;height:100%;border:0;background:#fff"></iframe></body>';
  // LinkedIn can show this page inside a frame that fills the window.
  const openMessaging = async (context, width, { change = (html) => html, thread = '', framed = false } = {}) => {
    const body = change(fs.readFileSync(MESSAGING, 'utf8'));
    await context.route('https://www.linkedin.com/messaging/**', (route) => route.fulfill({ contentType: 'text/html', body: framed ? SHELL : body }));
    await context.route('https://www.linkedin.com/preload/**', (route) => route.fulfill({ contentType: 'text/html', body }));
    const page = await open(context, width, `https://www.linkedin.com/messaging/${thread}`);
    return { page, view: framed ? page.frameLocator('[data-testid="interop-iframe"]') : page };
  };
  const main = (view) => view.locator('#main');
  const rail = (view) => view.locator('.scaffold-layout__aside');
  const ADS = ['follow-ad', 'frame-ad', 'house-frame-ad', 'house-link-ad'];
  const KEPT = ['page-inboxes', 'site-footer', 'conversation', 'sponsored-conversation', 'message', 'composer', 'overlay'];

  for (const framed of [false, true]) {
    const where = framed ? 'in a frame: ' : '';

    test(`${where}half width: the conversations fill the window and the tab brings the side panel back`, async ({ context }) => {
      const { page, view } = await openMessaging(context, HALF, { thread: 'thread/2-abc/', framed });
      await expect(rail(view)).toBeHidden();
      expect(await widthOf(main(view))).toBeGreaterThan(1500);
      await expect(view.getByRole('button', { name: 'Show left panel' })).toHaveCount(0);
      await expect(el(view, 'overlay')).toBeVisible();
      await view.getByRole('button', { name: 'Show right panel' }).click();
      await expect(rail(view)).toBeVisible();
      await expect(el(view, 'follow-ad')).toBeHidden();
      const gears = await Promise.all(page.frames().map((frame) => frame.getByRole('button', { name: 'Feed settings' }).count()));
      expect(gears.reduce((a, b) => a + b)).toBe(1);
    });

    test(`${where}full width: side ads go, and everything else on the page stays`, async ({ context }) => {
      const { page, view } = await openMessaging(context, FULL, { framed });
      for (const name of ADS) await expect(el(view, name), name).toBeHidden();
      for (const name of KEPT) await expect(el(view, name), name).toBeVisible();
      await openSettings(page);
      await setting(page, 'hideSideAds').uncheck();
      for (const name of ADS) await expect(el(view, name), name).toBeVisible();
      await setting(page, 'rightShow').uncheck();
      await expect(rail(view)).toBeHidden();
    });

    test(`${where}a shortcut key moves the panel, except while typing a message`, async ({ context }) => {
      const { page, view } = await openMessaging(context, FULL, { framed });
      await expect(el(view, 'follow-ad')).toBeHidden();
      await el(view, 'composer').click();
      await page.keyboard.press('Alt+BracketRight');
      await expect(rail(view)).toBeVisible();
      await el(view, 'message').click();
      await page.keyboard.press('Alt+BracketRight');
      await expect(rail(view)).toBeHidden();
    });
  }

  for (const [name, label] of [
    ['an icon inside the label', '<span>Promoted <svg width="16" height="16"></svg></span>'],
    ['dots in the same text', '<span>Promoted ···</span>'],
    ['a button as the label', '<button aria-label="Ad options">Promoted<svg width="16" height="16"></svg></button>'],
    ['a heading as the label', '<h2><span aria-hidden="true">Promoted</span></h2>'],
  ]) {
    test(`a side ad is found with ${name}`, async ({ context }) => {
      const { page } = await openMessaging(context, FULL, { change: (html) => html
        .replace('<span>Promoted</span> <button aria-label="Ad options">···</button>', label) });
      await expect(el(page, 'follow-ad')).toBeHidden();
      for (const kept of KEPT) await expect(el(page, kept), kept).toBeVisible();
    });
  }

  test('without a side panel, the chat box is not taken for one', async ({ context }) => {
    const { page } = await openMessaging(context, HALF, { change: (html) => html.replace(/<aside class="scaffold-layout__aside">[\s\S]*?<\/aside>/, '') });
    await page.getByRole('button', { name: 'Feed settings' }).waitFor();
    await expect(el(page, 'overlay')).toBeVisible();
    await expect(page.locator('[data-liad-row]')).toHaveCount(0);
  });

  test('if the conversation list is itself a side panel, LinkedIn\'s layout stays and the list is kept', async ({ context }) => {
    const { page } = await openMessaging(context, HALF, { change: (html) => html
      .replace('<main id="main" class="scaffold-layout__main">', '<aside class="card" data-case="list-panel"><p>Acme</p><span>Sponsored</span><p>A conversation with a sponsor</p><input aria-label="Search messages"></aside>$&') });
    await page.getByRole('button', { name: 'Feed settings' }).waitFor();
    await expect(el(page, 'follow-ad')).toBeHidden();
    await expect(el(page, 'list-panel')).toBeVisible();
    await expect(page.locator('[data-liad-row]')).toHaveCount(0);
  });
});

test('the puzzle promotion on My Network is hidden whole, and nothing around it', async ({ context }) => {
  await context.route('https://www.linkedin.com/mynetwork/**', (route) => route.fulfill({ contentType: 'text/html', path: NETWORK }));
  const page = await open(context, HALF, 'https://www.linkedin.com/mynetwork/grow/');
  await expect(el(page, 'puzzle-promo')).toBeHidden();
  for (const name of ['manage', 'invitations', 'people', 'post']) await expect(el(page, name), name).toBeVisible();
});

test('the puzzle promotion does not take the page with it while the page is still loading', async ({ context }) => {
  await context.route('https://www.linkedin.com/mynetwork/**', (route) => route.fulfill({ contentType: 'text/html', path: NETWORK }));
  const page = await open(context, HALF, 'https://www.linkedin.com/mynetwork/grow/');
  await expect(el(page, 'puzzle-promo')).toBeHidden();
  await page.evaluate(() => {
    const list = document.querySelector('[data-case="people"]').parentElement;
    for (const name of ['invitations', 'people', 'post']) document.querySelector(`[data-case="${name}"]`).remove();
    window.addCard = () => list.insertAdjacentHTML('beforeend', '<div data-case="late"><p>Kim Sample</p><button>Connect</button></div>');
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.addCard());
  await expect(el(page, 'late')).toBeVisible();
  await expect(el(page, 'puzzle-promo')).toBeHidden();
});

test('the feed\'s Network tab gets the layout and hides the same promotions', async ({ context }) => {
  // That tab names its list differently, and its posts are not assumed to share the main feed's keys.
  const body = HOME.replace('data-testid="mainFeed"', 'data-testid="NetworkFeedListCollection"').replaceAll('update-card-focus', 'network-post');
  await context.route('https://www.linkedin.com/feed/network/', (route) => route.fulfill({ contentType: 'text/html', body }));
  const page = await open(context, HALF, 'https://www.linkedin.com/feed/network/');
  await expect(left(page)).toBeHidden();
  await expect(right(page)).toBeHidden();
  expect(await widthOf(center(page))).toBeGreaterThan(1300);
  await expect(page.getByRole('button', { name: 'Show left panel' })).toBeVisible();
  for (const name of ['promoted-by', 'promoted-with', 'house-ad', 'second-recommendations']) await expect(el(page, name), name).toBeHidden();
  for (const name of ['organic', 'organic-headline', 'organic-links-premium', 'suggested', 'post-by-acme', 'recommendations']) await expect(el(page, name), name).toBeVisible();
  await expect(page.getByRole('button', { name: "Don't recommend Acme", exact: true })).toBeVisible();
});

test('the layout still applies when the feed list has a name we do not know', async ({ context }) => {
  const body = HOME.replace('data-testid="mainFeed"', 'data-testid="renamed"');
  await context.route('https://www.linkedin.com/feed/network/', (route) => route.fulfill({ contentType: 'text/html', body }));
  const page = await open(context, HALF, 'https://www.linkedin.com/feed/network/');
  await expect(left(page)).toBeHidden();
  await expect(right(page)).toBeHidden();
  expect(await widthOf(center(page))).toBeGreaterThan(1300);
});

test.describe('posts from people you do not follow, however the header is built', () => {
  const menus = '<button aria-label="Open control menu for post by A Stranger"></button><button aria-label="Hide post by A Stranger"></button>';
  const headers = {
    'a link': '<p componentkey="x1"><span>A Stranger</span></p><a href="#"><span>Follow</span></a>',
    'a div acting as a button': '<p componentkey="x1"><span>A Stranger</span></p><div role="button" tabindex="0"><span>Follow</span></div>',
    'plain text after a dot': '<p componentkey="x1"><span>A Stranger</span><span> · Follow</span></p>',
    'a labelled icon button': '<p componentkey="x1"><span>A Stranger</span></p><button aria-label="Follow A Stranger"><svg></svg></button>',
    'a button after many others': `${menus}<button></button><button></button><p componentkey="x1"><span>A Stranger</span></p><p componentkey="x2"><span>3h</span></p><button>Follow</button>`,
  };
  for (const [name, header] of Object.entries(headers)) {
    test(name, async ({ context }) => {
      const page = await open(context, FULL);
      await openSettings(page);
      await setting(page, 'hideUnfollowed').check();
      await page.evaluate((html) => {
        const card = document.querySelector('[data-case="organic"]').cloneNode(true);
        card.dataset.case = 'variant';
        card.innerHTML = `${html}<div data-testid="expandable-text-box">Body</div><button><svg id="overflow-web-ios-small"></svg></button>`;
        document.querySelector('[data-testid="mainFeed"]').append(card);
      }, header);
      await expect.poll(async () => (await el(page, 'variant').boundingBox()).height).toBeLessThan(40);
      expect((await el(page, 'organic').boundingBox()).height).toBeGreaterThan(60);
    });
  }

  test('"Follow" in the text, the comments or a headline does not fold a post', async ({ context }) => {
    const page = await open(context, FULL);
    await openSettings(page);
    await setting(page, 'hideUnfollowed').check();
    await expect.poll(async () => (await el(page, 'unfollowed').boundingBox()).height).toBeLessThan(40);
    await page.evaluate(() => {
      const card = document.querySelector('[data-case="organic"]').cloneNode(true);
      card.dataset.case = 'followed';
      card.innerHTML = '<p componentkey="y1"><span>Kim Sample</span></p><p componentkey="y2"><span>Follow your nose</span></p>'
        + '<div data-testid="expandable-text-box"><span>Follow</span></div><button><svg id="overflow-web-ios-small"></svg></button>'
        + '<div class="comment"><span>A Stranger</span><button>Follow</button></div>';
      document.querySelector('[data-testid="mainFeed"]').append(card);
    });
    await page.waitForTimeout(400);
    expect((await el(page, 'followed').boundingBox()).height).toBeGreaterThan(60);
  });
});
