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
