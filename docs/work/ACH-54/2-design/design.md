# ACH-54 design

Goal: mission control shows the delivered logo where "Motherlode" stood, and carries the delivered icon.

## Found
- The word is one element, `#brand b` (index.html), with three CSS rules for it. The title is "Mission control". No icon.
- `server.mjs` serves `/` (read through a one-use `page()` closure) and `/api/*`. Nothing else.
- `#brand` has a fixed column (150px, 106px at 1250 and below, auto on a phone), so keeping those keeps the strip still.
- `new URL()` folds `..` and `%2e%2e`, so `url.pathname` cannot be what an icon is matched on.
- iOS takes the home-screen name from `apple-mobile-web-app-title`, else the title. That tag does not turn on full screen.

## Shapes
- Logo: (a) `<img src>`: needs a fourth served file, which check 7 forbids. (b) inline SVG with the delivered bytes,
  plus `role="img" aria-label="Achentic"`. Chosen: (b).
- Icons: (a) a directory server with a traversal guard: more code, more to get wrong. (b) three `if`s.
  (c) one table of every public file, `/` included, matched on the raw request path. Chosen: (c). No path is ever
  built from the request, and a `..` path cannot match a key.

## Removed or simplified
- `#brand b` in three places (base rule, narrow rule, the phone's 12px list) goes with the element.
- `#brand`'s `flex-direction:column` and `gap:2px`: one child needs neither.
- `page()` and the `/` route fold into the one file table.

## Files
- `mission-control/public/index.html`: title, five head lines, logo, CSS.
- `mission-control/public/icon.svg`, `icon-180.png`, `icon-192.png`: from commit 3f900f5, byte for byte.
- `mission-control/server.mjs`: the table. `mission-control/test/brand.test.mjs`: checks 4, 6, 7, 8.
- `tools/verify/flows.mjs`: flow `brand`, six sizes. Written first, so its run on the old page gives the before pictures.
- `mission-control/README.md`, `docs/05-unverified.md`.

## Risks
- Narrow phones (320px): the logo is wider than the word was. The flow measures overlap and sideways scroll.
- PNG must not get `; charset=utf-8` on its content type.
- A path such as `/..` used to fold to `/` and serve the page. It is now 404.
