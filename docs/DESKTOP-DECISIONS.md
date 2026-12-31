# The desktop job: decisions

Every call made without asking, newest last. The job is docs/DESKTOP-PROMPT.md, where it is now docs/DESKTOP-PROGRESS.md. Clients are never named here and no amount of theirs is written down.

## Part 1

1. No picture came with the prompt, so the text is the whole design.
2. The password is read from ADMIN_PASSWORD on every sign in and a missing, empty or blank one is a 500 that names the variable, the same way a missing SESSION_SECRET is. It is asked before the limiter, so nothing is counted against anyone while it is missing.
3. security-test signs in with a password it makes up on each run, and fails if any tracked file sets one again. The old value is still in the git history of a repository GitHub lists as public. Rewriting history is not something this job does on its own: the value must never be used again, and the repository should be made private.
4. "More than 7 days after its day": the seventh day still waits, the eighth is gone. An ad goes by the day it starts, a post with no day always waits. It is one rule, `stillWaiting` in src/shared/portalNeeds.js and its mirror, read by Needs you, the counts, the posts card, the planner read and the "posts to review" push. A link to one that left opens Posts. Nothing is written on the post, so moving its day on the board brings it back.
5. The line before a yes is on the design approval and on a post's review, the two places a yes is final or public. The Concepts page is not in it: there is nothing to spell check in picking a direction, and it has its own two step answer.
6. The caption shows on a post in Review. A post Rob redid already shows its words beside the first draft's, and an ad already shows its text, so those two stay as they were. The hashtags stay on the Approved screen, where they are copied from.
7. "It takes 4 taps" is the line on a post to put up today, because the post's own page is called Post it in 4 taps.
8. The post to put up today is there for every client with a planner, whether or not Rob runs their social: the field for that comes in part 3, and nothing in the prompt ties the two.
9. The small row for their own tasks shows only while something is open, under the way to the rest. With nothing waiting at all the older row (decision 20 of the portal job) stays as it was. Not on All businesses, whose lists live in each business, and not where Rob's own layout already has the list.
10. The approved portal pictures (scripts/portal-match.mjs) do not have these five changes, so that script names them as differences on purpose. It is not in this job's checks.

## Part 2

11. Two reads, not one sorted read: whoever I work with (client, won, deal, booked) and everyone else, each newest first. A sort by stage inside MongoDB would need a computed field on every record for the same answer.
12. The gzip is `sendJson` in api/_lib/handler.js, used by this one answer. The other lists are small, and Vercel compresses what it caches or serves from its edge, not what counts against a function's 4.5 MB.
13. The test's records are shaped like the live ones, measured by size and count only (nothing was read): about 8.6 KB each, most of it the call script that nearly nine neighbours in ten share word for word. Records with nothing in common would not fit 1,200 under 2 MB, and are not what the CRM holds.
14. The live size is a log line on the function ("n records, n KB gzipped"), so it is read from Vercel's logs after Rob opens the CRM, without signing in as him.

## Part 3

15. One client is in one place: monthly first, then a live job, then none. A monthly client with a live job counts under Pay monthly, not under Working on now, so the boxes and the sections always say the same number.
16. On hold is the client status Paused, the only hold the CRM has. A client on hold has no job right now, so they can go quiet.
17. Quiet is counted in calendar days, so 30 days is 30 days whatever the hour, the time zone or a clock change between.
18. A meeting counts once its time has passed and it was not a no show. A call counts when somebody picked up: a no answer, a wrong number or a call with no outcome does not.
19. A form answer lives in its own collection, which the CRM does not load with the leads. Sending a form now also stamps `portal.lastAnswerAt` on the client in the same write as its task. Answers from before today still show through the tasks and the Responses page, and do not move "last talked".
20. What they owe is every sent, unpaid invoice, the same rows Invoices calls Unpaid, so the box and that screen never disagree.
21. "Other amount" is a plan of its own ("Monthly plan"), so the client's Money page can name it. The two new plans carry no number of posts, because none was given.
22. A client on Site + Social or Site, Social + Ads can ask for a site change from their app, the same as Site Care, because both include it.
23. With no amount yet the client's Money page says nothing about a plan. It used to fall back to the list price, which would have told them a price Rob never set.
24. Turning monthly on writes the plan on the client only. It makes no project and no invoice line; the bill day shows on the Calendar. The record's Start a retainer still makes the project with its lines, as before.

## The shared base

25. The width is one rule in tokens.js: from 1024px up `--v-content-w-wide` is 1400px. The four pages that set a width of their own (Home, Today, Calendar, Leads) lost it. Wide forms and reading views (a doc, compose, the form, quote, showcase, concepts and portal builders, the landing page, settings, the start of a call) say `wide="form"` and keep 900px.
26. The sidebar's order is its own field in nav.js (`side`), read by the sidebar alone. The phone's Home list keeps its groups, with Billy's day moved to the last row of Studio, the last group above Settings.
27. The quick look is an entry in the browser's history with the row in the address (`?look=`), so Back and Escape are the same Back as everywhere, and a reload keeps it. Picking another row replaces the entry, so Back never walks through every client that was looked at.
28. Beside the list from 1280px, a drawer from 768 to 1279. The prompt names 1024 to 1279; a tablet held upright gets the same drawer instead of a full sheet.
29. "The picked one beside it" on Docs, Drafts, Print orders, Reviews and Triage is the same kit piece as a pane: from 1024px it takes the room the list leaves, and under 1024 those pages keep the layout they have.
30. `place` is `{ x, y, folded }` with 1 and 1 as the bottom right corner. Anything that is not a number from 0 to 1 is the corner, and a note that never moved has no place at all.

