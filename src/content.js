(function () {
  'use strict';

  const { DEFAULTS, clean, modeFor } = window.LiadSettings;

  // Null until the stored settings arrive, so nothing is hidden before then.
  let settings = null;
  let stored = {};
  let timer = null;
  let generation = 0;
  let ui = null;

  const mode = () => modeFor(window.innerWidth, window.screen.availWidth);

  function layoutNow() {
    if (!window.LiadLayout.isAdjustable()) {
      window.LiadLayout.clear();
      if (ui) ui.remove();
      return;
    }
    let view = null;
    if (settings.layoutEnabled) view = window.LiadLayout.apply(settings.layouts[mode()]);
    else window.LiadLayout.clear();
    // A frame gets only the handles for its own columns; the settings button is on the outer page.
    if (window.LiadLayout.inFrame && !view) {
      if (ui) ui.remove();
      return;
    }
    ui ??= window.LiadUi.create({ withSettings: !window.LiadLayout.inFrame, getLayout: () => settings.layouts[mode()], onChange });
    ui.update(settings, mode(), view);
  }

  function scanNow() {
    if (!settings) return;
    const kinds = { paid: settings.enabled, upsells: settings.hideUpsells, suggested: settings.hideSuggested, unfollowed: settings.hideUnfollowed };
    for (const root of document.querySelectorAll(window.CalmFeedDetector.FEED_SELECTOR)) {
      window.CalmFeedDetector.scan(root, kinds);
    }
    window.LiadPromos.scan({ upsells: settings.hideUpsells, sideAds: settings.hideSideAds });
    window.LiadRecs.scan(settings.mutedNames, (name) => onChange({ mutedNames: [...settings.mutedNames, name] }, true));
    layoutNow();
  }

  function scheduleScan() {
    if (!settings || timer) return;
    timer = setTimeout(() => {
      timer = null;
      scanNow();
    }, 100);
  }

  function load(values) {
    stored = { ...stored, ...values };
    settings = clean(stored);
    scanNow();
  }

  function onChange({ layout, ...patch }, done) {
    if (layout) {
      const current = settings.layouts;
      patch.layouts = { ...current, [mode()]: { ...current[mode()], ...layout } };
    }
    stored = { ...stored, ...patch };
    settings = clean(stored);
    if (layout) layoutNow();
    else scanNow();
    if (done) {
      const saved = Object.fromEntries(Object.keys(patch).map((key) => [key, settings[key]]));
      chrome.storage.local.set(saved);
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    const keys = Object.keys(changes).filter((key) => key in DEFAULTS);
    if (area !== 'local' || !keys.length) return;
    generation += 1;
    load(Object.fromEntries(keys.map((key) => [key, changes[key].newValue])));
  });

  const readGeneration = generation;
  chrome.storage.local.get(DEFAULTS, (result) => {
    // A change that arrived during the read is newer than the read.
    load(generation === readGeneration ? result : { ...result, ...stored });
  });

  new MutationObserver(scheduleScan).observe(document, { childList: true, subtree: true, characterData: true });
  window.addEventListener('resize', scheduleScan);

  window.addEventListener('keydown', (event) => {
    const side = { BracketLeft: 'left', BracketRight: 'right' }[event.code];
    if (!side || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!settings || !settings.layoutEnabled || !window.LiadLayout.isAdjustable()) return;
    if (event.target.closest?.('input:not([type="checkbox"], [type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    event.preventDefault();
    const name = `${side}Show`;
    onChange({ layout: { [name]: !settings.layouts[mode()][name] } }, true);
  }, true);
})();
