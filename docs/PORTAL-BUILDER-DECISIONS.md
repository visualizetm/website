# Portal builder: decisions

Every call the job made that the brief did not settle, and why. Newest last. The decision rules: less code that is easier to
verify; a live block with nothing to show renders nothing for her and "Empty right now" for Rob; a card that cannot take an
override keeps its own title (logged); a linked business reads only its own records; the spec wins for new UI, the existing
patterns for shared parts.

## Milestone 1: blocks and layout

1. **The card map moves into portalBlocks.js.** `CARD_TAB` (which tab a module lives on) is now exported from
   src/shared/portalBlocks.js and src/lib/portalApp.js re-exports it, so the default layout and the app read one map.
2. **The mirror is the whole file.** portalBlocks.js imports `./portalModules.js`, a path that resolves beside each copy
   (src/shared and api/_lib), so the server copy is byte for byte the same file with no header, like formFields.js.
3. **A block is always the full shape** `{ id, type, title, text, label, action, url, ref }`, every unused field `''`. One
   shape is one check in the test and no `undefined` in the store.
4. **Call and Text buttons keep the number in `ref`**, digits only (7 to 15, an optional +). `url` is only ever a link that went
   through safeUrl; an empty number means my own from Settings, Profile.
5. **A button with no words takes its action's word** (Book a call, Pay, Message Rob), so a button is never blank.
6. **A card block may show any module but home and contact.** home is the business header and contact feeds the Message Rob
   sheet; neither is a card.
7. **defaultLayout is the four tabs only.** The You modules (review, referral, reorder, notifications, their reviews, showcase)
   stay on the You screen, as today; a default layout puts nothing new in front of anyone.
8. **A picture is the forms upload rule**: the caller's `check.file` (the server's `ownUpload`, the studio's Cloudinary cloud
   only). With no check handed in, no link or picture survives.

## Milestone 2: the account and the doors

9. **The builder's writes are one op on the lead PATCH** (`{ action: 'portal', op }` on call-leads, behind route()): save, reset,
   link, unlink, shown, order, templates. No new route file, function or rewrite, so routing-test needs no new entry.
10. **The lead PATCH never writes the account fields.** layout, look, main, businesses, homeId and shown are not in its sanitize
    and are carried forward from the stored portal, so a forged homeId is dropped and a portal save keeps the builder's work.
11. **A linked business has no token and no code of its own.** Its read keys the once an hour view count by the home's token and
    its id; the code door answers a linked lead's token 404 (one code per client, the home's). A lead with a code set cannot
    be linked: it signs in on its own.
12. **At most six businesses on one account**, the home first. Enough for the case and it bounds the Main portal's reads.
13. **Push devices belong to the account.** push_on and push_off write the home lead; `clientSubs` follows a linked lead's homeId
    to the home's devices, so a push about a business reaches the one app.
14. **The limiters key by the home token**, whichever business is open: one client, one budget.
15. **Her tick is the server half of completePatch on one list** (`setTaskDone`), on the business record or an open project
    that holds an item marked `client: true` with that list and item id. A shared task of mine is read only and is the same
    404 as an item that does not exist. A tick that finishes the pinned next action recomputes it on the same write. The
    tick has its own limiter (120 an hour).
16. **Needs you is what the record already says**: a pending approval, the oldest open invoice through the pay card's own
    resolve, a task marked for her, a sent form. Past due first, then by date, undated last, each tagged with its business.
17. **The Main portal answer keeps `client`, `cards` and `paid`** beside `account` and `main`, so the Message Rob sheet and a
    card block on Main read what they always read. The cards are only contact and the card blocks Main uses.
18. **The PIN action stays the home lead's.** A pin with a biz is 404.
19. **The new checks are guards prefixed `pb-`** in scripts/portal-lib.mjs, proven by portal-builder-guard-proof.mjs (27 cuts);
    portal-guard-proof.mjs skips them, so neither proof needed loosening.
20. **Two portal-guard-proof cuts moved with the code, not loosened.** times-session and call-session anchored on the handler's
    `const lead = await clientFor(...)`, now `const home = ...` (the session's lead is the home). The anchors follow the
    rename and put back the same fault; both still fail portal-test when cut.

## Milestone 3: Sharon's app

21. **A business with no layout renders today's screens untouched**, with the 4px colour bar and All businesses above them.
    Less code to verify: defaultLayout is the same four tabs, so drawing the old screens is the same thing.
22. **A card block draws the module's own section through the screen it lives on** (`only` on Home, Project, Money, Files and
    You), never a second copy of a card. Rob's title and words land on the section that carries `mod`; a section without one
    (answered approvals, the plan rows, the locked files line) keeps its own title, as the rules ask.
23. **Upload has no file door yet**, so its button opens Message Rob with a line asking for the file. No new write.
24. **Needs you acts only on the top item** (one primary per region): Pay opens the pay sheet on that invoice, a task ticks with
    Undo, a form or an approval opens it in its business. The other rows navigate into the business.
25. **The Main portal's card blocks resolve contact, book and pay** besides the module cards Rob placed, so a Book a call or Pay
    button on Main has what it needs. The pay need carries its own methods and amount text.
26. **The colour bar is sticky** so it names the business while she scrolls; a one tab portal hides the glass pill and keeps
    the Fab where it is.
