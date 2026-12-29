# Client portal, next: where the job is

A new session picks up from here. Read docs/PORTAL-NEXT-PROMPT.md (the job), docs/PORTAL-NEXT-BRIEF.md (the rules every agent gets), docs/portal-approved/SPEC.md (the design's behavior), docs/PORTAL-NEXT-DECISIONS.md (every call made and the map), then this. Work is on the branch portal-next; nothing goes to main until milestone 8 passes.

| Milestone | State | Where |
|---|---|---|
| 0 Baseline | design folder in, map and UX rules written, today's scoreboard in docs/perf/portal-score-today.json | 7cbdd7c, 313d837 |
| 1 Foundations | the font, the text size scale, the one Needs you order, the greeting and the Home picker are in; the match tool is built and checked | a4b6e23 |
| 2 The doors | done: the planner takes a business, one needs list, the tour action, every link and push address; each part checked by a second agent | 65811dd |
| 3 Posts in the portal | done: 143 browser checks, every Posts picture matches, a second agent tried to break it and fixed eleven things | e264d80 |
| 4 Home and what opens over it | merged; every picture matches but one failed card, which milestone 6 builds; fresh reviewers found 36 faults over milestones 2 to 5 and all but the six lines below are fixed | c42aed4 |
| 5 Project, Money, Files, You, Alerts | merged; every picture matches but You, which waits for the walkthrough's row | 3c40885 |
| 6 Opening the app | the bundle cuts are in; one wait, the kept frame and the welcome are being built from docs/PORTAL-NEXT-PLAN-OPENING.md | 245e2f6 |
| 7 The walkthrough | the practice layer, its server read and Rob's side are in; the screens are wired after 6 (docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md) | 7ad9129 |
| 8 The computer, the match, the gate, the merge | not started | |

## Six lines that wait for milestone 6 (PortalApp.jsx and ClientApp.jsx are being rebuilt there)

1. Sign out keeps only a form for the next sign in, not You (`signedOut` in ClientApp.jsx).
2. `go(path, { replace })` keeps the in app mark, so Back from a Done screen's next thing returns to where they came from.
3. Walking into a business by hand clears the "from All businesses" mark (`memo('home').delete('from')`).
4. A business Rob hid while it is open says it is not showing right now, with Back to Home, in place of "This link expired".
5. A 401 keeps what they typed: `forget(['typed'])` in the two sign in again paths, ONLY after `me` carries something unique to the account and `loadMe` compares it.
6. All businesses shows Rob's own line under the greeting when he typed one (`data.account.intro`), else the count.

## How to measure

- `node scripts/portal-serve.mjs --dist <dist> --api <api>` runs the real handlers over a sample database, with sign in links for damian, sharon, everything and rob.
- `npx vite build && node scripts/portal-match.mjs [--only 3a,4b] [--milestone 4]` compares the built screens with the approved ones (about 90 seconds for all 93).
- `node scripts/portal-score.mjs` is the scoreboard (about 13 minutes, run it alone). Today's build for the before column is commit 166af45 in its own worktree with its own dist and api.

## Found on the way, not part of this job

- The Barlow Condensed font files have the same fault Inter had: hardly any plain letters in them.
- src/shell/bootFrame.js:19 splits the token text wrongly, so the CRM's loading frame is dark in the light theme.
- 26 places read `var(--v-text-1)`, which is defined nowhere.
- email-test's check "the reminders cron runs the rules" reads the real clock and fails between about 7 PM and midnight New York, on main as well. Run it in the day.
