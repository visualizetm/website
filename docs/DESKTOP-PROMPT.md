# The desktop job: the prompt

Rob's own words, kept so a new session can resume. Where the job is: docs/DESKTOP-PROGRESS.md. Every call made: docs/DESKTOP-DECISIONS.md.

CRM: security, the missing leads, the new Clients page, the computer revamp, and sticky notes that move
One job, one run, seven parts, built by a team of agents (see THE TEAM). No questions and no hard stops: decide by the decision rules and log each call in `docs/DESKTOP-DECISIONS.md`, progress in `docs/DESKTOP-PROGRESS.md` so a new session can resume. Each part is its own commit, pushed to main once its checks pass, so stopping anywhere leaves a CRM that works.
If you already started an earlier version of this prompt, this one replaces it. Keep every part that is finished, check docs/DESKTOP-PROGRESS.md and the git log, and carry on from the first part that is not done. Part 6 is new.
Two pictures may be attached (the approved look: Clients, and the other pages). They hold real client names: never commit them, and put no client name or amount in code, docs, tests or commit messages. Without them, the text below is enough.
THE TEAM
You are the lead. You own the plan, the shared files, every merge and every push to main. Agents never push.

1. You first, alone: Parts 1, 2 and 3, each pushed to main. Then the shared base in one commit: the width token, nav.js, the new kit pieces (filter bar, quick look, stage bar), the two new fields plus `place` in the sanitizers, and the copy keys. Nobody else starts before this is on main.
2. Then four builders at once, each in its own git worktree from that commit, each owning its own files:
   * A, Clients: Part 4 (AdminClients, ClientCard, the quick look's content, the record's computer layout).
   * B, Shell and daily pages: the sidebar, top bar, Home, Today and Calendar from Part 5.
   * C, Work and money pages: Deals, Triage, Pipeline overview, Invoices, Quotes, Projects, Docs, Drafts, Print orders and Reviews from Part 5.
   * D, Sticky notes: Part 6.
3. Then E, the test client: Part 7, once A to D are merged, because it has to see every place a client is counted.
4. Last, one checker who built nothing. It reads this prompt and the diff, walks 1440 and 390 in a browser, puts each new guard's fault back to prove the test fails, and lists what is missing. You fix what it finds.

Rules for the team

* Shared files are yours alone: tokens.js, nav.js, AdminApp.jsx, AppShell.jsx, src/ui/index.js, shared/copy.js, api/_routes/call-leads.js, scripts/audit-screens.mjs, audit-fixtures.mjs, package.json, CLAUDE.md and the docs. An agent that needs a change there writes it in its handoff and you make it.
* Give each agent only its part, the rules, the decision rules and the files it owns, not this whole prompt. Each hands back 10 lines or fewer: what changed, tests added, what it needs from you, what is not done.
* Each agent runs lint, build and its own tests, on its own port, with node_modules linked from the main folder instead of installed again. You run the long audits once per merge, one at a time, never two together.
* Merge one agent at a time: A, B, C, D, then E. Run the checks after each merge and push before taking the next.
* Four builders at most, no agents started by agents. If agents are not available in this session, do the same parts in the same order yourself.

READ FIRST
CLAUDE.md, docs/ARCHITECTURE.md, docs/RUNBOOK.md, docs/COMPONENTS.md, LAYOUT.md, docs/MOBILE-UI-GUIDE.md, and "Less Clutter" in docs/MOBILE-DECISIONS.md. Then only the files your part touches.
WHERE WE ARE (checked Dec 30 on 417ff2c)

* Less Clutter was built for the phone. A computer got a new sidebar, list heads and a logo column, and kept its old page layouts.
* `--v-content-w-wide` is 900px (src/ui/tokens.js), so at 1440 most list pages use about three quarters of the room.
* Names are cut where there is space: the Deals board always draws 7 equal columns, the Pipeline overview's Triage rows squeeze the name beside Accept and Deny, and Today's list is narrow beside an empty "Pick a task" half. Invoice amounts do not line up in a column.
* At laptop height the sidebar list runs behind Settings.
* `GET call-leads` returns the newest 500 only. There are 766 live leads, so 266 never load, 53 of them open leads. The oldest client is record 353 of the 500: about 150 more imported leads would push clients out of the CRM.
* Those 500 records are about 4.8 MB in the database, and Vercel caps a function's answer at 4.5 MB. Nothing gzips it today.
* No client has a `retainer`, so nobody shows as monthly. There is no field for "I run their social" and none for a test client. `lastTouchAt` (src/lib/leads.js) reads only callLog and contactLog.
* `ADMIN_PASSWORD` is already set in Vercel for production and preview.

