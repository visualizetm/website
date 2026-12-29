# Portal builder: progress

A new session reads this first and continues from the last finished milestone. Decisions are in
docs/PORTAL-BUILDER-DECISIONS.md.

## Milestone 1: blocks and layout (done)

- src/shared/portalBlocks.js, mirrored byte for byte in api/_lib/portalBlocks.js: the block types (Your blocks, Live blocks),
  the button actions, `sanitizeBlock`, `sanitizeLayout` (the one door for Rob's writes), `sanitizeLook`, `sanitizeMain`,
  `sanitizeTemplates`, `defaultLayout(lead)` (today's four tabs as card blocks), `defaultMain()`, `layoutOf`, `lookOf`.
- `share` on a checklist item in src/shared/taskRules.js and api/_lib/taskRules.js (one of my tasks shown read only).
- scripts/portal-blocks-test.mjs: 95 checks (the mirror, every cap, safeUrl and the cloud, unknown types and actions dropped,
  defaultLayout equal to today's tabs for each template, the share flag on both sides).
- Before: tasks-test 80, portal-app-test 84. After: the same, plus portal-blocks-test 95.

## Milestone 2: the account and the doors (done)

- api/_lib/portalAccount.js: `accountLead` (the one way `biz` resolves), `shownBusinesses`, `needsOf` (its order is `orderNeeds`
  in api/_lib/portalNeeds.js since portal next, where `sortNeeds` was),
  `tasksOf`, `projectsOf`, `holdsClientItem`, `clientTick`, `blockData`, `accountRead`, `portalBuilder` (Rob's ops).
- api/_routes/portal-public.js: `portalAnswer` (Main portal, a business, or today's read), every action on the resolved lead,
  `task_done`; client-app.js preview takes `?biz=`; app-public.js refuses a linked lead's token; notify.js follows homeId.
- call-leads.js: `action: 'portal'` ops and GET `?portalTemplates=1`; the portal merge carries the builder's fields.
- Tests: portal-test 289 to 322 (pb- guards), security-test section 4g, portal-builder-guard-proof 27 cuts.

## Milestone 3: Sharon's app (done)

- src/clientapp/portal/blocks.jsx: `Blocks` (heading, text, button, picture, divider, card, form, tasks, projects, needs,
  businesses), `MainHead`, `BizHead`, `layoutTabs`. PortalApp reads `data.main.layout` or `data.layout`, routes `/t/:id`, draws
  the bar, All businesses and the tab bar only with 2 or more tabs. ClientApp routes `/b/:biz/*` to a BusinessApp.
- The pay sheet: the amount at 34px, Pay with card or Apple Pay, Zelle, Cash App and Venmo rows, the mark it paid line.
- safeNext, the preview, adminPaths and backTree learn the new paths. audit-screens: mkt-portal-main, mkt-portal-main-pay,
  mkt-portal-biz, mkt-portal-biz-money, mkt-portal-biz-default, mkt-app-preview-main, mkt-app-preview-biz.
- Tests: back-test 250 (pure), forms-link-lib-test 51, portal-test 322, portal-app-test 84.

## Milestone 4: Rob's builder (done)

- src/pages/AdminPortalBuilder.jsx at /clients/:id/portal (a sub screen of the record; backTree and back-test 251) over the
  pure src/lib/portalBuilder.js: the portals list, Editing, Tabs (n of 4), Blocks (move, edit sheet, Add a block grid with
  Your blocks, Live blocks and Your templates), Business details or Header text, Add a business, Save as a template, Reset to
  default, autosave with the SaveChip, the preview iframe beside it on a computer and a Preview sheet on a phone.
- The record's Portal card gains Edit portal; the task sheet gains Show it to them (`share`); formSendLink knows a linked lead.
- audit-screens: portal-builder-main, -biz, -add, -block, -details, -addbiz; layout-audit's portal block.
- Tests: portal-blocks-test 127 (the builder's pure half), forms-link-lib-test 56, back-test 251.

## Milestone 5: proof and docs (done)

- scripts/portal-builder-ui-test.mjs: 100 checks at 390 and 1280 (both sides, the previews); the fixtures' account is
  stateful (acctRead, acctTick). Screens in reports/portal-builder-shots/.
- Docs: PORTAL-DESIGN.md "The builder", ARCHITECTURE.md "Portal builder", the CLAUDE.md standing rule and script lines.
- Five guard proof anchors moved with the code (decision 41). Report: reports/PORTAL-BUILDER-REPORT.md.

The job is done. Next: Rob signs in once on his iPhone as Sharon's preview and walks the four phone checks in the report.
