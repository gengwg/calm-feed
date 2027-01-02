<img src="app/icon.svg" width="96" alt="Calm Feed logo: a wavy line settling into a flat one">

# Calm Feed

Makes the LinkedIn home feed, profile and messaging pages adjustable, and hides promotions. It is a small browser extension, plus a Linux launcher that opens LinkedIn in its own window.

Unofficial: not affiliated with or endorsed by LinkedIn.

> **Account risk.** LinkedIn's [rules](https://www.linkedin.com/help/linkedin/answer/a1341387) ban extensions that change its appearance or hide ads, and say accounts that use them may be restricted. Decide for yourself whether to use this.

## Before and after

Taken on a [made-up page](docs/demo.html) with the real extension. Every name and post is invented, and promotions are tinted yellow so you can spot them.

| | Without Calm Feed | With Calm Feed |
|---|---|---|
| Full width, settings open | ![Three narrow columns in the middle of a wide window, with ads](docs/full-before.png) | ![The feed fills the window between both panels, with no ads and the settings open](docs/full-after.png) |
| Half width | ![Side panels squeeze the feed into a narrow strip](docs/half-before.png) | ![The feed fills the window, both panels are hidden and the ads are gone](docs/half-after.png) |

## What it does

- **Panels:** drag the edge of the left or right panel to resize it. Double-click the edge, or press Alt+[ or Alt+], to hide it. A tab at the window edge brings it back.
- **Feed width:** the feed uses the space the panels leave, up to a limit you set.
- **Window size:** windows up to 70% of the screen width keep their own layout, separate from wider ones.
- **Promotions:** hides promoted posts, side-panel ads, and LinkedIn's promotions for its own Premium, Campaign Manager and puzzles. Two more switches are off by default: one hides "Suggested" posts, and one folds posts from people and companies you don't follow into a thin line.
- **Recommendations:** adds an × to each "Recommended for you" entry that hides that company or person there for good. The list is in the settings: `"Acme"` in quotes matches only that name, and `Acme` without quotes also covers Acme Music. Only one of these boxes shows at a time.

The gear at the bottom left of the page has all the settings. If the extension cannot find LinkedIn's columns, LinkedIn's own layout stays.

## Install on Linux

Needs the Chromium snap (`sudo snap install chromium`).

```sh
git clone https://github.com/gengwg/calm-feed.git
cd calm-feed
app/install.sh
```

Open "Calm Feed" from the app grid and sign in. The app has its own browser profile, so it does not share a login with your other browsers. After a `git pull`, run `app/install.sh` again, then quit the app (right-click its dock icon) and reopen it. Closing one of several windows is not enough.

`app/uninstall.sh` removes the app and keeps the login. Add `--purge` to delete the login too.

The window runs in X11 mode, because on one GNOME Wayland desktop a password copied from a password manager would not paste otherwise.

## Optional: a window for X

`app/x-window` opens X in its own window in the same way. It hides nothing itself. For that it uses [Control Panel for Twitter](https://soitis.dev/control-panel-for-twitter), a separate extension by another author that you add from the Chrome Web Store.

```sh
app/x-window/install.sh
~/.local/bin/x-window --store
```

Click "Add to Chrome", close that window, then open "X Window" from the app grid and sign in. Right-click its dock icon and choose "Control Panel settings" to change what is hidden; "Full-width timeline content" is off by default.

Not affiliated with X or with that extension. Check X's terms before using it. `app/x-window/uninstall.sh` works like the one above.

## Use it as an extension only

- **Chromium or Chrome:** open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose this folder.
- **Firefox 142 or newer:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `manifest.json`. Firefox removes it on restart. This path is linted but not covered by the tests.

## Privacy

It asks for `storage`, to remember your settings, and for access to `www.linkedin.com`. It has no background script, makes no network requests and sends nothing anywhere. `tests/safety.spec.js` checks this.

## Limits

- Labels are matched in English. In other languages, only ads that carry LinkedIn's sponsored marker are hidden.
- LinkedIn changes its pages often. When it does, some ads may come back until the rules are updated. [RULES.md](RULES.md) lists every rule and where it came from.
- A header line that starts like an ad label, such as an author headline "Promoted by Acme", hides that post.
- Ads are hidden after they load, so this does not block tracking.
- Layout changes apply to the home feed, profile and messaging pages, which share the same settings. On the messaging page only the right panel moves; the conversation list stays.

## Development

```sh
pnpm install
pnpm exec playwright install chromium
pnpm test
```

`node docs/screenshots.js` retakes the pictures above.

The tests load the real extension in Chromium against a synthetic page and never contact LinkedIn. Please check changes on the live site by hand and do not script it: LinkedIn also bans automated activity. Never put real posts or names in a fixture or an issue.

## License

[MIT](LICENSE). Parts are adapted from other MIT projects: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
