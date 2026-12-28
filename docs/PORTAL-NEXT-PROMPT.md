# Client portal: build the approved design, all of it

Run on Opus 5.6, effort xhigh, ultracode on. This replaces `PORTAL-CONTENT-AND-WALKTHROUGH-PROMPT.md` and `PORTAL-WELCOME-AND-SIMPLE-HOME-PROMPT.md`. Neither was run.

One job, from start to finish, with no questions. Decide by the decision rules and log each call in `docs/PORTAL-NEXT-DECISIONS.md`. Keep `docs/PORTAL-NEXT-PROGRESS.md` current after every milestone so a new session can pick up from it. Finish with the report as ONE code block.

## What Rob wants
A portal that feels like a good app made for this client. It greets them, shows the one next thing, and tucks the rest one tap away. The content planner is part of it. A first time walkthrough teaches it by doing, then never comes back. He approved an interactive design of every screen and wants the build to match it exactly. **He wants a jump anyone can see, not a polish pass.** The scoreboard below is how that gets proven.

## FIRST: the design folder
`portal-approved.zip` is attached to this message. Unzip it inside `docs/` so it lands at `docs/portal-approved/`, and commit it before anything else. It holds `SPEC.md` (how everything behaves), 93 pictures at exact size, the new styles, the markup and the behavior.

**If the zip isn't here and the folder isn't in the repo, stop and say so.** Don't build this from memory or from the words in this prompt. That happened on the last revamp. If you have the Artifact tool you can also open the live design, "Client portal, new design": https://claude.ai/artifact/R9gmuXg4sZBJKuiUHyprs8

## READ
All of `docs/portal-approved/SPEC.md`, then `CLAUDE.md`, `docs/PORTAL-DESIGN.md`, `docs/PORTAL-REVAMP-DECISIONS.md`, `docs/PREVIEW-EXACT-DECISIONS.md`, `docs/INLINE-FORMS-DECISIONS.md`, `docs/MOBILE-UI-GUIDE.md`, `docs/SECURITY-AUDIT.md`. Code: `src/clientapp/`, `src/components/planner/`, `src/pages/Planner.jsx`, `src/lib/portalApp.js`, `src/lib/plannerView.js`, `src/shell/backTree.js` (the portal half), `src/shared/portalBlocks.js`, `api/planner.js`, `api/_routes/portal-public.js`, `api/_routes/client-app.js`, `api/_lib/portalAccount.js`, `api/_lib/plannerPush.js`, `api/_lib/portalModules.js`.

## WHERE THINGS STAND (checked on main at 166af45, Dec 28)
- The planner is its own app at `/planner` with its own bars. `/api/planner` takes no `biz`, so a second business could never show its posts. Its pushes look for devices on the business's lead, and devices live on the home lead.
- Home with everything on is 4.2 phone screens, 32 controls and 348 words, and none of the five things that need the client shows without scrolling. A page Rob built is 5.6 screens with 8 tips.
- Opening the app is three waits in a row. A built page with two forms reads `/api/portal` seven times.
- `public/fonts/inter.woff2` has no letters in it except "A", so every host shows the device's font.
- 5 Handy Bros and Abyssinia have planners on. 5 Handy Bros and both of Sharon's businesses use all four layout tabs.
- 10 of 12 functions used. Raw hex count 78.

## HOW TO RUN IT
Agents don't see this prompt. They see what you give them, so every brief names its `SPEC.md` sections, its pictures, the files it owns and the rules at the bottom of this page.

- **One workflow per milestone, never one for the whole job.** Each ends committed and pushed, so a usage limit costs one milestone at most.
- **The shape of each:** readers map the code first (read only). Then up to three builders, each in its own git worktree (link `node_modules`) with its own files. Then a checker that wrote none of it tries to break it against SPEC.md and the pictures. Fix, check again, commit. Aim for 5 to 9 agents.
- **One owner at a time** for `PortalApp.jsx`, `portalApp.js`, `portal.styles.js`, `backTree.js`, `portalBlocks.js` and `copy.js`.
- **One browser suite at a time.** Builders run node tests only. You run the browser ones after merging their work. Long audits run detached with a log and a time limit, and you poll them.
- Agents answer in short lists with file and line. Building and checking stay on Opus 5.6.
- Take the design's own approach before inventing one. For a hard piece (the opening, the practice layer), have two agents plan it separately, then pick the simpler plan.

