# Custom forms: progress

Blockers: none.

## Milestone 1, foundation (lead): done

The schema module and its mirror, the two collections with their indexes, Rob's route (`/api/admin/forms`), the four door
actions, the task sync both ways (route and lead PATCH), the portal change row, the due reminder in the reminders cron, the
backup, `src/lib/formsApi.js`, `scripts/forms-test.mjs` (88 checks), docs/FORMS-CONTRACT.md. Gates: forms-test 88, routing-test
163, security-test 1306, lint, portal-test 289, client-app-test 91, tasks-test 80, pipeline-test, email-safety 64, caller 108,
gcal 147, next-action 209.

## Milestone 2, the four builders: next

A builder (CRM), B requests (CRM), C client app, D tests and guards, each in its own worktree on the contract.

## Milestone 3, integrate: not started
## Milestone 4, independent review: not started
## Milestone 5, docs and ship: not started
