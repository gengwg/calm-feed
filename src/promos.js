// Promotions outside the feed list: Premium upsells and adverts in the side
// panels and top bar. Feed posts belong to detector.js.
// The Premium wording is adapted from PeaceBeStill (MIT); see THIRD_PARTY_NOTICES.md.
(function () {
  'use strict';

  const UPSELL_SEEDS = ['aside', 'header', 'nav'].flatMap((area) => [`${area} a`, `${area} button`]).join(',');
  // The verb separates an advert ("Try Premium for $0") from a badge or a member's own Premium link.
  const PREMIUM = /^(Try|Retry|Activate|Reactivate|Redeem|Get|Unlock|Upgrade to)\b.*\bPremium\b/;
  // A button has no link to check and can hold a message preview, so match its whole text.
  const PREMIUM_BUTTON = /^(Try|Retry|Activate|Reactivate|Redeem|Get|Unlock|Upgrade to) Premium(:| for)? ?[$€£\d]*%?( Off)?$/i;
  const ADS_TOOL = /^Try Campaign Manager$/;
  // LinkedIn advertises its own games, for example on My Network.
  const { FEED_SELECTOR, PANEL_SELECTOR } = window.CalmFeedDetector;
  const PUZZLE_SEEDS = `#workspace p:not(${FEED_SELECTOR} *, [data-testid="expandable-text-box"] *)`;
  const PUZZLE_TEXT = /^[\w ]{2,20} is LinkedIn[’']s daily [\w ]{0,20}(puzzle|game)\.?$/;
  // LinkedIn has no other use for a frame in a side panel. Its adverts for itself
  // carry no label, but their links do.
  const AD_SEEDS = ['iframe', '[data-sponsored-tracking-url]', '.ad-banner-container', 'a[href*="trk=li_FA_"]']
    .map((ad) => `${PANEL_SELECTOR} ${ad}`).join(',');
  // Some side ads are ordinary page content with only a visible label.
  const AD_LABEL_SEEDS = `${PANEL_SELECTOR} :is(p, span, div, button, h2, h3)`;
  const AD_LABEL = /^(Promoted|Sponsored)[\s.·•…]*$/;
  const TYPING = 'input, textarea, [contenteditable]:not([contenteditable="false"])';
  const AD_TEXT = /^(Ad|Ad Options|Advertisement|Promoted|Sponsored|\s|[•·])+$/i;
  const BOUNDARY = 'aside, header, nav, ul, ol, main, section, body';
  const AD_BOUNDARY = BOUNDARY.replace(' section,', '');
  const CONTENT = 'a, button, input, img, iframe, video';

  const textOf = (el) => el.textContent.replace(/\s+/g, ' ').trim();

  function isUpsell(el) {
    if (el.matches('button')) return ADS_TOOL.test(textOf(el)) || PREMIUM_BUTTON.test(textOf(el));
    // A news headline can start with "Get ... Premium", so the link must also lead to Premium.
    const premium = el.matches('[href*="/premium"]');
    return [el, ...el.querySelectorAll('p, span, div')].map(textOf)
      .some((text) => ADS_TOOL.test(text) || (premium && PREMIUM.test(text)));
  }

  function isQuiet(el, allowed) {
    const text = textOf(el) || el.getAttribute('aria-label') || '';
    if (text) return Boolean(allowed) && allowed.test(text);
    return !el.matches(CONTENT) && !el.querySelector(CONTENT);
  }

  // Grow to the surrounding card, but stop before taking anything that is not
  // part of the promotion.
  function cardOf(seed, allowed, boundary = BOUNDARY) {
    let node = seed;
    for (;;) {
      const parent = node.parentElement;
      if (!parent || parent.matches(boundary)) return node;
      if (![...parent.children].every((child) => child === node || isQuiet(child, allowed))) return node;
      node = parent;
    }
  }

  // The card is the largest box around the line that has only the promotion's
  // own button and little other text.
  function puzzleCardOf(seed) {
    let card = null;
    for (let node = seed.parentElement; node && !node.matches(BOUNDARY); node = node.parentElement) {
      if (node.querySelectorAll('a, button, input').length > 1 || textOf(node).length > 160) break;
      if (node.querySelector('a, button')) card = node;
    }
    return card;
  }

  // The ad is the largest rounded box around its label that is still small and
  // has nowhere to type, so a list of conversations is never taken for one.
  function labelledAdOf(label) {
    let card = null;
    for (let node = label.parentElement; node && !node.matches(PANEL_SELECTOR); node = node.parentElement) {
      if (node.querySelector(TYPING) || node.querySelectorAll('a, button').length > 6 || textOf(node).length > 400) break;
      if (parseFloat(getComputedStyle(node).borderTopLeftRadius) > 0 && textOf(node).length > 20) card = node;
    }
    return card;
  }

  function scan({ upsells, sideAds }) {
    const found = new Map();
    if (upsells) {
      for (const el of document.querySelectorAll(UPSELL_SEEDS)) {
        if (!el.closest(FEED_SELECTOR) && isUpsell(el)) found.set(cardOf(el, null), 'panel-upsell');
      }
      for (const el of document.querySelectorAll(PUZZLE_SEEDS)) {
        const card = PUZZLE_TEXT.test(textOf(el)) && puzzleCardOf(el);
        if (card) found.set(card, 'panel-upsell');
      }
    }
    if (sideAds) {
      for (const el of document.querySelectorAll(AD_SEEDS)) found.set(cardOf(el, AD_TEXT, AD_BOUNDARY), 'panel-ad');
      for (const el of document.querySelectorAll(AD_LABEL_SEEDS)) {
        const card = AD_LABEL.test(textOf(el)) && labelledAdOf(el);
        if (card) found.set(card, 'panel-ad');
      }
    }
    for (const el of document.querySelectorAll('[data-liad-rule^="panel-"]')) {
      if (found.has(el)) continue;
      el.removeAttribute('data-liad-hidden');
      el.removeAttribute('data-liad-rule');
    }
    for (const [el, rule] of found) {
      el.setAttribute('data-liad-hidden', 'true');
      el.setAttribute('data-liad-rule', rule);
    }
  }

  window.LiadPromos = { scan };
})();