PART 1. Security, then five portal fixes (skip anything already done)

1. Set this repo's git author to Rob contact@visualizeclients.com and add that rule to CLAUDE.md.
2. Take the admin password out of every file, docs and tests included. Read it only from ADMIN_PASSWORD and refuse sign in if it is missing. Never print it.
3. A post still waiting for a yes more than 7 days after its day leaves the client's Home, count, alerts and Review together. Rob still sees it on his board.
4. On every approval, above the button: "Check every name, number and spelling before you say yes."
5. Client Home: a small row for their own task list when it has something open.
6. A post they need to put up today counts as needing them.
7. Review shows the caption under the picture, before Approve.

PART 2. Every lead loads

* `GET call-leads` returns every client, won, deal and booked record first, then the rest newest first, up to 2,000 in all.
* Gzip the answer in the handler with node's zlib when the request accepts it. No new dependency, same JSON shape.
* Test: 1,200 leads with the clients as the oldest, every client comes back, and the body sent is under 2 MB. After the deploy, confirm the live answer is a 200 and log its size, never its contents.

PART 3. Who is monthly, who is active, who went quiet
Additive fields on the lead, through `sanitize()`: `runsSocial` (boolean) and `isTest` (boolean, Part 7).

* Monthly is `isOnRetainer(lead)` and nothing else. Never a second flag.
* pricing.js gains the plans Rob sells now for this picker only: Site Care 100 (exists), Site + Social 300, and Site, Social + Ads 600. `retainerOf` resolves them. The public site, quotes and the price presenter do not change.
* A retainer with amount 0 means "Set what they pay": it makes no bill row, no past due, no push and no email draft until there is an amount.
* One pure module, `src/lib/clientStanding.js`:
   * `lastTalked(lead, projects, posts, now)`: the newest of a call that reached them, a contactLog entry, a meeting that happened, a client message, form answer or post decision, a payment, a delivery. Returns when and how ("Call, Dec 2"), or null.
   * `standingOf`: `monthly`, else `active` (a live project, not on hold), else `none`.
   * `isQuiet`: not monthly, no live project, and last talked 30 days ago or more, or never logged. Level: under 30 fine, 30 to 89 yellow, 90 or more or never logged red.
* Every number and section on the page comes from this module.

PART 4. The Clients page
Computer

* Header: "Clients" with its count, search, Cards or Table, Add client.
* One bar of five boxes, each a filter (tap again to clear), a thin color on top of each: Pay monthly (count, total a month, how many have no amount), I run their social (count, posts waiting on them), Working on now, Gone quiet, Owe me (amount). The bar replaces this page's ListBar segment. The older filters stay behind one Filter button.
* Cards view, three sections, each hidden when empty:
   1. Pay me every month. Two wide cards across, on the lighter surface, logo tile about 164px, name, a Social tag, plan and amount or "Set what they pay", next step or a yellow "No next step set", up to four post thumbnails with the waiting and approved counts, then Last talked, Working on, Owes.
   2. Working on now. Three across, logo about 72px, job name, a stage bar with "Build, step 4 of 5", next step or the yellow "No next step set", last talked, owes.
   3. No job right now. Full width rows, longest quiet first: logo, last job, "Quiet 3 months" with a bar in its level color and how they last talked, then Draft a text and I talked to them.
* Table view: Client, Pays monthly, Working on, Next step, Last talked, Owes. Same order.
* Quick look. A click opens a 384px panel beside the list, not a new page: logo, name, last talked, Text, Call, Email, I talked to them, then two switches, "Pays me every month" (with the three plans, Other amount and the bill day) and "I run their social", then next step, job, posts, money, Open the full page. The list reflows, it is never covered. From 1024 to 1279 it is a drawer. Escape and Back close it. Opening a record from anywhere else still goes straight to the record.
* I talked to them adds one contactLog entry through the shared patch helper, with Undo. Draft a text shows the words, then Copy or Open in Messages (an sms: link). Nothing sends.
* Turning monthly off sets the retainer to its cancelled status with Undo. If it has a Stripe subscription, say so in one line and that Stripe must be cancelled too.

