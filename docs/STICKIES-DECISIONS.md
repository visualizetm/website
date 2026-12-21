# Sticky notes: decisions

One line per call, in the order made. The rules: behaviour over looks, less code and easier to verify, the plainer option.

## Milestone 0: portal revamp follow ups

1. **The revamp never changed `src/ui/tokens.js`.** `git diff e1faa3d bbbc3a4 -- src/ui` touches only `icons.jsx` (four
   added icons); M1's dashboard look went into `src/clientapp/portal/portal.styles.js`. The feel audit is still run on
   e1faa3d and on main, both themes and both motions, to compare the gaps (the counts are below once both runs end).
2. **Visit site is secondary**; Approve stays filled. Other filled buttons on Project are per item (one Approve per approval,
   Send my answer on a concept), so the test checks the one the report named, Visit site, plus that Approve is filled.
3. **No shadow on the portal's sheets and dialogs.** They are portaled to the body, outside `.pa-root`, so they are marked:
   every portal sheet already carries `pa-sheet`, and the two portal ConfirmDialogs pass `className="pa-dialog"` (a new
   optional prop on the kit's ConfirmDialog, forwarded to Modal, which already took one). `.v-sheet.pa-sheet,
   .v-modal.pa-dialog` drop the shadow and sit on `--v-surface-2`. The kit's default is untouched for the CRM.
4. **portal-desk-test's dialog check now asks for no shadow and the raised surface** (it asked for a shadow). Same strength:
   it reads the computed box-shadow and compares the background to a probe on `--v-surface-2`; it fails on main's build.
   A new `[primary]` pair checks Visit site is secondary and Approve filled; both fail on main's build.

## Milestone 1: data and the door

5. **leadId is cast to an ObjectId, checked to exist, and stored as its string**, the way docs keep leadId, so the record,
   the Calendar and Home compare it to `String(lead._id)` with no second shape.
6. **meetingAt is the lead's meeting start as an ISO instant** through `meetingStartMs`, now exported by
   `api/_lib/meetings.js` (the same `instantOf` bookMeeting reads, New York wall time through zone.js), so there is one rule.
   It is taken only while it equals that lead's meeting now; a new leadId with no meetingAt clears it; leadId '' or null
   makes the note loose and clears both. Once stored nothing re-attaches it: `attachedLine` reads "from the call on Dec 23"
   once the meeting moved, was cancelled or ended (an hour past its start).
7. **The client side computes the same instant** in `src/lib/stickies.js` (`meetingStartMs`, the zone.js algorithm on
   Intl), checked equal to the server's in UTC, Los Angeles and Tokyo, the spring gap included.
8. **done and deleted are stamps written with `$set`**: done true stamps doneAt, done false sets it to null; delete stamps
   deletedAt; `?a=restore` sets it back to null. Nothing uses `$unset`, and nothing in the route removes a document.
9. **An empty note is never created**: the composer posts on the first character (agent A), and the deleted view hides an
   empty text, so a note cleared and closed goes to Recently Deleted without cluttering it. No hard delete exists.
10. **Views on the server**: all (not deleted, done included, which is what the shell loads), attached and loose (not done),
    done, deleted (30 days). `lead` and `meeting` filters are cast (a bad value is 400), so no request value reaches a filter
    uncast. `$ne: null` and not `$type`, which the test's fake Mongo does not know and which means the same here.
11. **Caps**: text 2,000 characters after trimming, control characters other than newline and tab dropped; 3,000 live notes;
    a 16 KB body. Colour outside the five is yellow.
12. **Tokens: five `--v-sticky-*` and `--v-sticky-ink`, all aliases** (status new, red highlight, status progress, status
    booked, text-3; ink text-inverse). The light block re-points pink, gray and ink at the sidebar's fixed values, so a note
    is the same paper in both themes. Hex count 78 before and 78 after.
13. **stickiesApi lives at the shell** (AdminApp, through AppShell's context like docsApi): the list, loading, error, reload,
    deleted, ops (create, patch, remove, restore, loadDeleted), and openSticky(init) / closeSticky for the one composer.

## Milestone 2: the composer and the Stickies page (agent A)

14. **The floating panel starts at 768**, the shell's phone breakpoint and the Sheet's own switch, not 1024: a tablet gets
    the panel bottom right (360 wide, under the sheets' layer, capped at the height under the top bar).
15. **On a phone the Sheet has no title**, so the composer's own X (`data-sticky="close"`) is the one close control.
16. **The Attach picker opens in place inside the composer**, not as a second sheet; Escape or Back steps from the picker to
    the note, then closes. Order: None, one search, the meetings of the next 14 days (upcoming until an hour past the start,
    the `onCurrentMeeting` rule), then clients and leads, newest first; meetings come first because that list is short.
17. **The first text creates the note after 400ms** (so a note exists to attach), edits after that on the editors' pause of
    about 1.5s; a patch sends only what changed and always leadId and meetingAt together. A close whose save fails stays open
    once with a toast; a second close leaves.
18. **The composer renders through AppShell's new `overlay` prop**, outside the main that remounts on every route change, so
    moving with it open keeps the note.
19. **Ctrl or Cmd + Shift + S listens in the capture phase and stops there**: the Call Console's plain S (Skip) ignores
    modifiers and would also fire. Ctrl+S still saves the Planner, Showcase and Concepts editors. Listed in the shortcuts
    sheet under Everywhere. With the composer open it focuses the note rather than starting a second.
20. **Stickies sits in the Pipeline group after Calendar** (`homeOrder` 3.5, icon StickerSquare, registered from Untitled UI);
    backTree's SECTIONS has it, so it backs to Home and keeps the tab bar. back-test, less-clutter-test and regression 25a
    and 25c name it in their exact lists (same strength, one real row added).
21. **Make a task** (only on a note whose lead exists) adds the note's first line to the lead's list named Tasks, else a new
    one, through `saveNewTask` (addTask and checklistsPatch) and the lead's own patch helper; the note stays as it is.
22. **Done and Recently Deleted are in the Filter sheet's Show group** (the Quotes pattern); choosing one unlights the
    segment and a segment tap clears it. On a phone there is no per row menu (the Docs pattern): every action is in the long
    press (HoldMenu), with a swipe for Pin and Delete; a computer has the menu on each card.

## Milestone 3: the record, the Calendar and Home (agent B)

23. **The record's Stickies section comes right after Notes in every mode**, only when the record has a live note
    (`sectionsFor(mode, lead, count)`); no empty state, tab or row without one. Its rows are kit ListRows (one stretched
    button), a 4px paper edge, the preview, and the attached line without the business ("Sun, Dec 20 call", "From the call
    on Dec 8"); a note on no meeting reads "Edited <date>".
24. **Add a sticky is an overflow item on the record** (after Set task on a lead or deal, after Priority and status on a
    client), plus a ghost action inside the Stickies and Meeting sections; never a header control. The header keeps three
    controls and two pills.
25. **Home shows the count on a Today or Overdue row whose lead's meeting is today in New York**; Coming up is left alone.
    Only the row's time line changes, never its rule, action or lists. Built in NextUpHome (homeRows.js is read by node
    tests and stays free of the API import).
26. **Calendar: CRM meeting rows (agenda and list) carry an icon and the count at 13px with "1 sticky" for a screen reader,
    the row's menu has Add a sticky, a week block's label adds ", 1 sticky"**, and the week popover lists the notes and Add.
    Google and Calendly events never show a count.
27. **The Calendar's week popover never opened, on main too**: the Popover read its anchor in a layout effect before the
    page's effect set it. The block's click now sets the anchor before opening. layout-audit's "calendar week: event
    popover" step now opens a real popover; calendar-agenda-test (37) and gcal-ui-test (93) pass with it.
28. **home-nextup-test is clock bound, before this job too**: after 22:00 UTC its "two hours from now" callback lands
    tomorrow in a UTC browser, so "Log the outcome: Call back" never shows at 1280, on main's own build as well. It passes all
    73 checks under an earlier zone. Not this job's; logged, not loosened.

## Milestone 4: tests, guard proof, audit screens, CLAUDE.md (agent C)

29. **The privacy wall is checked two ways at every door**: the secret text and the sticky ids never appear in the answer,
    and the door never touches the stickies collection (fake Mongo's op log). Doors: the portal and app door (a real sign
    in) and Rob's preview, the planner, showcase, concepts and review, Billy's caller door (a real sign in) and the admin
    route refused to his cookie, the reminders cron and the client push sweep, the export, every email template rendered
    (the email preview fixture, seeded with stickies), and console lines.
30. **Each guard proof cut names the exact checks that must fail**, not only "the test fails"; a seventh cut, the meeting
    check, joins the six asked for.
31. **An array leadId of one valid id is accepted** (the route casts with String() like any id); the existence check uses an
    object, a number and a boolean.
32. **The UI test runs on the pinned audit clock** so "the meeting today" holds at any hour. L8 (the fixture meeting today)
    has no Next up row (its concept set leaves it no action), so the Home count step gives L1, a Today callback inside the
    phone brief's three, a meeting today and one note for that load only. The phone's Today tab does not show the count;
    the step checks Home's Next up only, as asked.
33. **empty-audit gains the Stickies page** (first time and no results), beside the six audit-screens entries: the page, no
    results, the Filter sheet, the composer from the page and from a record, the attach picker.
34. **The reviewer's findings, all fixed before the gate.** The page's more menu (Recently Deleted, Done) now shows on a
    phone too, so the Filter sheet is not the only way in. The error state reads `C.loadErrorLine` ("Nothing was lost. Try
    again."), not a stray inline style. A page with no notes at all still offers Recently Deleted as the EmptyState's second
    action, so a note deleted by mistake is never out of reach.
35. **Focus on a coloured card** draws its ring in `--v-sticky-ink` (the card's own dark ink) on the menu button and
    Restore, so the ring is seen on every colour at 3:1 or better.
36. **The composer's placeholder** is the ink at 0.84, not 0.72, so it reaches 4.5:1 on the palest colour (yellow).
37. **Escape on the floating composer** (a computer) closes it through its own handler, which saves first, when nothing
    above it (a sheet, a modal, a menu, a listbox) is open; the shell's Back does not also run. One Escape is one level.
38. **The token comments** carry the measured ink contrast per colour (yellow 9.3, pink 6.3, blue 7.9, green 8.8, gray 6.2).
39. **Deleted notes are never purged** in this job (the prompt asked for none): Recently Deleted shows the last 30 days and
    older ones stay in the collection, hidden. A purge is a follow up, not a gap in the wall: the admin route is still the
    only door.
40. **The feel audit runs on the pinned clock "today at 15:00 UTC"**, so a run that crosses midnight UTC sees a new day's
    fixtures. Portal tasks at 390 dark read ok on main's run before midnight and fit (26px at row 5) on HEAD's after it;
    rerun after midnight, main's build reads the same 26px. Same on both, so not this job's; logged, not loosened.
41. **The full feel audit (about 1,800 rows at both themes and motions) takes many hours on this machine**, longer than the
    run. The comparison is reported on the rows both runs reached, row for row, and the count of rows says how far.
42. **a11y-audit's one serious row on the full run** (Planner editor, a full month, 1280 dark, color-contrast x4) came
    while four audits shared four cores; rerun alone it is clean twice on HEAD and twice on main's build. axe met the
    planner mid entrance under load. Not this job's, and nothing loosened.
43. **The gate's feel audit found this job's own gaps, fixed before the gate closed**: the floating composer and a search
    that finds nothing carried no entrance marker (the composer already animated with `skc-in`; it now says so with
    `data-v-enter`, and NoResults sits in `.sk-none`, entering with the kit's `v-enter`), and the computer skeleton's
    ListBar was 300px against the loaded 285px (fit off 15px). After: all 48 Stickies feel rows ok (six states, two widths,
    both themes, both motions), stickies-ui-test 71/0, empty-audit 26/0.
44. **preship's first run failed one gesture step** while three audits shared the machine; gesture-test passed 3 of 3 alone
    on the fixed build, and preship rerun on ac8a11b with the feel runs stopped passed whole (PRE-SHIP PASSED). Nothing
    loosened.
