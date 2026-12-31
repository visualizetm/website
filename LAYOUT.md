# Admin layout system

One layout system for every admin surface (Next up, Submissions, Orders,
Call Console, Settings, detail views, modals, forms). It exists so three bug
classes are impossible by construction:

1. **Horizontal overflow**: nothing can be wider than the viewport.
2. **Pinned bars covering content**: pinned bars are in normal flow, so the
   last list item is always reachable.
3. **Edge/notch crowding**: safe-area insets are handled once, centrally.

## The rule for every new page

> Every page renders inside **PageShell + ScrollArea**; every pinned bottom
> bar is a **StickyFooterBar**; list rows/cards carry **`.lay-card`**.
> Never hand-roll width, gutter padding, safe-area insets, or "padding-bottom
> to clear the bar": read the tokens instead.

## Primitives: `src/ui/` (PageShell.jsx, ScrollArea.jsx, StickyFooterBar.jsx)

| Primitive | Class | What it owns |
|---|---|---|
| `<PageShell>` | `.lay-shell` | Full-height flex column, `min-width/height: 0`, hosts scroll + bars |
| `<ScrollArea>` | `.lay-scroll` | The only scroll container. Gutter padding (safe-area aware), `overflow-x: clip`, `overscroll-behavior: contain`. Children center via `.lay-content` / `.lay-content--wide` (pass `bare` to skip) |
| `<StickyFooterBar>` | `.lay-footbar` | Pinned bottom actions. **In flow** (a sibling below the ScrollArea: structurally cannot cover rows), solid opaque `--lay-bar-bg`, safe-area bottom padding |
| row/card contract | `.lay-card` | `width/max-width: 100%`, `min-width: 0` on itself and children; titles truncate one-line via `.lay-truncate` (the site-wide list treatment; long headings *wrap* instead: global `overflow-wrap: break-word` on `body`) |
| overlay contract | `.lay-overlay` | Fixed inset overlay with safe-area padding; the kit Sheet and Modal own their own box sizing (`.lay-modal-box` was removed in Prompt 13 as unused) |

Since Prompt 3 the three primitives live in `src/ui/` and are imported from
`'../ui'` like every other kit component (`import { PageShell, ScrollArea,
StickyFooterBar } from '../ui'`). Their classes (`.lay-shell`, `.lay-scroll`,
`.lay-footbar`, `.lay-card`, `.lay-overlay`) and behavior are unchanged; their
CSS now reads `--v-` tokens only. Per-page knobs are `--v-stack-gap` (vertical
rhythm inside `.lay-content`) and `--v-scroll-extra` (extra bottom scroll
padding), set on a page class. The kit's own layout helpers (Stack, Row, Grid,
Section, Divider) are documented in `docs/COMPONENTS.md`; overlays (Sheet,
Modal) portal into `.lay-root` so they inherit the tokens and honor the
overlay contract.

## Tokens: defined once on `.lay-root`

The token block lives in `src/ui/tokens.js` and is injected through
`uiStyles` from `src/ui/index.js`. Since Prompt 2 the layout tokens are aliases of the `--v-` design tokens
(`docs/TOKENS.md`): `--lay-gutter` → `--v-gutter`, `--lay-tabbar-h` →
`--v-tabbar-h`, `--lay-rail-w` → `--v-sidebar-rail-w`, `--lay-bar-bg` →
`--v-bar`, `--lay-border` → `--v-border`. New code reads the `--v-` names
directly; the `--lay-` names stay until every screen has migrated. The
primitives themselves are unchanged: every page still renders inside
PageShell + ScrollArea, pinned bars are StickyFooterBar, rows carry `.lay-card`.

```
--v-gutter          clamp(16px, 3vw, 24px)   horizontal page padding   (alias --lay-gutter)
--v-gutter-l/-r     gutter, floored by safe-area left/right              (alias --lay-gutter-l/-r)
--v-inset-top/-bottom  env(safe-area-inset-*)                            (alias --lay-safe-top/-bottom)
--v-content-w       760px    detail / list content width                 (alias --lay-content-w)
--v-content-w-wide  900px    list, board and dashboard pages; 1400px from 1024px up (alias --lay-content-w-wide)
--v-content-w-form  900px    wide forms and reading views, the same at every width (ScrollArea wide="form")
--v-quick-w         384px    the quick look beside a list (QuickLook, .v-split)
--v-tabbar-h        58px     mobile bottom tab bar                       (alias --lay-tabbar-h)
--v-panel-w         324px    desktop contextual panel                    (alias --lay-panel-w)
--v-sidebar-rail-w  68px     desktop icon rail                           (alias --lay-rail-w)
--v-bar             #0a0a0a  pinned-bar surface (solid, never transparent) (alias --lay-bar-bg)
--v-stack-gap       per-page vertical rhythm inside .lay-content
--v-scroll-extra    extra bottom scroll padding if an overlay is unavoidable
```

