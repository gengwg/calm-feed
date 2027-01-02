// The visible-text helpers are adapted from Sifter (MIT); see THIRD_PARTY_NOTICES.md.
(function () {
  'use strict';

  // The feed's "For you" and "Network" tabs name their list differently.
  const FEED_SELECTOR = ':is([data-testid="mainFeed"], [data-testid="NetworkFeedListCollection"])';
  const CARD_SELECTOR = [
    '[role="listitem"][componentkey^="update-card-focus"]',
    '[data-testid="NetworkFeedListCollection"] [role="listitem"]:not([role="listitem"] *)',
    '.feed-shared-update-v2',
  ].join(', ');
  // The floating chat box is an aside too, but not one of the page's columns.
  const CHAT_BOX = ':is(#msg-overlay, .msg-overlay-container)';
  const PANEL_SELECTOR = `:is(aside, .scaffold-layout__sidebar, .scaffold-layout__aside):not(${CHAT_BOX}, ${CHAT_BOX} *)`;
  const MARKER_SELECTOR = '[componentkey*="urn:li:sponsoredContentV2"]';
  const BODY_SELECTOR = '[data-testid="expandable-text-box"]';
  const OLD_LABEL_SELECTORS = [
    'span.update-components-actor__description',
    'span.update-components-actor__sub-description',
    'span.update-components-actor__sub-description--tla',
  ];
  const NEW_LABEL_SELECTOR = 'p[componentkey] > span';
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const BLOCK_DISPLAY = /^(block|flex|grid|list-item|table|flow-root)$/;

  // English only. In other languages an ad is caught when it carries the sponsored marker.
  const LABELS = new Set(['Promoted', 'Sponsored']);
  // Some ads name a payer or partner: "Promoted by Example Corp", "Promoted · with Example Corp".
  // The capital keeps a headline such as "Promoted by merit" out.
  const PAID_BY = /^(Promoted|Sponsored)( by [\p{Lu}\p{N}]| [·•] \S)/u;
  const SUGGESTED = 'Suggested';
  // LinkedIn's own in-feed adverts carry a campaign link or artwork and none of a post's parts.
  const HOUSE_AD = 'a[href*="src=li-ghom"], img[src*="/galapagos-"]';
  const POST_PARTS = [
    BODY_SELECTOR,
    'svg[id^="overflow-web-ios"]',
    'svg[id^="ellipses-horizontal"]',
    'svg[id^="thumbs-up-outline"]',
  ].join(', ');

  function normalizeText(value) {
    return value
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function styleOf(el) {
    const view = el.ownerDocument && el.ownerDocument.defaultView;
    return view ? view.getComputedStyle(el) : null;
  }

  function isElementHidden(el) {
    const cs = styleOf(el);
    if (!cs) return false;
    return (
      cs.display === 'none' ||
      cs.visibility === 'hidden' ||
      cs.visibility === 'collapse' ||
      cs.opacity === '0'
    );
  }

  // The card itself may be hidden by our own CSS; that must not make its
  // label look hidden on the next scan.
  function isRendered(node, card) {
    if (!node.ownerDocument || !node.ownerDocument.defaultView) return true;
    for (let el = node; el && el !== card; el = el.parentElement) {
      if (isElementHidden(el)) return false;
    }
    return true;
  }

  function renderedText(node) {
    const parts = [];

    function walk(el) {
      for (let child = el.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3) {
          parts.push(child.nodeValue || '');
          continue;
        }
        if (child.nodeType !== 1) continue;

        const tag = child.tagName;
        if (SKIP_TAGS.has(tag)) continue;
        if (tag === 'BR') {
          parts.push('\n');
          continue;
        }
        if (isElementHidden(child)) continue;

        const cs = styleOf(child);
        const block = cs ? BLOCK_DISPLAY.test(cs.display) : false;
        if (block) parts.push('\n');
        walk(child);
        if (block) parts.push('\n');
      }
    }

    walk(node);
    return parts.join('');
  }

  function localToCard(node, card) {
    return node.closest(CARD_SELECTOR) === card;
  }

  function hasLocalMarker(card) {
    if (card.matches(MARKER_SELECTOR)) return true;
    return Array.from(card.querySelectorAll(MARKER_SELECTOR)).some((node) => localToCard(node, card));
  }

  function isBeforeBody(node, body) {
    if (!body) return true;
    if (body.contains(node)) return false;
    return Boolean(node.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  function labelNodes(card) {
    const nodes = [];
    for (const selector of OLD_LABEL_SELECTORS) {
      for (const node of card.querySelectorAll(selector)) {
        if (localToCard(node, card)) nodes.push(node);
      }
    }

    const body = Array.from(card.querySelectorAll(BODY_SELECTOR)).find((node) => localToCard(node, card));
    const newNodes = Array.from(card.querySelectorAll(NEW_LABEL_SELECTOR))
      .filter((node) => localToCard(node, card) && isBeforeBody(node, body))
      .slice(0, body ? 5 : 3);
    nodes.push(...newNodes);

    return nodes;
  }

  function hasLocalLabel(card, matches) {
    return labelNodes(card).some((node) => isRendered(node, card) && matches(normalizeText(renderedText(node))));
  }

  const isPaidLabel = (text) => LABELS.has(text) || PAID_BY.test(text);

  const isPost = (card) => Boolean(card.querySelector(POST_PARTS));

  function isHouseAd(card) {
    return Boolean(card.querySelector(HOUSE_AD)) && !isPost(card);
  }

  // LinkedIn puts "Follow" or "Connect" beside an author you have no link to.
  // What element holds the word varies, so look for the word itself. Only the
  // part above the text counts (or above the reactions, in a post without text),
  // and a post that someone you follow chose to repost is kept.
  function isUnfollowed(card) {
    const end = Array.from(card.querySelectorAll(BODY_SELECTOR)).find((node) => localToCard(node, card))
      || card.querySelector('svg[id^="thumbs-up-outline"]');
    if (!end) return false;
    const header = Array.from(card.querySelectorAll('p, span, a, button, [role="button"]'))
      .filter((node) => localToCard(node, card) && isBeforeBody(node, end));
    const texts = header.map((node) => normalizeText(node.textContent));
    if (texts.some((text) => /reposted this$/.test(text))) return false;
    return texts.some((text) => /^[·•\s]*(Follow|Connect)$/.test(text))
      || header.some((node) => /^(Follow|Connect with) \S/.test(node.getAttribute('aria-label') || ''));
  }

  function ruleFor(card, { paid = true, upsells = false, suggested = false, unfollowed = false }) {
    if (card.matches(CARD_SELECTOR)) {
      if (paid && hasLocalMarker(card)) return 'marker';
      if (paid && hasLocalLabel(card, isPaidLabel)) return 'label';
      if (suggested && hasLocalLabel(card, (text) => text === SUGGESTED)) return 'suggested';
      if (unfollowed && isPost(card) && isUnfollowed(card)) return 'unfollowed';
    }
    return upsells && isHouseAd(card) ? 'upsell' : null;
  }

  function scan(root, kinds = {}) {
    if (!root || typeof root.querySelectorAll !== 'function') return [];
    const cards = Array.from(root.querySelectorAll(`${CARD_SELECTOR}, [role="listitem"]`));
    const marked = [];

    for (const card of cards) {
      const rule = ruleFor(card, kinds);

      if (rule) {
        card.setAttribute('data-liad-hidden', 'true');
        card.setAttribute('data-liad-rule', rule);
        marked.push(card);
      } else if (card.hasAttribute('data-liad-hidden') && card.getAttribute('data-liad-rule') !== 'muted') {
        card.removeAttribute('data-liad-hidden');
        card.removeAttribute('data-liad-rule');
      }
    }

    return marked;
  }

  window.CalmFeedDetector = {
    FEED_SELECTOR,
    CARD_SELECTOR,
    MARKER_SELECTOR,
    BODY_SELECTOR,
    PANEL_SELECTOR,
    isPost,
    scan,
  };
})();