27. **New app paths** `/t/:id` and `/b/:id/...` join safeNext's allowlist (matched whole, 160 characters at most) and the
    preview accepts `/b/:biz`; Back from a business's first tab goes to Main (isPortalRoot learns `/t/:id`, back-test checks it).
28. **The form block's bar reads How far you are**, not the form's title again (the title is already the card's heading).

## Milestone 4: Rob's builder

29. **The builder's copy says they, not she** ("Title they see", "When they tap it", "Saved · Sharon sees changes the next
    time the app opens"). A client's pronouns are never inferred from a name, so the spec's "she" became "they".
30. **The share switch lives in the task sheet** ("Show it to them") and only on a task that is not the client's own; a client
    task is already on their Tasks block. The quick add, the Tasks page and the record's sheet all write `share` through
    the same field, nothing else changes in taskWrite.
31. **A linked business's form link is the home's**: `formSendLink(lead, formId, home)` reads the home's code status and setup
    link and points at `/b/<lead>/forms/<id>`; a linked lead with no matching home answers no app, never a link that opens
    nothing. forms-link-lib-test checks it.
32. **The preview follows by path** (`/preview/portal/:home/b/:biz/t/:tab`), the form Milestone 3 taught the preview, rather
    than a second `?biz=` reader; a hidden business has no preview (its frame says why) because the door 404s it.
33. **A block that is not ready stays in the draft** (a button with no link, a form block with no form) and its row names what
    it needs; the server's sanitizer drops it, so she never sees a half block.
34. **Templates are added from the Add a block sheet** (a third group, Your templates) and replace the tab's blocks with Undo,
    copied with new ids, never linked. Save as a template is the page's ghost button; 20 templates at most.
35. **Take it off this account lives in Business details** behind a confirm, never on the list row, and the home cannot be
    taken off. Adding a business is the one sheet (pick a client, or make a new lead from a name and business).
36. **Builder classes are `ptb-`**, since the planner board's `pb-` rules are global and indented the lists.
37. **The fixtures serve the account leads only on their own paths** (L40 to L42) so every other audit keeps its lead count.
38. **layout-audit gained a portal block** (AUDIT_ONLY=portal): Main, a business, every sheet and the skeleton at five widths.
    An addition, no check loosened.
39. **A badge's initials pick their colour by contrast at luminance 0.18** (where white and near black tie), not 0.4, in the
    builder and in the client app; the builder's badge draws white on a dark colour in both themes. The a11y audit caught
    Thomas Trucking's teal with dark initials in the light theme (3.28:1).
40. **The six swatches are written once, in the token block** (`PORTAL_SWATCHES` in src/ui/tokens.js), each an existing light
    theme ink the CSS now reads from the same array: purple, green, amber, red, blue, warm slate. hex-count stays at 78
    instead of rising by six; the rendered tokens are byte for byte what they were.

## Milestone 5: proof and docs

41. **Five guard proof anchors follow the code they cut**, each putting back the same fault as before: back-guard-proof's
    planner-to-root (the record's sub screens now include requests and portal), and forms-guard-proof's door-query-token (the
    door's lead is now `home`), next-any-path (safeNext also allows the /t/ and /b/ paths), send-plain-link and
    send-token-with-code (formSendLink reads the account's home as `acct`). No check was loosened; all five fail again when cut.
42. **The fixtures' account is stateful** (acctRead, acctTick): her door and Rob's preview read the same copy the builder writes,
    so the UI test can hide a business and see Main go, and tick a task and see it on Rob's record. A POST's `biz` is read from
    the query first, as the server does.
43. **Her task box is 26px inside a 44px button** (`.pa-task-hit`, a negative margin so the row does not move): the spec asks
    for 26px boxes and the layout audit for 44px targets, and the full sweep caught the box itself being the button.
44. **Her blocks enter through the kit's Stagger** (`.pa-stack` is a Stagger, the feel entries name `.pa-root` as their region):
    the feel audit found Main and a business portal with no entrance; an empty stagger item is hidden so a block that draws
    nothing leaves no gap.
45. **`.pa-stack` has one `minmax(0, 1fr)` column**: at 320 a business on the default tabs under Main grew its implicit column
    to 362px and the layout audit flagged the overflow; a grid column that may shrink below its content fixes it.
46. **The feel audit runs on a pinned clock** (scripts/audit-clock.mjs, imported before the fixtures; the same offset goes into
    every page): today at 15:00 UTC, time still running, `AUDIT_CLOCK=HH:MM` to sweep and `AUDIT_CLOCK=real` for the old way.
    The fixtures date everything from now, so between 19:00 and 21:00 UTC Home's Today held one more row and the loaded Next
    up stood 92px taller than the skeleton, which in a fresh browser can only guess the counts. A sweep of fifteen hours found
    the flip; at the pinned hour the fit is the same on every run. The fit rule itself (4px) is unchanged.
47. **Regression 26b and 26d follow the current portal**: 26b counts the portal sheet's card rows against the module registry
    (every card but the fixed home, 23 today) instead of a typed 22, so a new card cannot make it stale again; 26d checks the
    portal revamp's empty Home (no Next up section, a status line that asks nothing, the hello, Message Rob opening its
    sheet) instead of the old `data-empty-home` card, which the revamp removed.
48. **Reduce motion is proved, not assumed**: portal-builder-ui-test samples her blocks on the first frame they exist, on Main
    and a business portal, under the OS setting and under Rob's in-app switch on his preview (none moving, none faded), and
    the same sample with motion on must see them moving, so the check can fail.