Change a number here and every page follows. `.lay-root` sits on the app
shells (`.aa-app`, `.cc-page`).

## Boot and page transitions (Prompt 14)

The first paint of the admin is the shell frame in skeleton: index.html's
pre-paint script reads the theme, motion, and signed in hint from
localStorage and the parser paints `src/shell/bootFrame.js` (injected at
build time) with the same geometry as the shell (sidebar 240 or 68, top bar
60, tab bar 58). React renders the identical frame while the session check
runs, so nothing flashes. Route changes keep the shell mounted; AppShell keys
the content region by nav id and PageShell's `.lay-view` rule crossfades it
over `--v-dur-base`. That is the only page level transition.

## Global guards: `src/index.css`

- `html, body, #root { width: 100%; max-width: 100%; }`, `body { overflow-x:
  hidden; overflow-wrap: break-word; }`: a long unbroken business name can
  never force page width. These are the safety net, not the fix; the fix is
  the primitives above.
- `box-sizing: border-box` on everything; `img/svg/video/canvas/iframe { max-width: 100% }`.
- `viewport-fit=cover` is set in `index.html` so `env(safe-area-inset-*)` works.

## Known intentional exceptions

- `.li-tablewrap` (spreadsheet import preview) scrolls horizontally **inside
  its own container**: the container itself still fits the viewport.
- The session view's desktop rail/side columns (`248px` / `320px`) are local
  to `.cs-wrap`'s grid in `AdminCalls.jsx`.
- The legacy print dashboard was retired in Prompt 13; every admin screen is
  now covered by the audit.

## Regression check: run after touching layout

```bash
npm run build
npx vite preview --port 4330 &
node scripts/layout-audit.mjs   # walks every admin route at 320/390/430/768/1280
```

It loads hostile fixtures (80-char slash-joined names, unbroken 88-char
strings, giant emails) through mocked APIs and fails if any element extends
past the viewport, any page can scroll sideways, or any interactive element
measures under 44 by 44 (text links inside prose are the one exemption;
inputs measure by their field shell, checkboxes and toggles by their row).
It also fails on either half of the overlay contract. With no dialog, sheet
or modal mounted, nothing covering more than half the viewport may have a
non-transparent background and a z-index above the content. With one
mounted, that dialog's surface (the panel, the sheet, the modal, the
viewer, never its backdrop) must have a non-zero box, at least 90 percent
of itself inside the viewport, and be what elementFromPoint returns at its
own centre; another dialog surface on top of it is allowed, because the
expanded image opens over the detail panel. A backdrop with no dialog and a
dialog behind its own backdrop look the same to somebody holding the phone:
the screen dims and nothing opens.

A dialog is only ever placed against the screen if nothing between it and
the root carries a transform, a filter or a containment, so the client
planner's layers portal to the body the way the kit's Sheet, Modal, Toast
and Popover do (src/ui/portal.js), and `.page-fade` fills backwards rather
than forwards so a finished entrance leaves no transform on `main`.

The marketing site's boot splash is the one allowance on the first half of
the rule, and only on its own terms: only on a marketing route, never on
`/planner/:token` or `/review`, which have their own in-flow placeholder
(`ClientBoot` in `src/App.jsx`), and only for the first three seconds after
navigation started. A splash still in the document after that has stopped
being a splash and become a scrim.

`AUDIT_ONLY=a11y` adds the 200 percent zoom pass (a viewport of half the
CSS pixels at twice the device scale, which is what browser zoom does) and
the WCAG text spacing overrides on Next up, Leads, and the call room.
Zero offenders is the bar. Intended horizontal scrollers are listed in
HSCROLL_OK; the calendar strip, week, and month are there because they keep
44px columns and scroll on the narrowest phones instead of shrinking targets.
Covered views: dashboard, submissions list + detail, orders, settings, the
design system page with its Sheet and Modal open, call console session
builder + session, the reverse-lookup sheet, the Booked workspace list +
detail, the Leads page list + detail, the Clients page list + detail, and the
mobile More screen (a page, /more).