**Work on a branch, `portal-next`.** Push every milestone there. Real clients use this app, so nothing goes to main until milestone 8 passes. Then merge main in, run the gate again, and merge to main in one go.

**Stuck rule.** If the same failure survives three real attempts, or an audit hangs twice, stop that piece, push what works and give a short report: what is stuck, what you tried, what you need. Rob's usage limits are tight.

## MATCHING THE DESIGN
1. Add two accounts to the audit fixtures with exactly the data in `code/logic.js`: Damian of Northside Detailing, and Sharon with Legacy Therapy and Thomas Trucking. Use the sample pictures in the folder. Pin the clock to Mon, Dec 28, 2026, 5:30 PM New York.
2. Add `scripts/portal-match.mjs`. It opens every screen in the folder at the same size, saves the built one beside the approved one, and measures titles, cards, rows, buttons, the menu and the bars.
3. **It matches when** every part is there in the same order with the same words, positions and sizes are within 4px, and type, color, radius and spacing are the same tokens.
4. A fresh agent looks at each pair and lists what's different. Fix and repeat with a new agent until the list is empty, or each line left has a reason: a fact the server doesn't send, or behavior that had to stay.

## THE SCOREBOARD (measure before milestone 1 and again at the end, same fixtures, 390 wide)

| | Today | Has to be |
|---|---|---|
| Home, everything on | 4.2 screens, 32 controls, 348 words | 1.3 screens, 15 controls, 85 words, or less |
| What needs them, visible without scrolling | No | Yes |
| Filled buttons on a screen | Up to 4 | 1 |
| Tips on a screen | Up to 8 | 1 |
| Taps from open to the pay sheet, or to a message to Rob | Measure | 1 |
| Taps from open to the first post to review, or to their logo file | Measure | 2 |
| Reads when the app opens | Up to 8 | 1 each of `me`, the portal, forms, tasks |
| Usable Home on the perf script's slow phone | Measure | Half of today or less, aiming for 2 seconds |
| Layout shift, any page | Measure | Under 0.05 |
| The portal's first load script | Measure | At most 10% bigger |

Miss one and it isn't done. Fix the build, never the number or the way it's measured.

## MILESTONES (each one a workflow, a commit and a push to `portal-next`)
**0. Baseline.** The design folder in. The scoreboard's "today" column. SPEC 12's map of every card, link and action, with no blank rows. `docs/CLIENT-APP-UX.md`, which every later portal job reads: SPEC 1c to 1e, and these rules. Every screen says where am I, what can I do, where next. Home is status and the next thing. Show a little, open the rest. Keep what's known on screen while the rest loads. Teach by doing.

**1. Foundations.** SPEC 1. The font on every host with `font-test`. The pure functions with tests: the greeting, the one Needs you order, the Home picker. The two fixtures and `portal-match`.

**2. The doors.** SPEC 2 (`biz` on the planner, pushes to the home lead, `safeNext`), SPEC 3 on the server, the `tour` action from SPEC 9. Handler tests and guard proofs.

**3. Posts in the portal.** SPEC 2. One shell, the back tree, every old link.

**4. Home and what opens over it.** SPEC 3, 4 and 5. Then SPEC 7: All businesses and the pages Rob built, with Start open in the builder.

**5. Project, Money, Files, You, Alerts.** SPEC 6.

**6. Opening the app.** SPEC 8. One wait, the kept frame, skeletons, failures, then the welcome on top.

**7. The walkthrough.** SPEC 9 and 11. The practice layer first with its tests, then the card, the bar and the steps, then Rob's side.

**8. The computer, the match and the gate.** SPEC 10. Then:
- The match loop until it's empty, phone and computer.
- **The glance test.** An agent that has seen no code gets one picture per page and answers: where am I, what needs me, what do I tap next. Fix any page it gets wrong and ask a fresh one.
- **The first timer.** An agent that knows nothing drives the built app as Damian, then Sharon, in a browser: get in, finish the walkthrough, pay, approve every post, send one back, add a task, find the logo, message Rob. It reports every moment it hesitated. Fix those and send a new one.
- One reviewer that wrote none of it checks the whole job against SPEC.md, line by line, and tries to reach another client's data.
- The gate: `npm run preship:full`, layout-audit and scene-audit at 320, 390, 430, 768 and 1280, a11y-audit, feel-audit on the changed screens, security-test, back-test, regression, site-regression, perf-landing (the font changes the public site too), and every portal, planner, client app and forms suite and guard proof.
- Merge to main. Check the Vercel deploy is READY and that the live portal, CRM and site load with Inter.

