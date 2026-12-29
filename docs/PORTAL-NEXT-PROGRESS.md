# Client portal, next: where the job is

A new session picks up from here. Read docs/PORTAL-NEXT-PROMPT.md (the job), docs/PORTAL-NEXT-BRIEF.md (the rules every agent gets), docs/portal-approved/SPEC.md (the design's behavior), docs/PORTAL-NEXT-DECISIONS.md (every call made and the map), then this. Work is on the branch portal-next; nothing goes to main until milestone 8 passes.

| Milestone | State | Where |
|---|---|---|
| 0 Baseline | design folder in, map and UX rules written, today's scoreboard in docs/perf/portal-score-today.json | 7cbdd7c, 313d837 |
| 1 Foundations | the font, the text size scale, the one Needs you order, the greeting and the Home picker are in; the match tool is built and checked | a4b6e23 |
| 2 The doors | done: the planner takes a business, one needs list, the tour action, every link and push address; each part checked by a second agent | 65811dd |
| 3 Posts in the portal | the shell and Posts are merged; the browser pass and portal-posts-ui-test are being done | 0e33b88 |
| 4 Home and what opens over it | being built, three pieces at once with milestone 5 | |
| 5 Project, Money, Files, You, Alerts | being built | |
| 6 Opening the app | planned: docs/PORTAL-NEXT-PLAN-OPENING.md. Start once 4 and 5 are merged | |
| 7 The walkthrough | planned: docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md. Start after 6 | |
| 8 The computer, the match, the gate, the merge | not started | |

## How to measure

- `node scripts/portal-serve.mjs --dist <dist> --api <api>` runs the real handlers over a sample database, with sign in links for damian, sharon, everything and rob.
- `npx vite build && node scripts/portal-match.mjs [--only 3a,4b] [--milestone 4]` compares the built screens with the approved ones (about 90 seconds for all 93).
- `node scripts/portal-score.mjs` is the scoreboard (about 13 minutes, run it alone). Today's build for the before column is commit 166af45 in its own worktree with its own dist and api.

## Found on the way, not part of this job

- The Barlow Condensed font files have the same fault Inter had: hardly any plain letters in them.
- src/shell/bootFrame.js:19 splits the token text wrongly, so the CRM's loading frame is dark in the light theme.
- 26 places read `var(--v-text-1)`, which is defined nowhere.
- email-test's check "the reminders cron runs the rules" reads the real clock and fails between about 7 PM and midnight New York, on main as well. Run it in the day.