The record on a computer: a header with a large logo and the same buttons, then three columns: how I treat them and links on the left, next step, job and posts in the middle, last talked and money on the right. The six laws at the top of LeadDetail.jsx still hold.
Phone: keep the logo grid for Working on now. Add the five boxes two across, monthly as full width cards on top, and quiet clients as rows. A tap opens the same quick look as a sheet. Long press stays.
Logos always show whole, never cropped (the tile rule from 417ff2c).
PART 5. The computer, everywhere
Sidebar. nav.js stays the one source.

* Rob; then Home, Today, Clients, Pipeline, Calendar; Work: Projects, Planner, Docs; Money: Invoices, Quotes; then More, which opens in place and remembers it: Deals, Drafts, Requests, Print orders, Concepts, Reviews, Submissions, Landing page, Analytics, Stickies, and Billy's day last. Settings stays at the bottom.
* The closed list fits an 800px tall window without scrolling. Being on a screen inside More opens More. A late or waiting count inside it shows on the More row.
* Rob asked for this by name: Billy's day must not sit near the top of any list. On the phone's Home it becomes the last row of the last group above Settings, and the Billy today card moves to the bottom of Home at every width.

Top bar. Drop the three unlabelled count chips on a computer: Today and Calendar already show counts. Keep search, the plus and the bell. Drop the sidebar's Search row. Ctrl K still works.
Width. On list, board and dashboard pages at 1024 and up the content fills the main column up to 1400px, by one token, not page by page. Reading views and forms keep their width.
Pages

* Home: two columns. Left: Today, Overdue, Jobs moving (logo, job, stage bar). Right: Money, Pay me every month (logos), "Say hi to" (the three quietest clients with Draft a text), Drafts. Then Recent, then Billy.
* Today: the first task opens by itself beside the list, with the client's logo, job, money and last talked. No empty "Pick a task" half on a computer.
* Deals: columns with nothing in them shrink to a slim strip with their name and 0, and full columns share the room. Names wrap to two lines, never cut while there is space. Each card shows place, package, next step, and how long it has sat, red past 30 days.
* Triage: the list on the left with full names, the lead beside it, Keep, Later and Decline under it (same keys, same writes). The Pipeline overview's Triage card gives the name its own line.
* Invoices and Quotes: a bar of totals that filters, then a real table: client with logo, what for, sent, where it stands, amount right aligned, one action. The status and email rules do not change.
* Projects: a board by stage with logo, next step and what is owed. Docs, Drafts, Print orders, Reviews: the list on the left, the picked one beside it, full width. Calendar: the week fills the page, and an unconnected Google Calendar is one slim line.

PART 6. Sticky notes that move and stay put
Today there is one composer: a 360px panel fixed at the bottom right on a computer and a sheet on a phone (src/components/StickyComposer.jsx, mounted by the shell). `pinned` only sorts a note into the Pinned view.

* Move. On a computer Rob drags any open note by its top bar to anywhere on the screen. It follows the pointer (pointer events, transform only), stays whole inside the window, never sits under the top bar, and comes back inside when the window shrinks. The text, colours and buttons never start a drag. With the bar focused the arrow keys move it, and a double click puts it back in the corner.
* Pin. A pin button on the note, "Keep on screen". Pinned means one thing now: the note stays where Rob left it on every admin page, through page changes, reloads and sign in, until he unpins it. The Pinned view on /stickies lists the same notes, and its Pin does the same thing.
* More than one. Up to five pinned notes float at once, each its own small note he can type in, all through the same composer body, `useAutoSave` and `stickiesApi`, never a second editor. The one he touches comes to the front. A new note opens beside the others, not on top. A sixth pin says "Five is the most on screen" and changes nothing.
* Small. Each note folds to its top bar with its first words and unfolds with a tap. One control, and Ctrl Shift H, hides every note at once and brings them back.
* Saved. One additive field through `sanitize()`: `place { x, y, folded }`, x and y as 0 to 1 of the free space so it fits any screen, written once when the drag ends, `$set` only. Bad values fall back to the corner.
* Phone. A pinned note is a small colored tab on the edge of the screen. It drags up and down and to either side, never covers the tab bar, the plus or a page's main button, and a tap opens the note as the sheet it is today.
* Under everything that matters. Notes float over pages and under sheets, dialogs, menus and toasts, and never take focus from what Rob is typing.
* Private. They are for Rob only. They never show in the client previews (/preview/...), Present mode on Concepts, print, the client app, Billy's Call Room or any public page. The stickies wall and its guard proof cover each of those.
* Done or deleted unpins it. Undo brings back the place too.
* Test: stickies-test for the field, stickies-ui-test at 390 and 1440 (drag, edges, resize, keyboard, pin across three pages and a reload, five and a sixth, fold, hide all, no write during a drag and one after), stickies-guard-proof for the private rule.

