# Portal revamp 2: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 1. Tokens and styles (card, header arrow, segmented control, segmented progress, big money, rows, empty line) | done | 676d95e |
| 2. Business switcher (menu, sheet, rail) and the new side menu | done | 194a42f |
| 3. Page frame and Home grid (grid spans from block type) | done | 4be6b89 |
| 4. Project, Money and Files | done | de0d2cb |
| 5. Tests, guard proof, sharon-walk, reviewer pass | done | 9d651eb |
| 6. The gate, docs | done; two fixes the gate found (d2caa6e, 80ba6ee) | 7ea6b7b |

## Where things live

- Shared pieces: `src/clientapp/portal/parts.jsx` (CardArrow, Tile, SegBar, BigMoney, EmptyLine, Section's `open`).
- Pure helpers: `src/lib/portalApp.js` (PAGE_LINES, homeLine, crumbOf, needsCountOf, splitMoney, blockSpan, dayWords, dueWords).
- Styles: `portal.styles.js` (the base and the dashboard block), `switcher.styles.js` (switcher, side menu, page frame),
  `home.styles.js` (the Home grid), `pages.styles.js` (Project, Money, Files).
- The switcher: `src/clientapp/portal/Switcher.jsx` (`data-switcher` button, menu, plain; `data-biz` items).
- The side menu: `src/clientapp/portal/Side.jsx` (switcher row and toggle, pages, Needs you rows, From Rob, You, Message Rob).

## The gate

Lint 0, hex 78, orphans 0, security pass, portal-test 379, portal-app-test 105, portal-blocks-test 182, the switcher test 86
(390 and 1440), desk 163, builder 140, tasks 173, forms 134, form share 129, sharon-walk 150, client app 136, the switcher
proof 2 of 2. layout-audit clean at every width; scene-audit Home and Projects clean, normal and reduced; preship passed.
a11y: critical 0 and serious 0; it found two moderate items new with the frame (the page head outside main, the side note a
second From Rob region), fixed in d2caa6e, after which the marketing and app rows show 0 of any impact. chrome 210 states,
gesture 21 steps, empty 25 screens, 0 failures. regression failed 25a and 25c on a list that predates this job (Requests,
decision 72); fixed in 80ba6ee, 118 steps, 0 failures. feel-audit (both themes, both motions, 1824 rows): exit 1 on 368
gaps, as every recent job logs; all 112 client app rows are ok and every gap is on a CRM screen whose files this job never
changed (it touched nothing under src/pages or src/components; decision 73).

## Next

On Rob's iPhone: the switcher sheet, the rail remembered across launches, Sharon's real data. Then the search box (decision
log, a follow-up) and Project's two filled buttons.
