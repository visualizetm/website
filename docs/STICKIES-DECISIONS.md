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
