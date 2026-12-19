# Portal Asks: progress

Read docs/PORTAL-ASKS-DECISIONS.md first (the contracts). Newest entry last.

- 01:35 UTC Dec 19. Preflight on 942b95d: npm ci, lint green, build green (prerender and sitemap skip without network, as
  before). Nothing red on main.
- 01:40 Contracts written (docs/PORTAL-ASKS-DECISIONS.md). Starting the agents A to D; the lead builds the server half.
- 01:46 Server half in (lead): formFields kind ask, heading type, answeredCount, trucking template (mirror copied);
  taskRules addedBy (mirror); portalBlocks hideRob (mirror); portalModules stage line and at, review google and
  delivered (mirror); portal-public task_add, pfsave 240, resend, ?view=tasks; forms lib sent, Home list, resend;
  forms route ?a=ask, ?a=responses, seen by responseId; projects stageNotes; client-app view=tasks. portal-test,
  portal-blocks, client-app, form-share, tasks green; forms-test red only on the three counts D updates (decision 5).
  security-test: 3 Calendly checks red on main too (decision 13).
- 01:53 Agents A to D back (about 12 minutes). Copy keys from A, B and C pasted into src/shared/copy.js; PortalApp carries
  tasksState (A's request); task_add refuses a title that is not a string (D's request); audit fixtures answer
  ?view=tasks, task_add, ?a=responses, ?a=ask and seen by response, with an open ask, the trucking form half done and a
  delivered review card; audit-screens entries for Responses, Your tasks, Add a task, the trucking form, a stage open and
  the rail. Lint and build green.
- 02:05 Handler tests green: forms-test 195, portal-test 379, portal-app-test 105, tasks-test 80, portal-blocks 156,
  form-share 73, client-app 91, back-test 253, portal-crm, meetings, css-orphans 0, hex 78. security-test only the 3
  Calendly checks (decision 13). Browser: forms-ui 134, responses-ui 78, portal-desk 93, sharon-walk 67 after four fixes
  (decisions 14 to 17).
- 02:15 Six milestone commits on the branch (2c8892f, a27eda9, 5860e9e, 2da894e, 1e3a7d4, 368c8b5); main held for the gate.
  Reviewer E's findings fixed or refuted (decision 20); forms-guard-proof 34 of 34.
- 02:21 Container restart lost the first preship:full run. preship:full's layout audit takes about 16 minutes a width,
  past its own 50 minute limit, so the gate ran as `npm run preship` (390 and 1280) with 320, 430 and 768 as three
  parallel layout audits and a11y split by theme (same coverage).
- 03:15 Gate: preship pass except caller-test's 3 Calendly checks (decision 21); layout clean at all five widths;
  scene clean; a11y dark 0 and light 0 (one 0px contrast node on Docs under load, clean twice alone); site-regression 18;
  pipeline 146; regression 2 pre-existing (decision 24). The feel audit found the Responses skeleton off (decision 22),
  fixed. M3 and M4 do not build alone (decision 23).
- 03:28 Responses skeleton fixed (d541920). portal-guard-proof 159 of 159. preship (390, 1280) red only on caller-test's 3
  Calendly checks. The full feel audit hit its 40 minute limit under load at 234 rows a theme; against main's run the one
  new gap is back-dashboard's CLS (decision 25, open). Screens in reports/portal-asks-shots/ (82).
- 03:31 Follow up started: the two open bugs, the feel audit, regression 25a and 25c.
- 04:05 back-dashboard CLS fixed at its cause, Home's Next up (decision 26): 0.035 in 30 of 30. The Responses detail fits
  at 390 (decision 27); Responses feel 16 states ok in both themes and motions; responses-ui 78, home-nextup, next-action,
  lint, hex 78, a11y on Responses and Home clean. Regression 25a and 25c identical on 942b95d and main (decision 28).
  Both feel audits restarted detached on the final build (dark, light; motion both; 40 minutes each).
- 04:39 Feel audit, two detached runs on 5d67d39's build (AUDIT_MOTION=both, 40 minutes each, side by side): dark and
  light each stopped at the limit (exit 124) at 232 rows, all of 390 normal (225) and the first 7 of 1280 normal;
  reduce motion not reached. 33 gaps in each, the same list in both themes, every one also on main 942b95d (checked
  state by state: main's run and AUDIT_ONLY reruns of docs-client, drafts, planner-sheet, room-lead, compose,
  notifications-page). Gone since the first run: back-dashboard cls, both Responses states, Collected cls, Call Room's
  list fit. The 390 layout audit is clean again on the final build.
