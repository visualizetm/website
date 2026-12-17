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
