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

Next: milestone 2, the account and the doors.
