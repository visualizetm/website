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