## Part 4, Clients

31. Turning Pays me every month on is one write with no plan picked, so the client says "Set what they pay" at once and the three plans, Other amount and the bill day open under the switch. Asking for the plan first would have made the switch a form.
32. A search looks across every client, whatever box is on, and the boxes read as off while there are words in it. Clearing it brings everyone back.
33. The older filters are one choice each in the Filter sheet ("Only"). On retainer is not in it: it is the Pay monthly box.
34. In the quick look Call opens the phone's dialer; on the record it opens the Call Room, as it always did.
35. The record's header keeps its three controls (law 3). Text, Call, Email and I talked to them are a row of their own under it, the same row the quick look has.
36. On a computer the record's next step, job, posts and money are the short cards from `clientFacts`; the sections under them still hold the detail, so a number is said once in full. The Profile card there keeps who to ask for and the links, because the header already has the logo, the name and the ways to reach them.
37. The side list that stayed open beside a client's record is gone from Clients: the quick look does that job. Leads keeps its own.
38. A logo drawn in white is hard to see on its tile in the light theme. One ground for every client is Rob's rule from the logo job, so nothing changed; a light version of that logo is the way out.

## Part 5, the sidebar, the top bar and the daily pages

39. Coming up stays on Home between Today and Overdue, folded to one line. The prompt lists Today, Overdue, Jobs moving; Rob had asked before for Coming up above Overdue (MOBILE-DECISIONS, the home), so it keeps its place and takes one row until it is opened.
40. A computer's Home has no Everything list and no Deals in play: the sidebar beside it is that list, and Deals is a page of its own. A phone keeps both.
41. Pay me every month on Home puts clients with no amount yet first, because those are the ones asking for something.
42. Owed on Home opens every unpaid invoice; Late opens the past due ones.
43. The task open on Today is page state, not `?look=`: it opens by itself, so an address for it would put a Back step nobody made in the way.
44. On a computer a row on Today carries its check and its menu, and the rest of its buttons are beside it in the pane. The check on a call opens Log outcome in the pane.
45. The week opens on the hour it is. Things at the same time sit side by side at half width instead of over one another.
46. The breadcrumb shows only over a record or an editor. On a page of the sidebar the lit row already says where he is.
47. `OverviewStrip` and `useOverview` are deleted: nothing draws them. gcal-test lost the one check of the Calendar's header chips with them.
48. deals-test's sample plan started one month before today, and November has no 31st, so its bill day became the 30th and the test failed on every 31st. The sample now starts on a month that has today's day; what it checks did not change.

## Part 5, the work and money pages

49. Deals and Projects have no drag: a card's place comes from what was ticked or the stage set on the record, as before.
50. The total that is on, pressed again, shows everything: every unpaid invoice, then what was paid in the last 30 days.
51. A computer's deal card says "Here 41 days", red past 30, so the Quiet pill left it. A phone keeps the pill.
52. The invoices' Sent column folds under what it is for below 1180px, so a name keeps its room.
53. The lead beside the pile in Triage is read only, with Open the full page: editing has one home, the record.
54. A tick in the doc beside the list saves, as it does on the doc's own page. A draft's buttons open the send sheet, except Open in Mail.
55. An order or a client whose write moves it to another view stays beside the list until another is picked; a sent draft hands its place to the next.
56. Back from a record opened off a quick look used to close the look and leave the record on the screen (src/shell/nav-history.js). Fixed.
57. On a phone the rows of Projects, Deals and Invoices still cut a long name: the prompt keeps the phone's layout there.

## Part 6, sticky notes on the screen

58. Pinned used to mean first in the Pinned view. It now means on the screen, so notes pinned before this job start floating, the five oldest pins at most; the rest stay in the Pinned view until one is let go.
59. An open note that is not pinned keeps the place it was dragged to, and leaves the screen when it is closed.
60. Opening a pinned note from a list brings the one on screen to the front and unfolds it: one note, one editor.
61. Hide every note is kept on the device, not on the note: hiding them on the computer does not hide them on the phone. Under 1100px wide the control is in a note's own menu, with one tab on the edge to bring them back.
62. Five at most is held twice: the screen says so and changes nothing, and the route answers 409, so two tabs cannot make six.
63. A restore may carry `set { pinned, place }`, the two things Done and Delete took away, and nothing else.
64. At 768px a fourth note with no place of its own overlaps the others by its body; every bar is still in reach.
65. The layout audit had never looked at Stickies: it now walks every Stickies state (`AUDIT_ONLY=stickies`), a floating note and a phone's edge tab included. The stickies test opens More before it presses Deals, since Deals moved there.

## Part 7, the test client (builder E)

66. `isTest` is written by one door only, `PATCH call-leads { action: 'test-reset' }`. An ordinary save, an import or a new lead that carries it has it dropped, so nothing becomes the test client by accident.
67. One at a time is a 409 that names the other one, on making it and on restoring a deleted one beside it. Only a new record with nothing on it can be made the test client: any job, sale, quote, post, doc, form, invoice, concept set, call or note logged, meeting, plan, planner, showcase, code or second business is refused, because filling it writes over what is there. The menu item is not shown on a record that has been worked.
68. The prompt asks for no way out, so there is one: Turn off the test client, in the same menu. It deletes what was made and leaves a plain lead.
69. Start fresh keeps who it is (name, phone, email, notes, socials, brand, the devices that get its pushes) and sends the rest back to the start. A code set on it is cleared and its version moved on, the way Reset code does it, so the setup can be walked again.
70. What is made on it afterwards through an ordinary screen is stamped `isTest` from the lead at the write, so it leaves the counts too and Start fresh takes it away.
71. Everything on a timer skips it, the 9:00 post push included. Pushes that answer something it did, or that Rob did on it, work for real.
72. Search, Docs, Requests, Drafts and Recently deleted still show it, with the word Test: Rob has to be able to find it, and none of them is a count.
73. A pretend invoice reads TEST where the number goes, so the real numbers have no gap.
74. Its email may only go to the address on its record, copies included. Typing in a real client's address is refused in words. A test to Rob's own address still works.
75. A call booked on it still holds the time, so nobody else is offered it. The backup keeps it, and an import or a website form still matches it by phone, so no second record appears.
76. Its twelve pictures are plain drawings in public/test-client, 100 KB in all, made for this.

