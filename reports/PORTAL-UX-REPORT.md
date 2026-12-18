# Client portal UX fixes (from the Dec 18 audit)

Decisions: docs/PORTAL-UX-DECISIONS.md (1 to 32). Screens: reports/portal-ux-shots/ (390 and 1440: Main, a business Home,
Collected, the share PIN page, the sent page, the done page).

## Commits (Dec 18, 2026)

The four milestones went in as one code commit (decision 10: they share Home.jsx, blocks.jsx and the styles, and the
tests for one milestone assert the next), then this report and the screens.

## Fixes

1. Bottom clearance: `--pa-clear` (tab bar 64 + 22 + 16 + the safe area) under every client app scroll column; the new
   layout-audit check finds the last focusable at least 16px above the pill and Message Rob at 320, 390 and 430.
2. One primary: Message Rob only in the sidebar on a computer, Main's Book a call block gone, Join and every primary on
   the business colour through brandPrimary's fallback; the audit counts at most one filled primary at 390 and 1024 up.
3. The call card follows the clock: `callCardState(meeting, now)` (Add to calendar early, Join from 10 before to 60
   after, Need another time? Message me, the kind and length line, the zone only outside New York, after Needs you on a
   phone's Main within 7 days); call-card-test runs in New York and UTC.
4. Needs you in actions: Fill in, Pay the $n deposit, Approve, Join the call; Start · n min, Pay $n, Review; `estimateMin`
   on forms through formFields.js and its mirror, set in the builder's Takes about chips.
5. The share card: Team link middle truncated with Copy, the PIN hidden, one primary Text it to my team, Copy link and PIN
   secondary, New PIN a text button behind its confirm.
6. The share page: the collecting sentence with the minutes, the PIN lines naming the sender, Sent. Thank you. with Add
   another and I'm done.
7. Titles, logos, chevrons: one H1 on a computer, logos in badges through safeHref, chevrons and a pressed state on
   business cards, the avatar is You.
8. Zelle's Copy amount and note line; Steps' current name at 17/600 over Step n of m at 13.
9. Reduce motion: the kit's Stagger never starts an entrance under Reduce motion (decision 31).

## Counts, before and after

portal-test 327 to 327, portal-blocks-test 154 to 156, portal-app-test 84 to 86, form-share-test 72 to 73, guard proof
28 of 28, call-card-test new (30 in each zone), portal-desk-test 80 to 80, portal-builder-ui-test 130 to 130,
form-share-ui-test 123 to 125, sharon-walk 33 to 33, forms-ui-test pass, layout portalux clean at 320 to 1440, the
marketing layout clean at 320 to 1440, a11y 0 serious or critical, feel 0 gaps, hex 78 to 78.

## Real iPhone needs

The bottom safe area under the pill, the PIN keyboard on the share page, Text it to my team opening Messages, and the
return from Apple Pay to the pay sheet.
