# Portal revamp 2: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 1. Tokens and styles (card, header arrow, segmented control, segmented progress, big money, rows, empty line) | done | 676d95e |
| 2. Business switcher (menu, sheet, rail) and the new side menu | done | 194a42f |
| 3. Page frame and Home grid (grid spans from block type) | done | 4be6b89 |
| 4. Project, Money and Files | done | de0d2cb |
| 5. Tests, guard proof, sharon-walk, reviewer pass | in progress | |
| 6. The gate, docs | not started | |

## Where things live

- Shared pieces: `src/clientapp/portal/parts.jsx` (CardArrow, Tile, SegBar, BigMoney, EmptyLine, Section's `open`).
- Pure helpers: `src/lib/portalApp.js` (PAGE_LINES, homeLine, crumbOf, needsCountOf, splitMoney, GRID_COLS, blockSpan).
- Styles: `portal.styles.js` (the base and the dashboard block), `switcher.styles.js` (switcher, side menu, page frame),
  `home.styles.js` (the Home grid), `pages.styles.js` (Project, Money, Files).
- The switcher: `src/clientapp/portal/Switcher.jsx` (`data-switcher` button, menu, plain; `data-biz` items).
- The side menu: `src/clientapp/portal/Side.jsx` (switcher row and toggle, pages, Needs you rows, From Rob, You, Message Rob).

## Next

M5: run scripts/portal-switcher-test.mjs, write its guard proof, move portal-desk-test, sharon-walk, portal-builder-ui-test
and the audit screens to the new navigation with the same strength (each change logged), then the reviewer pass.
