# Rules

What the extension looks for, and where each rule came from. "Live" means seen on a signed-in English feed on 2026-12-31. When you change a rule, change its fixture case and its row here too.

| Target | Rule | Source | Fixture case |
|---|---|---|---|
| Feed, For you tab | `[data-testid="mainFeed"]` | Live | all |
| Feed, Network tab | `[data-testid="NetworkFeedListCollection"]`; every top-level list item in it is a post | LinkedIn Tidy; tab seen live, markup not inspected | Network tab test |
| Post, current layout | `[role="listitem"][componentkey^="update-card-focus"]` | Live | `new-promoted` |
| Post, old layout | `.feed-shared-update-v2` | EasyList; not seen live | `old-promoted` |
| Promoted post, label | Exact `Promoted` or `Sponsored`, `Promoted by X` or `Promoted · with X`, visible, in the post header | Live, except `Sponsored` and `Promoted by X` | `new-promoted`, `promoted-by`, `promoted-with` |
| Promoted post, marker | `[componentkey*="urn:li:sponsoredContentV2"]` | EasyList; not seen live | `marker-only`, `marker-other-language` |
| Post body, where labels are ignored | `[data-testid="expandable-text-box"]` | Live | `organic-body-exact` |
| Suggested post | Exact header label `Suggested` | Sifter; not seen live | `suggested` |
| Post from someone you don't follow | The word `Follow` or `Connect` on its own, or as a button's label, above the post's text, unless a line there ends in `reposted this` (English) | Works live on the For you tab; markup not inspected | `unfollowed`, `unfollowed-repost`, `followed-with-reshare` |
| LinkedIn's own ad in the feed | `a[href*="src=li-ghom"]` or `img[src*="/galapagos-"]`, and none of a post's parts | LinkedIn Tidy; not seen live | `house-ad`, `organic-links-premium` |
| Premium upsell | In a side panel or the top bar: a link to `/premium` whose text starts with a verb such as "Try" and names Premium, or a button that says only that | PeaceBeStill; not seen live | `nav-upsell`, `left-upsell`, `button-upsell`, `message-preview` |
| Campaign Manager upsell | Exact `Try Campaign Manager` | Live | `campaign-upsell` |
| Puzzle promotion | Outside the feed and posts, a line such as `Zip is LinkedIn's daily logic puzzle`, up to the box holding its one button | Seen live on My Network; markup not inspected | `puzzle-promo` |
| Side-panel ad | Any `iframe`, or `[data-sponsored-tracking-url]`, in a side panel | EasyList; one side ad hidden live | `side-ad`, `house-frame-ad` |
| Side-panel ad frame | `.ad-banner-container` in a side panel | Pure LinkedIn; not seen live | `frame-ad` |
| LinkedIn's own side-panel ad | Link with `trk=li_FA_` in a side panel | Link seen live on the messaging page; markup not inspected | `house-link-ad` |
| Side-panel ad with only a label | Exact `Promoted` or `Sponsored`, dots aside, in a side panel, up to the largest small rounded box around it with nowhere to type | Seen live on the messaging page; markup not inspected | `follow-ad` |
| Recommendation | List item inside a list item that is not a post, with a `Follow <name>` button. Only the first box with entries left is shown | Live | `rec-*`, `second-recommendations` |
| Columns | Nearest ancestor of the feed that has an `aside` beside it | Live | layout tests |
| Columns without a known feed list, such as profile pages | First `#workspace section`, then the same `aside` search as the feed | LinkedIn Tidy; works live on a profile page | profile tests, renamed list test |
| Columns on the messaging page | `.scaffold-layout__main`, then the same `aside` search, right panel only | LinkedIn Wide Messaging; not confirmed live | messaging tests |
| Page shown inside a frame | The script also runs in LinkedIn's own frames, and goes by the outer page's address | Several projects describe `iframe[data-testid="interop-iframe"]`; not confirmed live for messaging | messaging tests, "in a frame" |
| Floating chat box, never a side panel | `#msg-overlay`, `.msg-overlay-container` | LinkedIn Wide Messaging, Feed Free | `overlay` |
| Page width | Wrapper of the columns with a `max-width`, or alone and narrower than its parent | Live | layout tests |

## Credits

The selectors above come from, or were checked against, these projects. Parts of `detector.js` (Sifter), `recs.js` (LinkedIn Tidy) and `promos.js` (PeaceBeStill) are adapted from their code: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

- [EasyList](https://easylist.to/), GPL-3.0 or CC BY-SA 3.0
- [Sifter](https://github.com/danieljpuusitalo/sifter), MIT
- [LinkedIn Tidy](https://github.com/kopenkinda/linkedin-tidy), MIT
- [PeaceBeStill](https://github.com/nascosto/PeaceBeStill), MIT
- [Better LinkedIn](https://github.com/fx-biocoder/better-linkedin), GPL-3.0
- [LinkedIn Wide Messaging](https://github.com/greythx/linkedin-wide-messaging), MIT
- [Feed Free](https://github.com/anishcreations/feed-free-ext), Apache-2.0
- [Pure LinkedIn](https://github.com/squarezhong/pure-linkedin), no licence
