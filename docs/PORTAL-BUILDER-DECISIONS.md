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
