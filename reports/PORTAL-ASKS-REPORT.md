# Portal asks report

Asks, autosaving forms, client tasks, the review ask, live progress, the side menu rail and the Responses page.
Contracts and every decision: docs/PORTAL-ASKS-DECISIONS.md; the timeline: docs/PORTAL-ASKS-PROGRESS.md.

Commits (2026-12-19): 2c8892f M1 autosave, Send changes, trucking template, server half; a27eda9 M2 asks on Home;
5860e9e M3 tasks; 2da894e M4 review ask, progress, rail; 1e3a7d4 M5 Responses; 368c8b5 M6 docs; d541920 the Responses
skeleton; then this report. M3 and M4 do not build alone (decision 23); the tip builds.

Gates: lint, build, hex 78, css-orphans 0, routing 165, gcal 147, gesture 21, chrome 206, empty 24, docs editor and flow,
layout clean at 320, 390, 430, 768 and 1280, scene clean, a11y 0 serious in both themes, site-regression 18, pipeline 146.
Red, pre-existing on main 942b95d: caller-test and security-test's 3 Calendly checks each; regression 25a and 25c (the
Requests row, decision 24). Feel: the Responses gaps fixed (decision 22); open: the Responses detail fit at 390 and
back-dashboard's CLS 0.118 against main's 0.035 (decision 25).

Tests: forms-test 195, portal-test 379, portal-app-test 105, tasks-test 80, portal-blocks 156, form-share 73, client-app 91,
back-test 253 and 325, forms-ui 134, forms-link 55, responses-ui 78 (new), portal-desk 93, sharon-walk 69, portal-builder-ui
130, client-app-ui 112, form-share-ui 125. Guard proofs: portal-asks 6 of 6 (new), forms 34 of 34, portal 159 of 159,
portal-builder 27, form-share 28, client-app 18.

Screens: reports/portal-asks-shots/ (390 and 1280, the portal at 390 to 1440).