77. The box sits under Refresh, so it really is the last thing on Clients. Nothing links under the test client and it links under nobody: it is one business.
78. The layout audit opens the test client's box and its confirm too, at every width.
79. Two guard proofs of older jobs (forms, the walkthrough) had cut texts that Part 3 had moved. They follow the code again and every fault is caught.

### What the checker found

80. Making a client the test client could write over their posts, notes and plan. It now refuses every record that holds something real, not only the ones with a job or a sale (decision 67).
81. A double click on Done or on I talked to them also pressed the button that slid into its place, so two tasks or two clients were marked. The second half of a double click is ignored there (src/lib/once.js).
82. A client who already pays monthly is not asked to be pitched the monthly plan. Both copies of the next action rule read `isOnRetainer`.
83. Analytics and Home's numbers counted a monthly plan on a client only, the Clients page on a client or a won one. They all count it the Clients page's way.
84. On a laptop the caption of a post stands beside its picture, not under it. Under it, the answers covered the words at 1440 by 900, and a picture small enough to leave room is too small to check the spelling on. On a phone, a tablet and a tall window it stays under the picture.
85. The clients table with the quick look open hides Working on and Owes up to 900px of room, since the quick look shows both.
86. A sticky note whose move did not save goes back to where it was, and says so.
87. A message stands beside an open quick look, not over its switches.
88. The text to a client who went quiet says "our last project" and never the job by its CRM name.
89. Site Care's two hours are not two posts, so a month planned for it starts with no number.
90. The concepts page keeps its Approve without the line to check names and spelling. That line was asked for in the portal; there, Approve picks a direction and prints nothing.
91. The layout audit pressed the middle of a lead card, which is its phone number. The test browser then tried to open a phone app and its tab never got a click again, so every later step passed without its press. That was so before this job. The audit now presses the card's own button and fails when its page stops hearing the mouse. Every later step was walked again at the five widths, clean.

## Every read of call_leads, projects, posts and quotes: is the test client in it

The server half is one filter, `NOT_TEST` (api/_lib/testClient.js). The browser half is `realOnly` (src/lib/testClient.js). Line numbers are as of Part 7. Every Out row on the server has a named check in scripts/test-client-lib.mjs and a cut in scripts/test-client-guard-proof.mjs. In the browser the leads, the projects, the Quotes page, the Clients rules, the mirrors and the link picker have a cut, and test-client-ui-test reads seventeen pages with it and without it.

### On the server

