# Portal fixes: progress

A new session reads this first and resumes from the last finished milestone. Decisions are in docs/PORTAL-FIXES-DECISIONS.md.

| Milestone | State | Commit |
| --- | --- | --- |
| Pre-work: the portal builder's carried checks (preship, scenes, 26b, 26d, the Home fit clock, Reduce motion proof) | done (forms-guard-proof GUARD_BUILT=1: 29 of 29) | 0df83aa |
| M1 Meetings | done | 9257c61 |
| M2 Linked businesses and the builder fixes | done | e02531b |
| M3 Share data and door | done | 11f2b92 |
| M4 Screens and the app layout | done | b99d545 |
| M5 Proof and docs | done | see git log (Portal fixes M5) |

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

## M3 (done)
- api/_lib/formShare.js: the token (22 base64url), the minted PIN (never weak), its seal under SESSION_SECRET, the vz_form cookie (Path=/api/app, 30 minutes, signed over form:id:version:expiry), shareable (collect with a consent question), shareOp (on, off, pinRequired, manage, link, pin), shareTarget, shareOpenView, shareSubmit (senderName, sanitizeAnswers on the share form, consent, 200 cap, pushes with no text), collectedOf.
- api/_routes/app-public.js: share_open (GET), share_pin, share_submit; one 404 "This link isn't open"; the lock per link per address; body cap 24 KB.
- api/_routes/forms.js: PATCH ?a=share, PATCH ?a=seen, every admin answer through adminForm (no pinEnc; the digits on GET ?id and the share op only), newCount on the list.
- api/_routes/portal-public.js: share_toggle, share_pin_new, share_view_pin (Rob's Let them manage it, her own collect form). api/_lib/portalAccount.js blockData: collected and the share (no PIN) on a collect form. backup.js drops pinEnc.
- scripts/form-share-test.mjs (72 checks) and scripts/form-share-guard-proof.mjs (28 of 28). Rerun green: forms-test 113, portal-test 327, client-app-test 91, security-test, routing-test 164, portal-blocks-test 154, client-app-guard-proof 18 of 18, forms-guard-proof (GUARD_BUILT=0) all, portal-builder-guard-proof 27 of 27, portal-guard-proof 159 of 159.

## M4 (done)
- The share page src/clientapp/share/ (SharePage.jsx, share.styles.js) at /f/:token on the app host: loading, closed, failed, full, PIN (one numeric input over four boxes), the form with Your name, Sent. Thank you., Add another, I'm done; the draft per token on the device.
- Sharon's Collected (the count at 34, n from your team, the rows, Add one yourself) and Let your team add some (switch, link, PIN behind Show, Text it to my team, Copy link and PIN, New PIN behind a confirm) in src/clientapp/portal/blocks.jsx.
- Rob's Share by link card, From pill, New dot, Mark all seen and Copy as prompt (consented only) in src/pages/AdminFormBuilder.jsx over src/lib/formShareView.js; formsApi.share and formsApi.seen.
- The app layout: src/clientapp/portal/Side.jsx (264 sidebar at 1024 and up), the top bar, two columns by block type, the sheet as a 520 dialog, the brand primary with its fallback, pull to refresh, the push in from the right, the offline line, Made by Visualize.; portal.styles.js at phone, tablet and computer.
- The builder's three panes at 1100 and up (her app list, the blocks with the editor inline, the preview with Phone and Computer).
- Tests: scripts/form-share-ui-test.mjs (123 at 390 and 1280: Sharon, a team member, Rob), scripts/portal-desk-test.mjs (80: pure, the sidebar at 1024 and up, the primary fallback, the dialog, the builder). Audit screens added: mkt-portal-main-dialog, mkt-portal-collected, mkt-share-pin, -pin-wrong, -pin-locked, -form, -missing, -sent, -closed.

## M5 (done)
- scripts/sharon-walk.mjs (33 checks): Sharon's account shape (the home, the linked trucking business with its Dec 23 7:30 PM call and no email, a Steps layout, a shareable form made and sent through Rob's route) on the real handlers over the fake database, in a browser at 390 and 1440 in New York time: Main's next call with Join, the sidebar, the trucking Steps, Collected and the team card, a team member's send through the real PIN and cookie, Collected counting it, Rob's push with no text.
- The share page names the business by its short name (decision 49); the share card loses the kit card's edge (decision 51).
- Docs: FORMS-CONTRACT.md "Shared by link", PORTAL-DESIGN.md "Phone, tablet and computer", "Collected and the share page", "The builder on a computer", ARCHITECTURE.md "Portal fixes", CLAUDE.md's rule and script lines.
- Screenshots in reports/portal-fixes-shots/ at 390 and 1440. The report is reports/PORTAL-FIXES-REPORT.md.
