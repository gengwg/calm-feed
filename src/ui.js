// On-page controls: drag handles, tabs that bring a hidden panel back, and the
// settings button. They sit outside LinkedIn's React tree.
(function () {
  'use strict';

  const SIDES = ['left', 'right'];

  function create({ withSettings, getLayout, onChange }) {
    const root = document.createElement('div');
    root.id = 'liad-ui';
    const handles = {};
    const tabs = {};
    let view = null;

    const element = (tag, className, label) => {
      const el = document.createElement(tag);
      el.className = className;
      if (label) {
        el.setAttribute('aria-label', label);
        el.title = label;
      }
      return el;
    };

    const setLayout = (patch, done) => onChange({ layout: patch }, done);

    const edgeOf = (side) => {
      const box = view[side].getBoundingClientRect();
      return side === 'left' ? box.right + view.gap / 2 : box.left - view.gap / 2;
    };

    function dragTo(side, x) {
      // When the feed is at its limit the columns are centred, so an edge moves
      // less than the width changes. A few corrections keep it under the pointer.
      for (let i = 0; i < 6; i += 1) {
        const offset = side === 'left' ? x - edgeOf(side) : edgeOf(side) - x;
        if (Math.abs(offset) < 1) return;
        setLayout({ [`${side}Width`]: getLayout()[`${side}Width`] + offset }, false);
      }
    }

    for (const side of SIDES) {
      const handle = element('div', 'liad-handle', `Drag to resize the ${side} panel, double-click to hide it`);
      handle.dataset.side = side;
      let moved = false;
      handle.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        moved = false;
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener('pointermove', (event) => {
        if (!handle.hasPointerCapture(event.pointerId)) return;
        moved = true;
        dragTo(side, event.clientX);
      });
      handle.addEventListener('lostpointercapture', () => {
        if (moved) setLayout({}, true);
      });
      handle.addEventListener('dblclick', () => setLayout({ [`${side}Show`]: false }, true));
      handles[side] = handle;

      const tab = element('button', 'liad-tab', `Show ${side} panel`);
      tab.dataset.side = side;
      tab.textContent = side === 'left' ? '›' : '‹';
      tab.addEventListener('click', () => setLayout({ [`${side}Show`]: true }, true));
      tabs[side] = tab;
    }

    const panel = window.LiadPanel.create({ withLayout: true, onChange });
    panel.root.className = 'liad-settings';
    panel.root.hidden = true;
    const gear = element('button', 'liad-gear', 'Feed settings');
    gear.textContent = '⚙';
    gear.addEventListener('click', () => { panel.root.hidden = !panel.root.hidden; });

    const place = (el, wanted) => {
      if (wanted && !el.isConnected) root.append(el);
      else if (!wanted && el.isConnected) el.remove();
    };

    function update(settings, mode, nextView) {
      view = nextView;
      if (!root.isConnected) document.documentElement.append(root);
      place(panel.root, withSettings);
      place(gear, withSettings);
      panel.update(settings, mode);
      for (const side of SIDES) {
        const shown = Boolean(view && view.shown[side]);
        place(handles[side], shown);
        place(tabs[side], Boolean(view && view.offered[side] && !shown));
        if (shown) handles[side].style.setProperty('left', `${edgeOf(side)}px`);
      }
    }

    return { update, remove: () => root.remove() };
  }

  window.LiadUi = { create };
})();
