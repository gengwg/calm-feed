// The settings form, shared by the toolbar popup and the in-page panel.
// Built with createElement because LinkedIn's Trusted Types policy blocks innerHTML.
(function () {
  'use strict';

  const { PANEL, FEED } = window.LiadSettings;

  const SWITCHES = [
    ['enabled', 'Hide promoted posts'],
    ['hideUpsells', 'Hide LinkedIn\'s own promotions'],
    ['hideSideAds', 'Hide side-panel ads'],
    ['hideSuggested', 'Hide "Suggested" posts'],
    ['hideUnfollowed', 'Fold posts from people you don\'t follow'],
    ['layoutEnabled', 'Adjust the page layout'],
  ];
  const LAYOUT_SWITCHES = [
    ['leftShow', 'Left panel (Alt+[)'],
    ['rightShow', 'Right panel (Alt+])'],
  ];
  const SLIDERS = [
    ['leftWidth', 'Left width', PANEL, 10],
    ['rightWidth', 'Right width', PANEL, 10],
    ['feedMax', 'Feed width', FEED, 50],
  ];

  function field(type, name, label) {
    const row = document.createElement('label');
    row.className = `liad-field liad-${type}`;
    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    input.dataset.liadSetting = name;
    const text = document.createElement('span');
    text.textContent = label;
    row.append(input, text);
    return { row, input, text };
  }

  // Rewriting the same text would still wake the page observer and cause another scan.
  function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  // onChange(patch, done): patch.layout holds per-window values; done is false mid-slide.
  function create({ withLayout, onChange }) {
    const root = document.createElement('div');
    const fields = new Map();

    for (const [name, label] of SWITCHES) {
      const { row, input } = field('checkbox', name, label);
      input.addEventListener('change', () => onChange({ [name]: input.checked }, true));
      fields.set(name, { input });
      root.append(row);
    }

    const { row: namesRow, input: names } = field('textarea', 'mutedNames', 'Don\'t recommend (one name per line; "quotes" match exactly)');
    names.rows = 3;
    names.addEventListener('change', () => onChange({ mutedNames: names.value.split('\n') }, true));
    root.append(namesRow);

    const heading = document.createElement('p');
    heading.className = 'liad-heading';
    if (withLayout) {
      root.append(heading);
      for (const [name, label] of LAYOUT_SWITCHES) {
        const { row, input } = field('checkbox', name, label);
        input.addEventListener('change', () => onChange({ layout: { [name]: input.checked } }, true));
        fields.set(name, { input, layout: true });
        root.append(row);
      }
      for (const [name, label, range, step] of SLIDERS) {
        const { row, input, text } = field('range', name, label);
        Object.assign(input, { min: range.min, max: range.max, step });
        input.addEventListener('input', () => onChange({ layout: { [name]: Number(input.value) } }, false));
        input.addEventListener('change', () => onChange({ layout: { [name]: Number(input.value) } }, true));
        fields.set(name, { input, text, label, layout: true });
        root.append(row);
      }
    }

    function update(settings, mode) {
      if (document.activeElement !== names) names.value = settings.mutedNames.join('\n');
      const layout = mode && settings.layouts[mode];
      setText(heading, mode === 'half' ? 'Layout for narrow windows' : 'Layout for wide windows');
      for (const [name, { input, text, label, layout: perWindow }] of fields) {
        const value = perWindow ? layout[name] : settings[name];
        if (perWindow) input.disabled = !settings.layoutEnabled;
        if (input.type === 'checkbox') {
          input.checked = value;
        } else {
          input.value = value;
          setText(text, `${label}: ${name === 'feedMax' && value >= FEED.max ? 'fill' : `${value}px`}`);
        }
      }
    }

    return { root, update };
  }

  window.LiadPanel = { create };
})();
