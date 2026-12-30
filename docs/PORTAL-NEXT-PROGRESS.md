# Client portal, next: where the job is

A new session picks up from here. Read docs/PORTAL-NEXT-PROMPT.md (the job), docs/PORTAL-NEXT-BRIEF.md (the rules every agent gets), docs/portal-approved/SPEC.md (the design's behavior), docs/PORTAL-NEXT-DECISIONS.md (every call made and the map), then this. The work was done on the branch portal-next and is on main since milestone 8 passed.

| Milestone | State | Where |
|---|---|---|
| 0 Baseline | design folder in, map and UX rules written, today's scoreboard in docs/perf/portal-score-today.json | 7cbdd7c, 313d837 |
| 1 Foundations | the font, the text size scale, the one Needs you order, the greeting and the Home picker are in; the match tool is built and checked | a4b6e23 |
| 2 The doors | done: the planner takes a business, one needs list, the tour action, every link and push address; each part checked by a second agent | 65811dd |
| 3 Posts in the portal | done: 143 browser checks, every Posts picture matches, a second agent tried to break it and fixed eleven things | e264d80 |
| 4 Home and what opens over it | merged; every picture matches but one failed card, which milestone 6 builds; fresh reviewers found 36 faults over milestones 2 to 5 and all but the six lines below are fixed | c42aed4 |
| 5 Project, Money, Files, You, Alerts | merged; every picture matches but You, which waits for the walkthrough's row | 3c40885 |
| 6 Opening the app | done: one wait, the kept frame, skeletons, failures, the welcome and the first time screen; Home on the slow phone waits for less code and no hidden letters | fa12eb9, 78ad2bc, ef9b706 |
| 7 The walkthrough | done: the practice layer, the card, the bar, the steps and Rob's side; 1,942 browser checks by an agent that did not build it | 3ce93a8 |
| 8 The computer, the match, the gate, the merge | the whole job read against SPEC.md by three fresh reviewers (16 faults, all fixed), nobody reached another client's data; four rounds of new people (20 pages shown for five seconds, Damian and Sharon from their text message), decisions 123 to 162 are what they changed, 163 to 168 what the gate found, the scoreboard at the end and the live check; all 93 pictures match or have a written reason; the whole gate passed (the app is 3fa3b83): preship:full, every audit, every portal, planner, client app, forms and CRM suite and their guard proofs; every scoreboard target met; then merged to main (7630163), live and checked on all three hosts | 8556f37, 68b30f9, 949d6e2, 551c88d, 3fa3b83, 7630163 |

## Next

Next: client logos, docs/CLIENT-LOGO-TILES-PROMPT.md. Its part 1, finishing this job, is done: everything it lists is above, and what is left is only what needs Rob's own phone. Part 2, the logos, starts from the new main.

## How to measure

- `node scripts/portal-serve.mjs --dist <dist> --api <api>` runs the real handlers over a sample database, with sign in links for damian, sharon, everything and rob.
- `npx vite build && node scripts/portal-match.mjs [--only 3a,4b] [--milestone 4]` compares the built screens with the approved ones (about 90 seconds for all 93).
- `node scripts/portal-score.mjs` is the scoreboard (about 13 minutes, run it alone). Today's build for the before column is commit 166af45 in its own worktree with its own dist and api.

## Found on the way, not part of this job

- planner-board-ui-test's check for waiting chips reads this month's calendar with posts dated from today, so it fails on the last two days of a month, on main as well (decision 165).
- The Barlow Condensed font files have the same fault Inter had: hardly any plain letters in them.
- src/shell/bootCss.js:5 splits the token text wrongly, so the CRM's loading frame is dark in the light theme.
- 26 places read `var(--v-text-1)`, which is defined nowhere.
- email-test's check "the reminders cron runs the rules" reads the real clock and fails between about 7 PM and midnight New York, on main as well. Run it in the day.