| file:line | what it reads | in or out | why |
|---|---|---|---|
| api/_lib/clientPush.js:61 | `call_leads.findOne` { _id: leadKey(id), deleted: { $ne: true } }, { projection: { 'portal.... | In | one record or one client's own, by its id |
| api/_lib/clientPush.js:66 | `call_leads.findOne` { _id: leadId, deleted: { $ne: true } }, { projection: { business: 1,... | In | one record or one client's own, by its id |
| api/_lib/clientPush.js:69 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_lib/clientPush.js:89 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'portal.pushDevices': { $gt: 0... | Out | the client push sweep |
| api/_lib/clientPush.js:90 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'portal.homeId': { $in: homes.m... | Out | the client push sweep |
| api/_lib/clientSession.js:71 | `call_leads.findOne` { _id: leadKey(s.leadId) }, proj ? { projection: proj } : undefined | In | one record or one client's own, by its id |
| api/_lib/coveragePush.js:58 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | past due and new lead pushes |
| api/_lib/coveragePush.js:59 | `projects.find` { ...NOT_TEST, archived: { $ne: true } } | Out | past due and new lead pushes |
| api/_lib/coveragePush.js:61 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'deal.invoices': { $exists: tru... | Out | past due and new lead pushes |
| api/_lib/coveragePush.js:110 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, sourceId: { $exists: true, $ne:... | Out | past due and new lead pushes |
| api/_lib/deal-tick.js:9 | `call_leads.findOne` { _id, deleted: { $ne: true } }, { projection: { stage: 1, callStatus:... | In | one record or one client's own, by its id |
| api/_lib/email/drafts.js:62 | `call_leads.findOne` { _id: leadId }, { projection: { checklists: 1 } } | In | one record or one client's own, by its id |
| api/_lib/email/rules.js:44 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: { $nin: ['declined', 'lo... | Out | the email rules never draft for it |
| api/_lib/email/rules.js:45 | `projects.find` { ...NOT_TEST, archived: { $ne: true } } | Out | the email rules never draft for it |
| api/_lib/email/send.js:44 | `call_leads.findOne` { _id, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_lib/email/send.js:49 | `projects.findOne` { _id: pid, leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_lib/email/send.js:61 | `projects.find` { leadId: String(lead._id), archived: { $ne: true } } | In | one record or one client's own, by its id |
| api/_lib/email/send.js:65 | `call_leads.findOne` { _id: homeId, deleted: { $ne: true } }, { projection: { 'portal.token... | In | one record or one client's own, by its id |
| api/_lib/email/stamps.js:23 | `call_leads.findOne` { _id: lead._id }, { projection: { deal: 1, contactLog: 1 } } | In | one record or one client's own, by its id |
| api/_lib/email/stamps.js:60 | `projects.find` { leadId: String(lead._id), archived: { $ne: true } } | In | one record or one client's own, by its id |
| api/_lib/formShare.js:161 | `call_leads.findOne` { _id: leadId }, LEAD_PROJ | In | one record or one client's own, by its id |
| api/_lib/formShare.js:164 | `call_leads.findOne` { _id: homeId }, LEAD_PROJ | In | one record or one client's own, by its id |
| api/_lib/forms.js:33 | `call_leads.findOne` { _id, deleted: { $ne: true } }, { projection: { _id: 1, 'portal.homeI... | In | one record or one client's own, by its id |
| api/_lib/forms.js:64 | `call_leads.findOne` { _id: lead._id, deleted: { $ne: true } }, { projection: PLACE_PROJECT... | In | one record or one client's own, by its id |
| api/_lib/forms.js:67 | `call_leads.findOne` { _id: idOf(homeId), deleted: { $ne: true } }, { projection: PLACE_PRO... | In | one record or one client's own, by its id |
| api/_lib/forms.js:142 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_lib/listWrite.js:25 | `call_leads.findOne` { _id }, { projection } | In | one record or one client's own, by its id |
| api/_lib/lists.js:30 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, callStatus: 'callback' } | Out | the Callbacks due list |
| api/_lib/lists.js:86 | `call_leads.find` { _id: { $in: askedOids }, 'portal.homeId': { $exists: true, $nin: [''... | In | which of the asked leads are linked; it is dropped on the next line (testLeadIds) |
| api/_lib/meetings.js:126 | `call_leads.findOne` { _id: lead._id }, { projection: { checklists: 1, business: 1 } } | In | one record or one client's own, by its id |
| api/_lib/meetings.js:149 | `call_leads.findOne` { _id: lead._id }, { projection: { checklists: 1 } } | In | one record or one client's own, by its id |
| api/_lib/meetings.js:189 | `call_leads.findOne` { _id: lead._id }, { projection: { meeting: 1, email: 1 } } | In | one record or one client's own, by its id |
| api/_lib/notify.js:42 | `call_leads.findOne` { _id: leadKey(id) }, { projection: { 'portal.homeId': 1 } } | In | one record or one client's own, by its id |
| api/_lib/openTimes.js:82 | `call_leads.find` { deleted: { $ne: true }, 'meeting.date': { $gte: today } } | In | a call booked on the test client really holds the time, so nobody else is offered it |
| api/_lib/plannerPush.js:62 | `call_leads.findOne` { _id, deleted: { $ne: true } }, PROJECTION | In | one record or one client's own, by its id |
| api/_lib/plannerPush.js:74 | `call_leads.findOne` { _id: asId(holder) \|\| holder, deleted: { $ne: true } }, { projection:... | In | one record or one client's own, by its id |
| api/_lib/plannerPush.js:86 | `posts.find` { leadId: String(lead._id), status: 'review', deleted: { $ne: true },... | In | one record or one client's own, by its id |
| api/_lib/plannerPush.js:109 | `posts.find` { leadId: String(lead._id), status: 'approved', date: day, deleted: {... | In | one record or one client's own, by its id |
| api/_lib/plannerPush.js:123 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'planner.enabled': true, 'plann... | Out | the 9:00 post push sweep |
| api/_lib/plannerPush.js:152 | `posts.find` { leadId: String(lead._id), month, deleted: { $ne: true }, archived: {... | In | one record or one client's own, by its id |
| api/_lib/portalAccount.js:46 | `call_leads.findOne` { _id: leadKey(id), deleted: NOT_DELETED }, projection ? { projection... | In | one record or one client's own, by its id |
| api/_lib/portalAccount.js:54 | `call_leads.find` { _id: { $in: ids.slice(1).map(leadKey) }, deleted: NOT_DELETED } | In | one record or one client's own, by its id |
| api/_lib/portalAccount.js:242 | `call_leads.findOne` { _id: leadKey(k), deleted: NOT_DELETED }, { projection: LEAD_PROJ } | In | one record or one client's own, by its id |
| api/_lib/stripe.js:90 | `call_leads.find` { ...live, $or: [{ email: new RegExp(`^${e.replace(/[.*+?^${}()\|[\]\\]... | In | matching a payment that came in to who paid; the push says Test when it is the test client |
| api/_lib/stripe.js:96 | `call_leads.find` { ...live, phone: { $exists: true, $ne: '' } } | In | matching a payment that came in to who paid; the push says Test when it is the test client |
| api/_lib/stripe.js:98 | `call_leads.findOne` { _id: hit._id } | In | one record or one client's own, by its id |
| api/_lib/stripe.js:102 | `call_leads.find` { ...live, stage: { $in: ['client', 'won'] } } | In | matching a payment that came in to who paid; the push says Test when it is the test client |
| api/_lib/stripe.js:104 | `call_leads.findOne` { _id: hit._id } | In | one record or one client's own, by its id |
| api/_lib/stripe.js:195 | `projects.find` { leadId: String(lead._id), archived: { $ne: true } } | In | one record or one client's own, by its id |
| api/_lib/stripe.js:225 | `call_leads.findOne` { _id: lead._id } | In | one record or one client's own, by its id |
| api/_lib/stripe.js:266 | `call_leads.findOne` { 'retainer.stripeSubscriptionId': row.subscriptionId } | In | one record by its Stripe subscription, which the test client never has |
| api/_lib/stripe.js:269 | `projects.findOne` { 'plan.stripeSubscriptionId': row.subscriptionId } | In | one record by its Stripe subscription, which the test client never has |
| api/_lib/testReset.js:46 | `each kind of work.countDocuments` { leadId, isTest: { $ne: true } } | In | is there real work on this lead (the refusal) |
| api/_lib/testReset.js:119 | `projects.find` { leadId, isTest: true } | In | finds the test client itself |
| api/_lib/testReset.js:129 | `call_leads.findOne` { _id: leadKey(id), deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_lib/testReset.js:151 | `call_leads.findOne` { _id: lead._id } | In | one record or one client's own, by its id |
| api/_lib/testReset.js:156 | `call_leads.findOne` { isTest: true, deleted: { $ne: true }, _id: { $ne: exceptId } }, { pr... | In | finds the test client itself |
| api/_routes/analytics.js:22 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | Analytics |
| api/_routes/analytics.js:23 | `projects.find` { ...NOT_TEST } | Out | Analytics |
| api/_routes/app-public.js:60 | `call_leads.findOne` { 'portal.token': token, deleted: { $ne: true } }, { projection: PROJE... | In | the setup link opens the app for real |
| api/_routes/app-public.js:63 | `call_leads.findOne` { 'planner.token': token, deleted: { $ne: true } }, { projection: PROJ... | In | the old planner link opens the app for real |
| api/_routes/app-public.js:71 | `call_leads.find` { deleted: { $ne: true }, 'portal.code.hash': { $exists: true } } | In | signing in by phone or email works for real |
| api/_routes/app-public.js:191 | `call_leads.findOne` { _id: lead._id }, { projection: { 'portal.code': 1 } } | In | one record or one client's own, by its id |
| api/_routes/calendly-events.js:40 | `call_leads.find` { deleted: { $ne: true }, 'meeting.gcal.eventId': { $exists: true } } | In | which Google events are the CRM's own, so none is drawn twice |
| api/_routes/call-leads.js:529 | `call_leads.find` { deleted: { $ne: true }, stage } | In | every record the CRM opens; the browser takes the test client out once, in AdminApp |
| api/_routes/call-leads.js:549 | `call_leads.find` { deleted: true } | In | Recently deleted, where its row says Test |
| api/_routes/call-leads.js:577 | `call_leads.find` {}, { projection: { business: 1, phone: 1, stage: 1 } } | In | the duplicate check of a new lead or an import still matches it by phone |
| api/_routes/call-leads.js:590 | `call_leads.findOne` { business: m.business, deleted: { $ne: true } } | In | the row a duplicate matched |
| api/_routes/call-leads.js:616 | `call_leads.find` { _id: { $in: ids } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:639 | `projects.find` { archived: { $ne: true } } | In | looked up by the ids being edited |
| api/_routes/call-leads.js:644 | `call_leads.find` { _id: { $in: ids }, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:664 | `call_leads.findOne` { _id: lid, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:673 | `call_leads.findOne` { _id: lid, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:694 | `call_leads.findOne` { _id: oidOf }, { projection: { stage: 1, portal: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:698 | `call_leads.findOne` { _id: oidOf }, { projection: { stage: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:716 | `call_leads.findOne` { _id: oidOf }, { projection: { clientSince: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:732 | `call_leads.findOne` { _id: oidOf }, { projection: { portal: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:770 | `call_leads.findOne` { _id: oidOf }, { projection: { 'reviews.visualize': 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:788 | `call_leads.findOne` { _id: oidOf }, { projection: { planner: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:816 | `call_leads.findOne` { _id: oid }, { projection: { business: 1, showcase: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:824 | `call_leads.findOne` { _id: { $ne: oid }, 'showcase.published': true, 'showcase.slug': cand... | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:838 | `call_leads.findOne` { _id: oidOf }, { projection: { checklists: 1, gcalTaskOwed: 1, stage:... | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:842 | `call_leads.findOne` { _id: oidOf }, { projection: { deal: 1 } } | In | one record or one client's own, by its id |
| api/_routes/call-leads.js:847 | `call_leads.findOne` { _id: oidOf } | In | one record or one client's own, by its id |
| api/_routes/caller.js:83 | `call_leads.findOne` { _id, deleted: { $ne: true } } | In | one lead, then callerMay says 404 for the test client |
| api/_routes/caller.js:93 | `projects.find` { archived: { $ne: true } } | In | looked up by the id of a lead he may see, which it never is |
| api/_routes/caller.js:145 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: { $nin: BEYOND } } | Out | Billy's app |
| api/_routes/caller.js:161 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'bookedBy.who': BILLY } | Out | Billy's app |
| api/_routes/caller.js:376 | `call_leads.findOne` { _id: lead._id } | In | one record or one client's own, by its id |
| api/_routes/client-app.js:59 | `call_leads.findOne` { _id: leadKey(id), deleted: { $ne: true } }, { projection: { 'portal.... | In | one record or one client's own, by its id |
| api/_routes/concepts-public.js:81 | `call_leads.findOne` { _id: toId(set.leadId), deleted: { $ne: true } }, { projection: { bus... | In | one record or one client's own, by its id |
| api/_routes/concepts-public.js:109 | `call_leads.findOne` { _id: toId(set.leadId), deleted: { $ne: true } }, { projection: { isT... | In | one record or one client's own, by its id |
| api/_routes/cron-daily.js:60 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'retainer.status': { $in: ['act... | Out | the daily cron |
| api/_routes/cron-daily.js:68 | `projects.findOne` { _id: pid } | In | the project of a retainer already read as real |
| api/_routes/cron-daily.js:97 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: { $nin: STAGE_IDS } } | Out | the daily cron |
| api/_routes/cron-daily.js:101 | `projects.find` { leadId: { $in: wiped.map(l => String(l._id)) } } | In | of the wiped rows, already real |
| api/_routes/cron-daily.js:111 | `projects.find` { leadId: String(l._id) } | In | of a lead already read as real |
| api/_routes/cron-daily.js:119 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'portal.homeId': { $exists: tru... | Out | the daily cron |
| api/_routes/cron-daily.js:123 | `call_leads.find` { _id: { $in: homeOids }, deleted: { $ne: true } } | In | the homes of linked rows; it links to nobody |
| api/_routes/cron-daily.js:136 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: { $in: ['client', 'won']... | Out | the daily cron |
| api/_routes/cron-daily.js:140 | `projects.find` { leadId: String(l._id) } | In | of a lead already read as real |
| api/_routes/cron-daily.js:156 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, $or: [{ stage: 'booked' }, { st... | Out | the daily cron |
| api/_routes/cron-daily.js:164 | `projects.find` { ...NOT_TEST, archived: { $ne: true }, 'plan.months': { $gte: 1 } } | Out | the daily cron |
| api/_routes/cron-daily.js:184 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, $or: [{ stage: { $in: ['lead',... | Out | the daily cron |
| api/_routes/cron-daily.js:194 | `projects.find` { ...NOT_TEST, archived: { $ne: true } } | Out | the daily cron |
| api/_routes/cron-daily.js:196 | `call_leads.find` { _id: { $in: ruleLeadIds.filter(ObjectId.isValid).map(id => new Objec... | In | the owners of projects already real |
| api/_routes/cron-daily.js:198 | `posts.find` { ...NOT_TEST, deleted: { $ne: true }, archived: { $ne: true }, status... | Out | the daily cron |
| api/_routes/cron-daily.js:209 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | the daily cron |
| api/_routes/cron-daily.js:210 | `projects.find` { ...NOT_TEST, archived: { $ne: true } } | Out | the daily cron |
| api/_routes/cron-daily.js:231 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: 'nurture', 'nurture.unti... | Out | the daily cron |
| api/_routes/cron-daily.js:243 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | the daily cron |
| api/_routes/cron-daily.js:255 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, 'enrichment.lastScanAt': { $exi... | Out | the daily cron |
| api/_routes/cron-daily.js:260 | `call_leads.find` { ...NOT_TEST, sourceId: { $exists: true, $ne: '' } } | Out | the daily cron |
| api/_routes/cron-daily.js:261 | `call_leads.countDocuments` { ...NOT_TEST, sourceId: { $exists: true, $ne: '' }, createdAt: { $gte... | Out | the daily cron |
| api/_routes/cron-daily.js:262 | `call_leads.countDocuments` { ...NOT_TEST, sourceId: { $exists: true, $ne: '' }, createdAt: { $gte... | Out | the daily cron |
| api/_routes/cron-reminders.js:149 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, $or: [{ callbackAt: { $exists:... | Out | the reminders cron and its digests |
| api/_routes/cron-reminders.js:185 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, $or: [{ 'nextAction.kind': 'cus... | Out | the reminders cron and its digests |
| api/_routes/cron-reminders.js:187 | `projects.find` { ...NOT_TEST, archived: { $ne: true }, $or: [{ 'nextAction.kind': 'cu... | Out | the reminders cron and its digests |
| api/_routes/cron-reminders.js:190 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | the reminders cron and its digests |
| api/_routes/cron-reminders.js:245 | `call_leads or projects.findOne` { _id: t._id }, { projection: { checklists: 1 } } | In | the row a reminder just came from, already real |
| api/_routes/cron-reminders.js:263 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true }, stage: 'client' } | Out | the reminders cron and its digests |
| api/_routes/cron-reminders.js:264 | `projects.find` { ...NOT_TEST, archived: { $ne: true }, releasedAt: { $exists: true, $... | Out | the reminders cron and its digests |
| api/_routes/docs.js:53 | `call_leads.findOne` { _id: oid(leadId) } | In | one record or one client's own, by its id |
| api/_routes/docs.js:54 | `projects.find` { leadId: String(leadId) } | In | one record or one client's own, by its id |
| api/_routes/docs.js:119 | `call_leads.findOne` { _id: oid(b.leadId) } | In | one record or one client's own, by its id |
| api/_routes/docs.js:124 | `projects.findOne` { _id: oid(clean.projectId), leadId } | In | one record or one client's own, by its id |
| api/_routes/docs.js:167 | `projects.findOne` { _id: oid(allowed.projectId), leadId: cur.leadId } | In | one record or one client's own, by its id |
| api/_routes/forms.js:48 | `call_leads.findOne` { _id: homeId, deleted: { $ne: true } }, proj | In | one record or one client's own, by its id |
| api/_routes/forms.js:51 | `call_leads.find` { _id: { $in: listed }, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/forms.js:86 | `call_leads.findOne` { _id, deleted: { $ne: true } }, { projection: { _id: 1, portal: 1 } } | In | one record or one client's own, by its id |
| api/_routes/forms.js:115 | `call_leads.findOne` { _id: l, deleted: { $ne: true } }, { projection: { _id: 1, business:... | In | one record or one client's own, by its id |
| api/_routes/forms.js:135 | `call_leads.find` { _id: { $in: leadIds } } | In | one record or one client's own, by its id |
| api/_routes/forms.js:145 | `call_leads.findOne` { _id: idOf(form.leadId) } | In | one record or one client's own, by its id |
| api/_routes/forms.js:176 | `call_leads.findOne` { _id: l, deleted: { $ne: true } }, { projection: { _id: 1, portal: 1... | In | one record or one client's own, by its id |
| api/_routes/forms.js:189 | `call_leads.findOne` { _id: l, deleted: { $ne: true } }, { projection: { _id: 1 } } | In | one record or one client's own, by its id |
| api/_routes/forms.js:232 | `call_leads.findOne` { _id: idOf(form.leadId), deleted: { $ne: true } }, { projection: { _i... | In | one record or one client's own, by its id |
| api/_routes/forms.js:251 | `call_leads.findOne` { _id: idOf(form.leadId), deleted: { $ne: true } }, proj | In | one record or one client's own, by its id |
| api/_routes/forms.js:252 | `call_leads.findOne` { _id: to, deleted: { $ne: true } }, proj | In | one record or one client's own, by its id |
| api/_routes/forms.js:257 | `call_leads.findOne` { _id: idOf(homeId), deleted: { $ne: true } }, proj | In | one record or one client's own, by its id |
| api/_routes/leads-import.js:117 | `call_leads.find` {}, { projection: { business: 1, phone: 1, deleted: 1, socials: 1, sta... | In | the import still matches it by phone, so no second record is made |
| api/_routes/orders.js:51 | `orders.find` { submissionId: { $exists: true, $ne: '' } }, { projection: { submissi... | In | which shop orders are already on the board (orders, not a client) |
| api/_routes/portal-public.js:97 | `posts.find` { leadId: String(lead._id), deleted: { $ne: true }, $or: [{ status: 'r... | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:115 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:117 | `posts.find` { leadId: String(lead._id), status: { $ne: 'review' }, deleted: { $ne:... | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:167 | `projects.find` { leadId: { $in: businesses.map(b => String(b._id)) } } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:183 | `projects.find` { leadId: String(b._id) } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:207 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:226 | `call_leads.findOne` { _id: lead._id }, { projection: FACTS_PROJECTION } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:231 | `call_leads.findOne` { _id: id, deleted: { $ne: true } }, { projection: PROJECTION } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:336 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:338 | `call_leads.findOne` { _id: lead._id }, { projection: { email: 1, phone: 1, askFor: 1 } } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:384 | `projects.find` { leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:556 | `call_leads.findOne` { _id: lead._id }, { projection: FACTS_PROJECTION } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:604 | `call_leads.findOne` { _id: lead._id }, { projection: LEAD_TICK } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:607 | `projects.find` { leadId: String(lead._id), archived: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:648 | `call_leads.findOne` { _id: lead._id }, { projection: { checklists: 1, business: 1, askFor:... | In | one record or one client's own, by its id |
| api/_routes/portal-public.js:691 | `call_leads.findOne` { _id: home._id }, { projection: { 'portal.tour': 1 } } | In | one record or one client's own, by its id |
| api/_routes/posts.js:175 | `posts.find` q | In | the Planner screen shows it; Home, Calendar and the badge read the real list |
| api/_routes/posts.js:188 | `posts.find` { _id: { $in: ids }, leadId, status: 'making', deleted: { $ne: true },... | In | one record or one client's own, by its id |
| api/_routes/posts.js:233 | `posts.findOne` { _id, deleted: { $ne: true } }, { projection: { leadId: 1, kind: 1, f... | In | one record or one client's own, by its id |
| api/_routes/projects.js:86 | `projects.find` q | In | every project the CRM opens; the browser takes its one out in AdminApp |
| api/_routes/projects.js:103 | `projects.findOne` { _id: pid } | In | one record or one client's own, by its id |
| api/_routes/projects.js:120 | `projects.findOne` { _id }, { projection: { leadId: 1, invoices: 1, schedule: 1 } } | In | one record or one client's own, by its id |
| api/_routes/projects.js:125 | `projects.findOne` { _id }, { projection: { checklists: 1, gcalTaskOwed: 1, leadId: 1 } } | In | one record or one client's own, by its id |
| api/_routes/projects.js:130 | `projects.findOne` { _id }, { projection: { leadId: 1 } } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:68 | `call_leads.findOne` { _id: oid(leadId) } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:99 | `quotes.findOne` { _id } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:106 | `quotes.find` filter | In | its quote opens from its record; the Quotes page and its totals leave it out |
| api/_routes/quotes.js:114 | `quotes.findOne` { _id: oid(b.from) } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:133 | `quotes.findOne` { _id } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:154 | `quotes.findOne` { _id } | In | one record or one client's own, by its id |
| api/_routes/quotes.js:160 | `quotes.findOne` { _id } | In | one record or one client's own, by its id |
| api/_routes/review-public.js:49 | `call_leads.findOne` { 'reviews.visualize.token': token, deleted: { $ne: true } }, { projec... | In | one lead by its review link, so the link works; the site and the average leave its review out (showcase.js) |
| api/_routes/send-email.js:62 | `call_leads.findOne` { _id, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/send-email.js:67 | `projects.findOne` { _id: pid, leadId: String(lead._id) } | In | one record or one client's own, by its id |
| api/_routes/stickies.js:66 | `call_leads.findOne` { _id }, { projection: { meeting: 1 } } | In | one record or one client's own, by its id |
| api/_routes/stickies.js:76 | `call_leads.findOne` { _id: oid(leadId) }, { projection: { meeting: 1 } } | In | one record or one client's own, by its id |
| api/_routes/stickies.js:85 | `stickies.find` { deletedAt: null, doneAt: null, pinned: true } | In | notes, not a client |
| api/_routes/stripe-reconcile.js:13 | `call_leads.findOne` { _id } | In | one record or one client's own, by its id |
| api/_routes/team.js:90 | `call_leads.findOne` { _id, deleted: { $ne: true } } | In | one record or one client's own, by its id |
| api/_routes/unsubscribe-public.js:28 | `call_leads.findOne` { emailToken: token, deleted: { $ne: true } }, { projection: { busines... | In | one lead by its own link |
| api/planner.js:229 | `posts.find` { ...live, month, /* Every live post in the month, `making` included.... | In | its own Posts page (live carries the lead's id) |
| api/planner.js:238 | `posts.find` { ...live, status: 'review' } | In | its own Posts page (live carries the lead's id) |
| api/planner.js:239 | `posts.find` { ...live, $or: [{ date: { $gte: from, $lte: to } }, { kind: 'ad', 'ad... | In | its own Posts page (live carries the lead's id) |
| api/planner.js:261 | `posts.find` { _id: { $in: madeIds }, leadId: String(lead._id), deleted: { $ne: tru... | In | one record or one client's own, by its id |
| api/planner.js:270 | `call_leads.findOne` { _id: id, deleted: { $ne: true } }, { projection: PROJECTION } | In | one record or one client's own, by its id |
| api/planner.js:278 | `posts.findOne` { _id: new ObjectId(query.post), leadId: String(lead._id), deleted: {... | In | one record or one client's own, by its id |
| api/planner.js:371 | `posts.findOne` { _id, leadId: String(lead._id), deleted: { $ne: true }, archived: { $... | In | one record or one client's own, by its id |
| api/showcase.js:146 | `call_leads.find` { ...NOT_TEST, deleted: { $ne: true } } | Out | the public site |
| api/showcase.js:152 | `projects.countDocuments` { ...NOT_TEST, stage: 'delivered' } | Out | the public site |
| api/showcase.js:154 | `call_leads.countDocuments` { ...NOT_TEST, stage: 'client' } | Out | the public site |
| api/showcase.js:232 | `call_leads.findOne` { ...NOT_TEST, 'showcase.published': true, 'showcase.slug': slug } | Out | the public site |
| api/showcase.js:237 | `call_leads.find` { ...NOT_TEST, 'showcase.published': true } | Out | the public site |
| api/submissions.js:28 | `call_leads.findOne` { deleted: { $ne: true }, 'showcase.published': true, 'showcase.slug':... | In | who referred them, one lead by its code |
| api/submissions.js:29 | `call_leads.findOne` { deleted: { $ne: true }, 'portal.token': { $regex: `^${esc}` } }, { p... | In | who referred them, one lead by its code |
| api/submissions.js:143 | `call_leads.findOne` { deleted: { $ne: true }, $or: [{ email: emailRx }, { 'afterCall.email... | In | a website form is still matched to it; its push says Test and the export leaves it out |
| api/submissions.js:145 | `call_leads.find` { deleted: { $ne: true }, phone: { $regex: last10.slice(-4) + '$' } } | In | a website form is still matched to it by phone |
| api/_routes/export.js:18 | `submissions` by `linkedLeadId` | Out | the export leaves out what came in from it |
| api/_routes/lists.js:44 | the lead ids a dial list is given | Out | it is on no dial list |
| api/_routes/backup.js:28 | every collection, whole | In | the backup keeps it |
| api/_lib/forms.js:345 | `forms` due tomorrow | Out | the reminders cron |
| api/_routes/cron-daily.js:149 | `concept_sets` | Out | the daily cron |

### In the browser

| file:line | what it reads | in or out | why |
|---|---|---|---|
| src/pages/AdminApp.jsx:622 | leads, projects, posts, concept sets and print orders | Out | the one place the lists are made: Clients, Home, Today, Invoices, Deals, Projects, the badges, the counts, the title and the pickers read these |
| src/pages/AdminApp.jsx:626 | the leads a record page is given | In only on its own pages | its record and everything under it open; any other page gets the real list |
| src/pages/AdminApp.jsx:884 | suggestions | Out | the badge |
| src/pages/AdminApp.jsx:877 | submissions | Out | the badge |
| src/shell/AppShell.jsx:48 | the bell, the notifications and the calendar feed | Out | they read the shell's real lists |
| src/lib/clientStanding.js:141 | the Clients boxes, sections and Say hi to | Out | counted nowhere, whoever calls it |
| src/pages/AdminClients.jsx:79 | the Clients page | Out, then its own box last | Part 7 |
| src/pages/AdminQuotes.jsx:35 | quotes | Out | the list, the chips and the totals |
| src/pages/AdminOrders.jsx:256 | print orders | Out | the board; one opened by its link still opens |
| src/pages/AdminCalls.jsx:476 | the dial pool | Out | no dial list |
| src/components/DraftsCard.jsx:13 | drafts | Out | Home's count |
| src/pages/AdminCalendar.jsx:128 | projects and posts | Out | the calendar |
| src/pages/AdminTasksHome.jsx:267 | posts | Out | Today |
| src/lib/lists.js:30 | callbacks due | Out | dial lists |
| src/lib/analytics.js:97 | leads and projects | Out | the mirror of the server's rules |
| src/lib/score.js:29 | client industries | Out | the mirror |
| src/lib/portalBuilder.js:49 | Link another client | Out | it is one business |
| src/shell/CommandBar.jsx:12 | search | In | labelled Test client, its pages Test |
| src/pages/AdminDocs.jsx:89 | docs | In | the row says Test |
| src/components/forms/RequestsScreen.jsx:9 | requests | In | the row says Test |
| src/pages/AdminDrafts.jsx:5 | drafts | In | the row says Test |
| src/pages/AdminSettings.jsx:10 | Recently deleted | In | the row says Test |
