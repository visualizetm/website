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
