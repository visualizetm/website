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

## Milestone 3, integrate: done

All four merged cleanly. Fixes found by the gates: the Requests empty states moved into copy.js with one action each and both
doors joined empty-audit; a multiple choice option is its whole 44px row (layout-audit at every width). Gates on the final
build: forms-test 102, forms-ui-test 100, forms-guard-proof 19 of 19, tasks 80, next-action 209 in New York and UTC, portal
289, portal-guard-proof 156, client-app 91, client-app-guard-proof 18, client-app-ui 112, email-safety 64, security 1306,
back 245, routing 164, less-clutter 79, form-prompt 64, portal-app 84, hex 78, css-orphans 0, a11y both themes 994 rows with 0
violations, layout 1730 views on the build before the radio fix and the marketing block's 480 after it, chrome 198, empty 24,
gesture 21, lint, build, preship.

## Milestone 4, independent review: done

A fresh subagent given only the feature, the contract and the diff found 10 misses; each is fixed (decision 27) and no audit
was loosened, skipped or rewritten to pass.

## Milestone 5, docs and ship: done

ARCHITECTURE "Custom forms", PORTAL-DESIGN "Forms", the CLAUDE.md standing rule and the forms scripts; merged to main.

# Forms link fix: progress

Blockers: none.

## Milestone 1, failing tests: done

`scripts/forms-link-test.mjs` reproduces the three faults with fixtures at 390 and 1280 (Lead Business 12 signed in opening
Lead Business 11's form; a signed out visit to a form; a client with no code). On the build before the fix: 25 passed, 26
failed, every failure one of the three faults (the closed card on a wrong account with no way out, Home after the code, the
plain form link to a client who cannot sign in). The allowlist checks pass on that build only because it ignores `next`
entirely; they stay as guards for the fix.

## Milestone 2, the path survives sign in and a 401: done

src/clientapp/nextPath.js and ClientApp (decision 29). forms-link-test: the signed out visit and the 401 mid form both land
back on the form; forms-link-lib-test 42; client-app-ui-test 112 of 112.

## Milestone 3, the wrong account screen: done

The door's 409 for the client's own closed form, the fixture mirror and FM12d, the elsewhere card with Back to Home and Not you? Sign
out, the empty button on the closed card fixed (decisions 30 to 32). forms-test 105; forms-link-test 43 of 51 (the rest is
milestone 4); a11y on every client forms screen at 390, 768 and 1280: 30 rows, 0 violations.

## Milestone 4, a client with no code gets in: done

Option 1 (decision 33). forms-link-test 51 of 51 at 390 and 1280; forms-link-lib-test 51 (the allowlist and formSendLink).

## Milestone 5, the sent stamp, Back, guards and docs: done

Text it's stamp leaves inside the tap with keepalive, the Send sheet saves on open (decision 34); Back on a deep link
asserted (35); forms-guard-proof 29 of 29 with the ten new cuts (36). Gates: forms-link-test 55 of 55 at 390 and 1280,
forms-link-lib-test 51, forms-test 105, forms-ui-test 100, client-app-ui-test 112, client-app 91, portal 289, portal-app 84,
form-prompt 64, tasks 80, routing 164, back 245, less-clutter 79, security 1306, hex 78, css-orphans 0, lint, a11y on the
client forms screens at 390, 768 and 1280 (30 rows, 0 violations). Screens: reports/forms-shots/forms-{wrong-account,
closed,send-no-code}-{390,1280}.png.
