# Portal revamp 2: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 1. Tokens and styles (card, header arrow, segmented control, segmented progress, big money, rows, empty line) | done | (this commit) |
| 2. Business switcher (menu, sheet, rail) and the new side menu | not started | |
| 3. Page frame and Home grid (grid spans from block type) | not started | |
| 4. Project, Money and Files | not started | |
| 5. Tests, guard proof, sharon-walk, reviewer pass | not started | |
| 6. The gate, docs | not started | |

## Where things live

- Shared pieces: `src/clientapp/portal/parts.jsx` (CardArrow, Tile, SegBar, BigMoney, EmptyLine, Section's `open`).
- Pure helpers: `src/lib/portalApp.js` (PAGE_LINES, homeLine, crumbOf, needsCountOf, splitMoney, GRID_COLS, blockSpan).
- Styles: `portal.styles.js` (the base and the dashboard block), `switcher.styles.js` (switcher, side menu, page frame),
  `home.styles.js` (the Home grid), `pages.styles.js` (Project, Money, Files).
