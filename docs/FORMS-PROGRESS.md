# Custom forms: progress

Blockers: none.

## Milestone 1, foundation (lead): done

The schema module and its mirror, the two collections with their indexes, Rob's route (`/api/admin/forms`), the four door
actions, the task sync both ways (route and lead PATCH), the portal change row, the due reminder in the reminders cron, the
backup, `src/lib/formsApi.js`, `scripts/forms-test.mjs` (88 checks), docs/FORMS-CONTRACT.md. Gates: forms-test 88, routing-test
163, security-test 1306, lint, portal-test 289, client-app-test 91, tasks-test 80, pipeline-test, email-safety 64, caller 108,
gcal 147, next-action 209.

## Milestone 2, the four builders: done

Before the fan out the lead also wired every shared file (AdminApp sections, backTree and back-test checks, Home's Requests
row, the record's Forms section, the client app's /forms/:id, Home and Project mount points, /preview/forms/:id, two icons)
with stub components, and wrote scripts/audit-forms-fixtures.mjs into the audit mocks, so each subagent touches only its own
files. A builder (CRM), B requests (CRM), C client app, D tests and guards, each in its own worktree (.claude/worktrees/).
Docs drafted early: ARCHITECTURE "Custom forms", PORTAL-DESIGN "Forms", the CLAUDE.md rule and scripts.
Merged: A 12bec4b, C d272feb, D 13c1547, B ce019c0 (decisions 17 to 26).

## Milestone 3, integrate: running

All four merged cleanly; the gate list is running against the rebuilt preview.
## Milestone 4, independent review: not started
## Milestone 5, docs and ship: not started