PART 7. One full test client

* The record menu gets "Make this my test client" (one at a time). It sets `isTest` and fills the client through `PATCH call-leads { action: 'test-reset' }` behind route(). No new function and no script Rob has to run.
* It makes: a website project at Build with a paid 250 and an unpaid 250 invoice, 12 posts (8 approved, 4 waiting) with plain generated pictures, one change form and one collect form, one doc, a monthly plan, social on, the planner and portal on, and no code yet, so Rob can walk the setup himself. Every document it makes carries `isTest: true`.
* Start fresh deletes only documents with that leadId and `isTest: true`, then fills again. It refuses on any lead that is not the test client.
* It works for real: portal, planner, forms, approvals, and pushes to its own devices. Rob's pushes about it start with "Test:". Its invoices never create a Stripe link, and its emails go only to the address on its record, through the Drafts rule.
* It never counts. One client helper and one server filter keep it out of: the Clients bar and counts, nav badges, Home, Today, Recent, Invoices, Quotes totals, Analytics (both mirrors), exports, the reminders and daily crons, coveragePush, the email rules, dial lists, Billy's app, `/api/showcase`, `clientsServed` and the review average. Grep every `call_leads`, `projects`, `posts` and `quotes` read and list them in the decisions file with in or out.
* On Clients it sits last in its own dashed box: Test client, Open it, See their app, Start fresh.

HOW TO WORK

* Kit first: build with `src/ui`. New kit pieces only where none fits (the filter bar, the quick look, the stage bar), each with its states, in docs/COMPONENTS.md.
* Check 1440 and 1280 first, then 1024, 768, 430, 390 and 320. The phone keeps its layout outside Part 4 and the Billy move.
* Every screen ships its skeleton, empty state, error with Retry, keyboard path and Reduce motion.

RULES THAT HOLD

* `var(--v-...)` only. The hex count does not rise. No em dashes anywhere. Rob is "I" to clients.
* 10 serverless functions, no new env vars, no new crons, no new dependencies. `$set` only, additive fields, lead writes through the shared patch helper with the next action recompute.
* Nothing sends by itself. One back stack. Untitled UI icons only. 44px targets.
* Never loosen an audit, add a skip or an exemption, or rewrite a test step to get a pass. A test that asserts an old layout this job replaces (less-clutter-test, topbar-test, chrome-audit, regression) is updated to assert the new one, and each is named in the report.

DECISION RULES
Two ways: the one with less code that is easier to test. Not covered here: the plainer option, logged. Picture and text disagree: the text wins. Nice to have against finishing: finish.
CHECKS

* New: `clients-standing-test` (every rule at 29, 30, 89 and 90 days, never logged, in both time zones), `clients-ui-test` (390 and 1440: each box, each switch and its one write, Undo, the quick look, Back and Escape), `test-client-test` with a guard proof (each exclusion cut in turn must fail), and one desktop check that at 1440 list pages use at least 85 percent of the main column and no name is cut while its row has room.
* Then lint, build, handler tests, back, regression, a11y, layout, gesture, chrome, empty, security, pipeline, invoices, analytics, routing and `npm run preship`. Long audits run detached.

IF YOU GET STUCK
Two honest tries at the same failure, then stop that part: push what works to a branch, leave main as it was, and report. An agent that is stuck hands back what works and stops, it does not start over. The others carry on. If a usage limit is close, start no new agents, merge what is finished and passing, and stop. Never spend more to look finished.
REPORT (25 lines or fewer)
Commits with times. One line per part, with who built it: done, partly or not. What the checker found. Tests changed and why. Anything only tested with mocks that needs Rob's computer or phone. The live size of the lead list. The hex and function counts. Bugs found and not fixed. The single next step.