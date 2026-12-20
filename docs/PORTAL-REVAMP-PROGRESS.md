# Portal revamp 2: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 1. Tokens and styles (card, header arrow, segmented control, segmented progress, big money, rows, empty line) | done | 676d95e |
| 2. Business switcher (menu, sheet, rail) and the new side menu | done | 194a42f |
| 3. Page frame and Home grid (grid spans from block type) | done | 4be6b89 |
| 4. Project, Money and Files | done | de0d2cb |
| 5. Tests, guard proof, sharon-walk, reviewer pass | done | 9d651eb |
| 6. The gate, docs | docs done (7ea6b7b); gate running | |

## Where things live

- Shared pieces: `src/clientapp/portal/parts.jsx` (CardArrow, Tile, SegBar, BigMoney, EmptyLine, Section's `open`).
- Pure helpers: `src/lib/portalApp.js` (PAGE_LINES, homeLine, crumbOf, needsCountOf, splitMoney, GRID_COLS, blockSpan).
- Styles: `portal.styles.js` (the base and the dashboard block), `switcher.styles.js` (switcher, side menu, page frame),
  `home.styles.js` (the Home grid), `pages.styles.js` (Project, Money, Files).
- The switcher: `src/clientapp/portal/Switcher.jsx` (`data-switcher` button, menu, plain; `data-biz` items).
- The side menu: `src/clientapp/portal/Side.jsx` (switcher row and toggle, pages, Needs you rows, From Rob, You, Message Rob).

## Next

M6: the gate. Lint, hex 78, orphans 0, security, portal-test 379, portal-app-test 105, portal-blocks-test 182, the switcher
test 86, desk 163, builder 140, tasks 173, forms 134, form share 129, sharon-walk 150, client app 136, the switcher proof 2 of 2
and scene-audit Home pass; layout, a11y, feel, chrome, gesture, empty, regression and preship are running detached.
