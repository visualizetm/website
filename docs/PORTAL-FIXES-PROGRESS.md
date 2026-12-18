# Portal fixes: progress

A new session reads this first and resumes from the last finished milestone. Decisions are in docs/PORTAL-FIXES-DECISIONS.md.

| Milestone | State | Commit |
| --- | --- | --- |
| Pre-work: the portal builder's carried checks (preship, scenes, 26b, 26d, the Home fit clock, Reduce motion proof) | done (forms-guard-proof GUARD_BUILT=1: 29 of 29) | 0df83aa |
| M1 Meetings | done | 9257c61 |
| M2 Linked businesses and the builder fixes | done | see git log (Portal fixes M2) |
| M3 Share data and door | not started | |
| M4 Screens and the app layout | not started | |
| M5 Proof and docs | not started | |

## M1 (done)
- api/_lib/meetings.js: `crmMeeting`, `nextMeetingOf`, `soonestMeeting`, `MEETING_SHOW_AFTER_MS`.
- api/_routes/portal-public.js reads `nextMeetingOf`; the Main portal passes the soonest across its businesses.
- api/_lib/portalAccount.js `needsOf` takes the meeting (a call within a day).
- The meetings card gained `phoneCall` and, on Main, `biz`, `short`, `initials`, `color` (registry and its mirror).
- src/clientapp/portal/Home.jsx: Phone call, Add to calendar, the business tag; blocks.jsx: Needs you opens a call.
- scripts/meetings-test.mjs (23 checks, both zones); portal-lib meet- checks (portal-test 327).
- portal-guard-proof: 159 of 159 proven, with meet-crm, meet-main, meet-needs new and cal-past extended to the new rule's own hour check. `GUARD_ONLY=a,b` proves only those guards.

## M2 (done)
- Booking keeps a settled record's stage: `keepStage`/`settledRecord` (api/_lib/meetings.js), the lead PATCH, `bookingKeepsStage` (src/lib/callOutcome.js), MeetingGcal.
- Add a business at the home's stage (api/_lib/portalAccount.js); the daily heal `linkedHealSet` (api/_lib/pipeline.js, cron-daily 1b2) named in the drawer (src/lib/heals.js).
- Analytics (both mirrors), Callbacks due (both), `putOnList`, the cron score skip linked records.
- Forms on linked records (`sectionsFor`), Move (`PATCH forms?a=move`, src/lib/formMove.js, the editor's More menu and sheet).
- Short name label and `shortNameOf`; `blockHidden` with the row and sheet hint and fix; the Steps block (schema, builder editor, her bar); Stagger `play` and the :empty rule.
- Tests: pipeline-test 146, portal-blocks-test 154, forms-test 113, portal-builder-ui-test 130, portal-test 327; portal-builder-guard-proof 27 of 27.
