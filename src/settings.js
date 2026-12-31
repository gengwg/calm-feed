(function () {
  'use strict';

  const PANEL = { min: 160, max: 700 };
  const FEED = { min: 500, max: 2600 }; // The maximum means "no limit".

  const DEFAULTS = Object.freeze({
    enabled: true,
    hideUpsells: true,
    hideSideAds: true,
    hideSuggested: false,
    hideUnfollowed: false,
    layoutEnabled: true,
    mutedNames: [],
    layouts: {
      full: { leftShow: true, rightShow: true, leftWidth: 300, rightWidth: 340, feedMax: 1400 },
      half: { leftShow: false, rightShow: false, leftWidth: 260, rightWidth: 300, feedMax: FEED.max },
    },
  });

  const clamp = (value, { min, max }, fallback) =>
    (Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : fallback);

  function cleanLayout(stored, base) {
    const value = stored || {};
    return {
      leftShow: typeof value.leftShow === 'boolean' ? value.leftShow : base.leftShow,
      rightShow: typeof value.rightShow === 'boolean' ? value.rightShow : base.rightShow,
      leftWidth: clamp(value.leftWidth, PANEL, base.leftWidth),
      rightWidth: clamp(value.rightWidth, PANEL, base.rightWidth),
      feedMax: clamp(value.feedMax, FEED, base.feedMax),
    };
  }

  function clean(stored) {
    const out = {};
    for (const key of Object.keys(DEFAULTS)) {
      if (key === 'layouts' || key === 'mutedNames') continue;
      out[key] = typeof stored[key] === 'boolean' ? stored[key] : DEFAULTS[key];
    }
    const names = Array.isArray(stored.mutedNames) ? stored.mutedNames : [];
    out.mutedNames = [...new Set(names.map((name) => String(name).trim()).filter(Boolean))];
    const layouts = stored.layouts || {};
    out.layouts = {
      full: cleanLayout(layouts.full, DEFAULTS.layouts.full),
      half: cleanLayout(layouts.half, DEFAULTS.layouts.half),
    };
    return out;
  }

  // Relative to the screen, so "half" means half on any display or scale.
  const modeFor = (windowWidth, screenWidth) => (windowWidth <= screenWidth * 0.7 ? 'half' : 'full');

  window.LiadSettings = { DEFAULTS, PANEL, FEED, clean, modeFor };
})();