## TESTS TO ADD OR EXTEND
- **portal-app-test:** the greeting at each edge in two time zones, with and without a name. The order: overdue payment against an approval, ties, no dates, the review last. The picker: each fact alone, everything (never over three), nothing.
- **planner-endpoint-test, planner-alerts-test:** `biz` for own, linked and shown, linked and hidden, another account's, and junk. Every write lands on the right business. A linked business's push reaches the home lead with its own path.
- **portal-posts-ui-test (320, 390, 768, 1024, 1440):** one top bar and one menu on every Posts screen, five items fit at 320, every old link lands right, a push opened signed out lands on its post after the code.
- **portal-tour-test, real handlers:** each step saves, an unknown step is 400, finish and skip are final, no `tour` key after, a second device sees none, linked businesses share one, Rob's reset brings it back, preview writes nothing.
- **portal-tour-ui-test (390, 1440):** the whole walkthrough for no planner, one business with four custom tabs, and two businesses. After every practice action, **zero** writes except `tour` and an unchanged database. Approve a real post halfway through and prove it saved. Leave, reload, resume. Finish, sign out and in: it's gone.
- **portal-open-ui-test, pinned clock:** the welcome once per part of the day, never on a push, form link or Back, a tap skips it, a slow read still slides by 1200ms, the first time screen waits. Reads per open. 300ms shows no skeleton and 900ms does. One failed card. A full failure and Try again. The kept frame holds no private field and is gone after Sign out and a 401.
- **portal-less-ui-test:** the scoreboard as checks, Back from everything opened over Home, 320 with text at 1.35.
- **Guard proofs,** each fault put back in a copy and its test must fail: `biz` skipping `accountLead`, `leadId` dropped from the post lookup, a practice action reaching the network, the finished check removed, the `tour` key sent after finishing, the planner's own tab bar inside the portal, the welcome on a push link, no time limit on it, a fourth card, an approval above an overdue payment, an amount in the kept frame, the broken font.
- New states go in `scripts/audit-screens.mjs`. New scripts and three standing rules go in CLAUDE.md: Posts is a portal page, practice never leaves the browser, and `docs/CLIENT-APP-UX.md` holds for every client screen. Correct the planner and portal lines there that are no longer true.

## RULES THAT HOLD (put these in every agent's brief)
- `src/ui` and `var(--v-...)` only. Raw hex must not rise. No em dashes anywhere, comments included. Untitled UI icons only.
- No new function, env var, cron or collection. The only new stored fields are `portal.tour` and Start open. Additive, `$set` only, except Show it again, which may be one `$unset`. Every value in a filter is cast. Reads keep exact whitelists. Mirrors stay byte for byte.
- Every client read and write goes through the session and `accountLead`. Never write to the live database.
- 44px targets, one real control per card, contrast 4.5:1, labels on icon buttons, live regions for status, color never the only sign.
- Never loosen an audit, add an exemption or a skip, or rewrite a test step to get a green. A test changes only where behavior changed on purpose, and the report lists each one.

## DECISION RULES
- The design against today's behavior: the look and the words follow the design, the behavior and data rules stay.
- Pretty against fast: fast. Show it or tuck it away: tuck it one tap deep and put it in the map.
- Rob's own blocks against these rules: his blocks. Real or practice, when unsure: real.
- Anything not covered: the plainer option, logged.

## REPORT (one code block, 35 lines or fewer)
- Commits with hashes, the merge to main, the deploy state.
- The scoreboard: before, after, target.
- The match: screens compared, passes it took, every difference left and why.
- What the glance test and the first timer got wrong, and what changed.
- Writes to the database during the walkthrough: the count, by step.
- Where things moved, from the map, one line per page. Facts the design shows that the server doesn't send.
- Test counts, guard cuts that failed as they should, audits, hex and function counts. Existing tests changed and why.
- The decisions that matter.
- What needs Rob's iPhone: opening from the Home Screen with no white flash, how the welcome feels, a push opening a post, five menu items, the bar with the keyboard up, larger text, and handing it to one person who has never seen it.
- Anything not done, and the single next step.
