# Preview exact: decisions

The job: Rob's preview of a client's app shows exactly what she sees, and the new pieces (tappable projects, steps with lines,
asks and forms on Main) reach custom layouts. Started 11:36 UTC, Dec 19, 2026. Contracts first; every agent reads this.

## Contracts

1. **Frame page.** `/preview/portal/:id[/b/:biz][/<tab path>]` on the admin host is a frame page in the CRM's look
   (src/clientapp/PreviewFrame.jsx, `data-v-type="crm"`). Its bar: Device (Phone 390, Tablet 768, Computer 1440; default
   Phone), Portal (Main and each business, from the account's read), Tab (her tabs), Reload, and Build (`BUILD` from
   src/clientapp/previewApi.js: the short commit of `VERCEL_GIT_COMMIT_SHA` through the existing `__BUILD_SHA__` define, "local"
   on a local build) beside "Read at <time>". Query: `?device=phone|tablet|computer&biz=<id>&tab=<tab path>`. An old link with
   none of them opens Phone. Markers: `[data-preview-frame]` on the root, `[data-preview-bar]` on the bar, the iframe
   `[data-preview-iframe]` titled `frameTitle(name)`, `[data-build]` on the build tag, `[data-shown-at]` on "Shown at n%".
2. **Bare route.** The same path with `?bare=1` renders only the client app (`<PortalApp readOnly>`), no bar, no note, no
   wrapper: what the iframe loads, and what a parity test compares with her own app.
3. **Size.** The iframe is exactly the device width and a matching height (390 x 844, 768 x 1024, 1440 x 900). When the window is
   narrower than the device it is scaled with a CSS transform only, and the bar says "Shown at n%".
4. **Fresh reads.** Every preview read is `cache: 'no-store'`. In the preview the forms list's module cache (`LIST`) and the
   portal's door cache (`LAST`) are skipped, and Reload clears them (the iframe reloads).
5. **Reads.** `GET /api/admin/client-app?view=portal&part=...&id=&biz=` on the existing route (no new function):
   - `part=forms`: exactly her `form_get {}` answer (`formsHome`), for the business accountLead resolves.
   - `part=form&form=<id>`: exactly her `form_get { id }` answer (`formView`), the same 404 and 409.
   - `part=times`: exactly her `?view=times` answer (`{ slots }`), no limiter (admin only).
   - `view=tasks` and `view=planner` already exist. `previewPartUrl(api, part, extra)` builds the URL from the preview's api.
   Nothing here stamps: formsHome and formView only read.
