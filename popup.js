(function () {
  'use strict';

  const { DEFAULTS, clean } = window.LiadSettings;
  const panel = window.LiadPanel.create({
    withLayout: false,
    onChange: (patch) => chrome.storage.local.set(patch),
  });
  document.getElementById('settings').append(panel.root);

  chrome.storage.local.get(DEFAULTS, (stored) => panel.update(clean(stored), null));
})();
