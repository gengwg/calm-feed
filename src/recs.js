// Lets a single recommendation be dismissed for good, which LinkedIn's
// "Recommended for you" box does not offer.
(function () {
  'use strict';

  const FOLLOW = 'button[aria-label^="Follow "]';
  const RULE = 'muted';

  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // A name in quotes matches exactly; one without matches as whole words, so
  // "Acme" (typed plain) also covers Acme Music. The whole-word pattern is
  // adapted from LinkedIn Tidy (MIT); see THIRD_PARTY_NOTICES.md.
  function matcher(names) {
    const quoted = (name) => /^".+"$/.test(name);
    const exact = new Set(names.filter(quoted).map((name) => name.slice(1, -1).toLowerCase()));
    const words = names.filter((name) => !quoted(name)).map(escape);
    const pattern = words.length && new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
    return (name) => exact.has(name.toLowerCase()) || Boolean(pattern && pattern.test(name));
  }

  function addDismiss(row, name, onDismiss) {
    const existing = row.querySelector(':scope > .liad-dismiss');
    if (existing && existing.dataset.name === name) return;
    if (existing) existing.remove();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'liad-dismiss';
    button.dataset.name = name;
    button.textContent = '×';
    button.title = `Don't recommend ${name}`;
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      onDismiss(`"${name}"`);
    });
    row.append(button);
  }

  function scan(names, onDismiss) {
    const isMuted = matcher(names);
    const { isPost } = window.CalmFeedDetector;
    const boxes = new Set();
    const hidden = new Set();

    for (const follow of document.querySelectorAll(`[data-testid="mainFeed"] [role="listitem"] [role="listitem"] ${FOLLOW}`)) {
      const row = follow.closest('[role="listitem"]');
      const box = row.parentElement.closest('[role="listitem"]');
      if (isPost(box)) continue;
      const name = follow.getAttribute('aria-label').slice('Follow '.length).trim();
      if (isMuted(name)) hidden.add(row);
      else addDismiss(row, name, onDismiss);
      boxes.add(box);
    }
    // Every entry counts, including ones already followed.
    for (const box of boxes) {
      if ([...box.querySelectorAll('[role="listitem"]')].every((row) => hidden.has(row))) hidden.add(box);
    }

    for (const el of document.querySelectorAll(`[data-liad-rule="${RULE}"]`)) {
      if (hidden.has(el)) continue;
      el.removeAttribute('data-liad-hidden');
      el.removeAttribute('data-liad-rule');
    }
    for (const el of hidden) {
      el.setAttribute('data-liad-hidden', 'true');
      el.setAttribute('data-liad-rule', RULE);
    }
  }

  window.LiadRecs = { scan };
})();