6. **Inert controls.** In the preview every control draws exactly as for her. `post()` in PortalApp is a stub when readOnly:
   it never touches the network, shows the kit toast `COPY.clientApp.preview.toast(first, verb)` ("Preview: Sharon would send
   this here. Nothing was sent or saved.", first from `data.client.firstName`), and answers
   `{ ok: false, status: 0, data: {}, preview: true }`. Every caller returns quietly on `r.preview` (no second toast, no undo,
   state put back). Verbs: pay, send this, book this time, add this task, tick this task (`previewVerbKey(action)`). Sheets open;
   their submit goes through post, so the same toast. Typing works and saves nothing (the form autosave is off in the preview,
   no toast per keystroke). A link that only opens something (Join, a file, a Google review link, the planner) opens normally;
   a pay link (Stripe) is a write: the pay toast instead.
7. **Steps lines.** A steps block may carry `lines`: one per step, each at most 160 characters (`LAYOUT_CAPS.stepLine`), through
   `sanitizeLayout` (src/shared/portalBlocks.js mirrored byte for byte in api/_lib/portalBlocks.js). Kept only when one is set.
8. **Projects block data.** `projectsOf` adds `stageId` and `stages` (each `{ id, label, line, at }`, the progress card's own
   builder `projectStagesOf`, line from stageNotes else STAGE_NOTES, `at` only from a stamp). Additive; no amount.
9. **Main.** `account.needs` form items add `ask` (true for an ask), `answered` and `total` (answeredCount over her draft, never
   the heading type). `account.review` is the review card (portalModules' own resolve) of the first shown business that is
   delivered and not reviewed, with `biz`, `short`, `initials`, `color`; the review post on Main carries that biz.

## File ownership

- Lead: api/*, src/shared/portalBlocks.js and its mirror, src/shared/copy.js, src/clientapp/previewApi.js, vite.config.js, the
  docs, every commit.
- Agent A (frame): src/clientapp/Preview.jsx, src/clientapp/PreviewFrame.jsx (new), src/clientapp/ClientApp.jsx if the route
  needs it, its CSS.
- Agent B (inert): src/clientapp/portal/{PortalApp,parts,sheets,Home,Money,Files,You,Side,AskCard,ReviewAsk,Tasks}.jsx and
  src/clientapp/forms/*.
- Agent C (blocks): src/clientapp/portal/blocks.jsx, src/clientapp/portal/Project.jsx, the builder's steps editor
  (src/pages/AdminPortalBuilder.jsx, src/lib/portalBuilder.js, src/components/portal builder pieces).
- Agent D (tests): scripts/preview-parity-test.mjs, scripts/preview-parity-guard-proof.mjs, and the four updated tests.
- Agent E: reviews each diff, edits nothing.

## Decisions

1. The planner preview (/preview/planner/:id) keeps its own page and note: the job's frame is the portal's; the planner is a
   link out of her app and opens normally.
2. `__BUILD_SHA__` already existed in vite.config.js (fallback 'dev'); the frame reads it and says "local" for 'dev', so no
   new define and no env var.
3. The preview's TeamLinkCard never reads the PIN (share_view_pin is a read that only her session may make): the PIN shows
   as dots and Show stays disabled. Every other control is drawn.
4. Main's review ask (account.review) draws Send review as secondary: on Main, Needs you owns the screen's one filled button
   (portal UX fixes, decision 6), and sharon-walk's one primary check found the second one. A business Home keeps it primary.
5. The frame's iframe sets `max-width: none`: the kit's global `max-width: 100%` on replaced elements clamped it to the box,
   so a phone at 390 was 364 wide. The iframe is now exactly the device and only the transform scales it.
6. Agent C's step line editor is a Textarea, and `line()` in the sanitizer flattens newlines: a line is one line, so a newline
   Rob types becomes a space on save, the same as every other block line.
7. Two verbs beyond the five: Sign out says "sign out" and Settings and the push switch say "change this" (reviewer E's nit:
   "Sharon would send this here" read wrong on a sign out). Every other write uses the five.
8. The admin warm-up in src/main.jsx skips every preview path: GET /api/admin/submissions and /settings tidy as they read, so a
   preview opened on a device signed in to the CRM wrote to the database (agent D's parity test caught it).
9. `/tasks` is a preview tab path (Preview.jsx, isPreviewPath, the frame's tab list): her Tasks screen previews like the rest.
10. The Steps card's gap is pinned with `.pa-sec.pa-steps` (8px): with one class each, `.pa-sec`'s 12px won in her app and
    `.pa-steps`'s 8px won on the admin host, by the order the style sheets landed. Her Steps card is 4px tighter than before.
11. The team link card in the preview draws Text it to my team as her sms: link and Copy as her button, both enabled; a tap shows
    the toast and sends or copies nothing. Show is enabled and shows the dots.
12. The frame's bar scrolls with the page (no sticky header): the layout audit counted a sticky opaque bar over the page at 390
    as an overlay problem on both preview screens. Fixed in the layout, not the audit.
13. Preview frame fix: production blocked its own frame. vercel.json's catch-all sent X-Frame-Options DENY and frame-ancestors
    'none' on every response, the ?bare=1 page included, and `vite preview` applies no vercel.json header, so no local test saw it.
    The Vercel docs do not say which of two matching header rules wins for one key, so the rules are made exclusive instead of
    ordered: X-Frame-Options left the no-condition catch-all; it is DENY on every path of every host but the admin's (`missing`
    host), DENY on the admin host's catch-all, whose source is now `/((?!preview/|admin/preview/).*)`, and SAMEORIGIN only on two
    admin-host rules, `/preview/(.*)` and `/admin/preview/(.*)`, whose CSP is the admin CSP with frame-ancestors 'self' and no
    other change (the build's sha256 pin is a replace over the whole file, so it moves the preview rule's hash too). The preview on
    any other host keeps DENY and 'none'. scripts/headers-test.mjs (76 checks, in preship) resolves the rules as the platform
    reads them and also asserts no header is set by two rules on one request; scripts/headers-guard-proof.mjs puts 4 faults back.
14. The frame fails loudly: the bare page posts { type: 'preview-ready' } to the parent once, same origin only; the frame checks
    event.origin and the source window. No ready message within eight seconds of a load (a blocked header, a crash) and the stage
    shows one line, "The preview could not load. Open it in a new tab", the link being the iframe's own ?bare=1 URL. The parity
    test holds both: a good load shows no line after nine and a half seconds, a bare page that never answers shows it.
