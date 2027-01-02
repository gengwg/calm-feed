// Finds the columns of LinkedIn's home feed, profile and messaging pages and lays
// them out from our settings.
// If the columns cannot be found, every mark is removed and LinkedIn's own
// layout stands.
(function () {
  'use strict';

  const GAP = 24;
  const { FEED_SELECTOR, PANEL_SELECTOR } = window.CalmFeedDetector;
  // The feed's tabs have their own address (/feed/foryou/); a single post is /feed/update/<id>/.
  const HOME = /^\/(feed\/?([a-z-]+\/?)?)?$/;
  const MARKS = ['data-liad-row', 'data-liad-center', 'data-liad-panel', 'data-liad-off', 'data-liad-wide'];

  const PROFILE = /^\/in\/[^/]+\/?$/;

  const MESSAGING = /^\/messaging(\/|$)/;

  // LinkedIn shows some pages inside a frame that fills the window and keeps its
  // own address there, so the address that counts is the outer one.
  const inFrame = window !== window.top;
  function pagePath() {
    try {
      return window.top.location.pathname;
    } catch {
      return ''; // LinkedIn embedded in another site.
    }
  }

  const isAdjustable = () => (inFrame ? [MESSAGING] : [HOME, PROFILE, MESSAGING]).some((page) => page.test(pagePath()));

  function findContent() {
    // The page's main section comes last: it is there whatever the feed list is called.
    return document.querySelector(FEED_SELECTOR)
      || document.querySelector('.scaffold-layout__main')
      || document.querySelector('#workspace section');
  }

  function findColumns() {
    if (!isAdjustable()) return null;
    let center = findContent();
    for (; center && center.parentElement; center = center.parentElement) {
      const row = center.parentElement;
      const panels = [...row.children].filter((el) => el !== center && el.matches(PANEL_SELECTOR));
      if (!panels.length) continue;
      const before = (el) => Boolean(el.compareDocumentPosition(center) & Node.DOCUMENT_POSITION_FOLLOWING);
      const left = panels.find(before) || null;
      // On the messaging page that would be the conversation list, which must not be hidden.
      if (left && MESSAGING.test(pagePath())) return null;
      return { row, center, left, right: panels.find((el) => !before(el)) || null };
    }
    return null;
  }

  function mark(attribute, elements) {
    for (const el of document.querySelectorAll(`[${attribute}]`)) {
      if (!elements.has(el)) el.removeAttribute(attribute);
    }
    for (const [el, value] of elements) {
      if (el.getAttribute(attribute) !== value) el.setAttribute(attribute, value);
    }
  }

  function clear() {
    for (const attribute of MARKS) mark(attribute, new Map());
    document.documentElement.style.removeProperty('--liad-columns');
  }

  // LinkedIn may drop a panel itself in a narrow window; then there is nothing to show.
  const isOffered = (panel) =>
    Boolean(panel) && (panel.hasAttribute('data-liad-off') || getComputedStyle(panel).display !== 'none');

  // LinkedIn centres the page in a wrapper of limited width. A wrapper with
  // something beside it is narrow for another reason, so leave that one alone.
  function isCapped(el) {
    if (getComputedStyle(el).maxWidth !== 'none') return true;
    const alone = [...el.parentElement.children].every((other) => other === el || !other.offsetWidth);
    return alone && el.offsetWidth < el.parentElement.clientWidth - 40;
  }

  function apply(layout) {
    const columns = findColumns();
    if (!columns) {
      clear();
      return null;
    }
    const { row, center, left, right } = columns;
    const offered = { left: isOffered(left), right: isOffered(right) };
    const shown = { left: offered.left && layout.leftShow, right: offered.right && layout.rightShow };

    const wide = new Map();
    for (let el = row; el && el !== document.body; el = el.parentElement) {
      if (el.hasAttribute('data-liad-wide') || isCapped(el)) wide.set(el, '');
    }
    const panels = [['left', left], ['right', right]].filter(([, el]) => el);
    mark('data-liad-wide', wide);
    mark('data-liad-row', new Map([[row, '']]));
    mark('data-liad-center', new Map([[center, '']]));
    mark('data-liad-panel', new Map(panels.map(([side, el]) => [el, side])));
    mark('data-liad-off', new Map(panels.filter(([side]) => offered[side] && !shown[side]).map(([, el]) => [el, ''])));

    const side = (name) => (shown[name] ? `${layout[`${name}Width`] + GAP}px` : '0px');
    const feed = layout.feedMax >= window.LiadSettings.FEED.max ? '1fr' : `${layout.feedMax}px`;
    document.documentElement.style.setProperty('--liad-columns', `${side('left')} minmax(0, ${feed}) ${side('right')}`);

    return { left, right, offered, shown, gap: GAP };
  }

  window.LiadLayout = { apply, clear, isAdjustable, inFrame };
})();
