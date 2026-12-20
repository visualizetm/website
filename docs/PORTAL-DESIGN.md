# Client portal: the product rules, the module registry, the security model

Read this before touching the portal. Prompt 1 built the shell; prompts 2 to
4 add cards by adding registry entries and nothing else. The client app job
moved it to app.visualizeclients.com behind the client's code, and the
portal revamp (below, "The app") redrew it as an app; the registry, the
doors and the gates are unchanged.

## The product

One link per client, `https://visualizestudio.org/c/<token>`. It opens a
home screen of cards. Each card is a module. A module has three states on
the CRM side: Off, On, Auto. Auto is the default and means render only when
there is something to show. A new client sees two or three cards; a Growth
retainer client sees many. An empty card never renders; the home never shows
a placeholder, a coming soon or a fake item. The client never logs in: the
token is the key. An optional four digit PIN per client (off by default)
gates only the cards flagged sensitive; the device remembers it for 30 days.

## The data

`portal` on the client record (call_leads), additive:

    { token, createdAt, regeneratedAt, sentAt, views, lastViewedAt,
      pin (a hash or ''), modules: { [moduleId]: 'off' | 'on' | 'auto' },
      template: 'brand' | 'website' | 'retainer' | '', documents: [], hours: '' }

The token is minted on the server only (api/_routes/call-leads.js, the same
rule as the planner and the review link: 24 characters, base64url, minted
when `portal` is first sent and on `{ regenerate: true }`, which kills the
old link; views and the stamps are never taken from a request). The PIN is
stored as a salted sha256 (never the digits) when the CRM sends
`{ pin: '1234' }`; `{ pin: '' }` clears it. `documents[]` is
`{ id, label, url, kind: doc | sheet | pdf | drive | link, addedAt }`, every
url through safeUrl.

## The module registry contract

`src/shared/portalModules.js`, mirrored byte for byte in
`api/_lib/portalModules.js` below `export const PORTAL_MODULE_IDS`
(scripts/portal-test.mjs asserts it). Each entry:

    { id, title, order, sensitive, defaultState, auto, fields, resolve(client, projects, settings) }

- `resolve` returns null (do not render) or the card's data. It reads the
  raw records and returns only what the page may see; the server runs it,
  then `cardOf` whitelists the result against the module's `fields` list, so
  a resolve that leaks a stray key still sends nothing extra.
- `auto` is one sentence saying when the card shows on Auto (the CRM shows it
  under the control).
- `sensitive: true` means the card's data is held back until the device has
  unlocked the PIN; the page gets `{ id, title, sensitive, locked: true }`
  instead. No prompt 1 module is sensitive; portal-test proves the gate with
  a test only module.
- `defaultState` is 'auto' for every module in prompt 1; `home` is always on
  and has no control.
- State logic (`portalCards`, reading `portalStateOf`: the stored state,
  else the module's defaultState; home is fixed on): off never renders, even
  with data; on renders only if resolve returns data; auto equals on. There
  is no way to render an empty card.
- A card never carries a raw phone or email: the contact card sends ready
  `sms:` and `mailto:` hrefs under `sms` and `mailto`, so the forbidden key
  check (below) holds for every module.

## Auto rules (prompt 1)

| Module | Shows when |
|---|---|
| home | always: the logo on the first brand colour (the Aperture on Visualize red without one), Hey first name, the newest active project's stage or All set, Made by Rob |
| contact | my phone or email is set in Settings, Profile (the Client portal card); the hours line from portal.hours, then settings.profile.hours |
| book | settings.profile.calendlyLink is set, else the CALENDLY_MEETING_LINK fallback through api/_lib/config.js meetingLink() |
| documents | at least one document on portal.documents |
| showcase | showcase.published is true |

## Auto rules (prompt 2)

Money cards (pay, plan, retainer) and files are `sensitive: true`: behind a
PIN they come as their title only until the device unlocks.

| Module | Shows when |
|---|---|
| needs_you (order 5, right after home) | an open checklist item marked Needs the client (`client: true`) exists on the client or an active project; each row is the text, the project and a button when the item has an https `url` |
| progress | any project exists: the newest active one, else the newest delivered; the stages as a track with the current lit and one line per stage in my voice |
| revisions | the newest active project is in its revisions stage: Round used of max; on the last included round the extra round prices from pricing.js EXTRA_ROUND |
| files | the project (newest active with deliverables, else newest delivered) has deliverables; names only until paidInFull (every line paid, or delivered with no open line), then every link with the Drive folder first; the gate runs inside resolve, a locked row is `{ label }` |
| brand_kit | a brand (or combined) project is delivered and the record has at least one brand colour; the mark, the colours (name and hex) and brand.fontDisplay / fontBody |
| pay | the oldest open invoice Rob has sent across the client's non retainer projects (a payment plan swaps in its next installment); the rows are Card or Apple Pay (the invoice's own Stripe link, made when its email goes out and stored as payUrl, else settings.profile.payMethods.stripe with the amount in the row's line), Cash App (the cashtag, amount filled), Venmo (the username, amount and label filled), Zelle (the address with Copy); a method with no identifier is left out; past due is a quiet flag; gone once paid, and the next read answers `paid: true` once (portal.lastPaidSeenAt, server stamped) |
| plan | a project has `plan.months` and an unpaid installment: Payment n of m, the next date and amount, a dot per installment, the unlock line |
| retainer | lead.retainer is active with a plan pricing.js knows (name, price, renewal from nextBillAt or the bill day, the 30 day notice, Message Rob); else, after a delivered project, the one offer (Site Care for web, Content Kit for brand, Growth for both) when settings.profile.retainerLinks[id] is set; never two |

## Auto rules (prompt 3)

The token pages as cards: each links to its page with that page's own
token (never a new one) plus `?from=portal` and nothing else. The page's
own door (the planner, concepts and review GETs) answers `back`, the
owning client's portal path resolved on the server from its portal.token;
the shared client bar (src/components/ClientPageChrome.jsx,
`portalBackHref(search, back)`) shows one Back to your portal chip only
with both. That is the back chip contract: the param, the server resolved
path, one chip, nothing else changes, and a portal token never rides in
another page's URL (portal-test asserts it on every card and the Send
portal message, and the guard proof cuts it).

| Module | Shows when |
|---|---|
| planner | lead.planner.enabled with its token: this week's posts (the studio's Monday to Sunday), how many are in review, the ads live |
| concepts | the newest concept set with a token that is sent or later and not archived: its state (Waiting on you, Changes requested, Approved), the first direction's first image; an approved set sinks below the documents (`_order`) |
| review | the newest non retainer project has deliveredAt, reviews.visualize.token exists, and no pending or approved testimonial yet |
| their_reviews | reviews.nfcCard or a Google review link: the link with Copy, its QR (the shared encoder drawn on the page), the count line ("19 reviews, up 7 since we started" only when the diff is positive). Never the Visualize review |
| meetings | the next active Calendly event under the client's email (api/_lib/calendly.js, cached fifteen minutes per client under rate:pcal); the time in the device's zone, Join, Add to calendar (a .ics built on the page) |
| approvals | at least one pending item on portal.approvals; an answer stays seven days; Approve or Request changes post to the approve door |

`resolve` may take a fourth argument, `ctx`, the bag the route fills beside
the records: `{ posts, sets, todayKey, meeting }`. A resolve may return
`_order` to move its card for one state; `portalCards` reads it and
`cardOf` never sends it.

## Auto rules (prompt 4)

| Module | Shows when |
|---|---|
| reorder | the client has had print: a delivered print order, or a delivered package that carried print (PRINT_PACKAGES: Brand Complete and Web Complete a card run, Launch an NFC card and stickers, Build all three). Five quick picks priced from pricing.js, theirs first, a quantity each (1 to 500), a note, the confirm and the thirty second undo |
| site_changes | an active Site Care or Growth retainer and a website project (kind website, web or combined): the ask up to 600 characters, one picture through the Cloudinary preset (8 MB, the studio's cloud only), the last three asks with Open or Done |
| referral | any delivered non retainer project: the link with the code (the published showcase slug, else the first ten characters of the portal token), Copy and Share |
| notifications | always offered: one switch for web push on this device; the page hides it on a browser without a service worker, PushManager or Notification |

The empty home: when nothing but the always offered cards (home, contact,
book, notifications) rendered, the page shows one card, Nothing needs you
right now, with the contact buttons, and nothing else (`homeIsEmpty` in
src/lib/portal.js; regression 26d). The shell paints at once and the cards
stream in behind a skeleton; a repeat visit in the same session paints the
last payload from memory and reads again; offline, a quiet line says
"You're offline, showing what I had" over the cards it has. A costly
action (an order, a site change) has a confirm step and thirty seconds of
Undo before the request goes (flushed with sendBeacon if the tab closes);
an approval has a confirm step and is final.

## The modules

| id | order | sensitive | default | prompt |
|---|---|---|---|---|
| home | 0 | no | on (fixed) | 1 |
| needs_you | 10 | no | auto | 2 |
| pay | 20 | yes | auto | 2 |
| plan | 25 | yes | auto | 2 |
| approvals | 30 | no | auto | 3 |
| concepts | 40 (approved 155) | no | auto | 3 |
| planner | 50 | no | auto | 3 |
| progress | 60 | no | auto | 2 |
| revisions | 70 | no | auto | 2 |
| meetings | 80 | no | auto | 3 |
| site_changes | 85 | no | auto | 4 |
| files | 90 | no | auto | 2 |
| reorder | 95 | no | auto | 4 |
| brand_kit | 100 | no | auto | 2 |
| review | 110 | no | auto | 3 |
| their_reviews | 120 | no | auto | 3 |
| referral | 125 | no | auto | 4 |
| showcase | 130 | no | auto | 1 |
| retainer | 140 | yes | auto | 2 |
| documents | 150 | no | auto | 1 |
| book | 160 | no | auto | 1 |
| notifications | 165 | no | auto | 4 |
| contact | 170 | no | auto | 1 |

## The routes

One public door, `/api/portal?token=<token>` (api/_routes/portal-public.js,
behind the shared limiter, every request value cast):

| Method and action | Does | Limit per token |
|---|---|---|
| GET | `{ client, cards, pinned, unlocked, paid }`; counts a view at most once an hour (rate:pview) and writes one view event to the activity ring | |
| POST pin `{ pin }` | checks the PIN, answers a thirty day HMAC unlock | 5 per 15 min (rate:ppin) |
| POST approve `{ id, decision, note }` | answers one pending approval on this record; a task and a push to Rob | 20 an hour (rate:papp) |
| POST reorder `{ items: [{ id, qty }], note }` | one Print Order (status new, source client), a task, a push to Rob | 5 a day (rate:prdr) |
| POST site_change `{ text, image }` | a task with the note and the picture link, a line in portal.siteChanges, a push to Rob | 10 a day (rate:psite) |
| POST push_on `{ subscription }` / push_off `{ endpoint }` | this device's row (role client, leadId) saved or removed; the device count on the record | 10 a day (rate:ppsh) |
| POST tap `{ card }` | one tap event in the activity ring (a registry id only) | 120 an hour (rate:ptap) |
| GET `?view=times` (portal revamp) | `{ slots }`: Rob's open start times (api/_lib/openTimes.js), nothing else: never a title, a source or another client's data | 60 an hour (rate:ptimes) |
| POST message `{ text }` | 1 to 1000 characters, tags stripped, into portal.messages (the last fifty, `$push` with `$slice`); a task "Reply to <business>" on the Portal list and a push | 20 a day (rate:pmsg) |
| POST call_request `{ start }` | the start must be one of the open times, checked again at the write and against Google busy; portal.callRequest `{ start, at, taskId }`, one at a time (a second while one waits is 409 pending); a task "Confirm call with <business>" and a push. It never books, never writes Google and never invites | 5 a day (rate:pcall) |
| POST review `{ rating, text, consent }` | the review link's own `submitReview` (api/_routes/review-public.js) on this record, keyed by its review token: the honeypot, the rating, twenty to eight hundred characters, consent true or false, pending | the review link's own (rate:rsub10, rate:rsubday) |

The record fields the doors write and the lead route only carries forward
(never from the body): portal.views, lastViewedAt, lastPaidSeenAt,
siteChanges, activity (the last fifty events, views and taps per card, no
PII), pushDevices, pushAt, pushSeen, lastClientPushAt, messages and callRequest
(the portal revamp; the CRM clears callRequest with `{ clearRequest: true }`
and nothing else).

## Push rules

A client's device is a push_subscriptions row with role client and the
client's leadId; `sendPush` (Rob's) reads rows without that role and
`sendClientPush` reads one client's. Pushes to a client are batched in
api/_lib/clientPush.js: the keys that can earn one (an open client task,
a pending approval, the files project once paid in full, a sent unpaid
invoice) are diffed against portal.pushSeen; anything new earns one push
with everything new in one message, never more than one per client per
six hours (portal.lastClientPushAt). The tick runs after the writes that
can add a key (the lead route on checklists or portal, the project route
on deliverables, invoices, stage or delivery, the invoice email, a Stripe
payment) and the reminders cron sweeps every client with a device. The
CRM's Portal card shows a bell when a client has a device.

## The card order on the home

Encoded as each module's `order` (home is always first): needs_you 10,
pay 20, plan 25, approvals 30, concepts 40 (an approved set 155), planner
50, progress 60, revisions 70, meetings 80, site_changes 85, files 90,
reorder 95, brand_kit 100, review 110, their_reviews 120, referral 125,
showcase 130, retainer 140, documents 150, book 160, notifications 165,
contact 170.

## The approve door

`POST /api/portal?token=xxx { action: 'approve', id, decision: 'approved' |
'changes', note }`: the item must be on this token's own record and still
pending (another client's id is a 404, a second answer a 409), changes
needs a note (tags stripped, 400 characters), twenty answers an hour per
token (rate:papp). The answer writes the item, a Next up task on the
client's Portal list due today at five, and a push to Rob.

## Templates

Brand, Website, Retainer. Choosing one sets `portal.modules` to that
template's map (`PORTAL_TEMPLATES`); every map is all Auto (Brand: pay, plan, progress, revisions, needs_you, files, brand_kit, retainer, concepts, review, approvals; Website: the same without brand_kit, plus meetings; Retainer: pay, retainer, needs_you, planner, their_reviews, meetings, approvals; plus the prompt 1 cards), and
later prompts put their modules into the maps where they belong.

## The security model

- The token is the whole credential: no token, a malformed one, an unknown
  one, a regenerated one and a deleted record are the same 404 body.
- The public door rides on api/showcase.js (vercel.json rewrites /api/portal
  to /api/showcase?r=portal; api/_routes/portal-public.js), like the planner,
  the concepts and the review link: no new function. GET resolves the token
  to `{ client: { firstName, business, logoUrl, brandHex }, cards: [...],
  pinned, unlocked }` and counts a view at most once an hour per token
  (rate:pview). POST
  `{ action: 'pin', pin }` checks the PIN, five tries per fifteen minutes per
  token (rate:ppin), and answers a signed unlock token (an HMAC over the
  token and an expiry, SESSION_SECRET, 30 days) the page keeps on the device
  and sends as `?unlock=`; a sensitive card's data goes out only when it
  verifies. The unlock is bound to the token, so a regenerate kills it too.
  The PIN hash is sha256 over the session secret and the digits, the same
  function in call-leads.js and portal-public.js.
- Nothing leaves the server that the registry did not whitelist; the page
  never receives a raw client or project record. scripts/portal-test.mjs
  fails if any card payload carries _id, email, phone, purchases, invoices,
  notes, checklists, ledgerId, note, stripeEventId, schedule, link or
  deliverables, and that every card carries only its module's fields; a locked
  files payload is asserted free of every link.
  scripts/portal-guard-proof.mjs cuts each guard out in turn (28 guards) and
  requires its check to fail.
- Every string the CRM stores is capped and every url goes through safeUrl.

## How to add a module (prompt 4)

1. Add one entry to `src/shared/portalModules.js` with id, title, order,
   sensitive, defaultState, auto, fields and resolve; copy the file's body
   into `api/_lib/portalModules.js` below PORTAL_MODULE_IDS (the test checks).
2. Put the id into the template maps where it belongs.
3. Give the card a tab in `CARD_TAB` (src/lib/portalApp.js: Home if it asks
   the client to act, Project if it is about the work, Money if it has an
   amount, Files if it is a file, else You) and draw it in that screen
   (src/clientapp/portal/), built from src/ui and the --v tokens, phone
   first, 44px targets, with its empty state and its preview (no write
   control when readOnly).
4. Give scripts/portal-test.mjs one fixture that renders it and one that
   does not, and a line in the whitelist check.
5. Add its audit screen entries (scripts/audit-screens.mjs, marketing: true).
Nothing else changes: the route, the CRM card's controls and the page's
shell read the registry.

## The app (portal revamp)

The page the client opens is src/clientapp/portal/ (PortalApp.jsx, the
shell; Home.jsx, Project.jsx, Money.jsx, Files.jsx, You.jsx, the screens;
sheets.jsx, the four sheets; parts.jsx, the shared pieces; portal.styles.js,
tokens only). It is dark only, in the CRM's look and type: the --v tokens
under its own `.lay-root` with `data-v-type="crm"`, a 480px column on a
computer. The old page, src/pages/Portal.jsx, is gone.

- Four tabs in the glass pill, Home, Project, Money and Files, each a path
  (/, /project, /money, /files) and a root in `portalParentOf`
  (src/shell/backTree.js); You (/you) is a sub screen of Home, Settings backs
  to You, a sheet is never an entry. The red Fab is Message Rob on every tab.
- Tabs only group resolved cards: `cardsByTab` over `CARD_TAB`
  (src/lib/portalApp.js). `portalCards()` stays the one source; nothing on a
  screen decides whether a card exists.
- Home: the client mark, the business and a person button to You; Hi and the
  first name at 30px and one status line; Next up from you (`nextUpFrom`:
  an approval opens Project, an open invoice opens the Pay sheet, a needs_you
  task its link), You're all set with Open your files and Leave a review
  when nothing is due and the work is delivered; Your project (the segmented
  bar, Now, the percent); Your next call (Join, the waiting request line, Book
  a call); the quick actions Pay and Ask for a change; the planner line; From
  Rob, the last five events from `portalFeed`.
- `portalFeed` (the registry) builds the feed on read from stamped fields
  only: createdAt, a revision round's at, deliveredAt, a paid line's paidAt,
  an approval's requestedAt and respondedAt. There is no feed collection and
  no invented event; a stage change and a ticked deliverable carry no stamp
  and are not events.
- Project: Needs your OK (the artwork through safeHref, Front and Back when
  the approval has a back image, Approve and Ask for a change, both the
  approve door), Where we are, Revisions ("{used} of {max} rounds used"),
  What you get (`included`: label and done, never a file link), Your website.
- Money: the invoices card (paid of the total, a bar, one line, rows keyed by
  their place, Pay on an open row), the plan, the retainer and After launch
  (the plans from src/shared/pricing.js, Ask about this). No Receipt: no
  receipt link is stored anywhere. There is no client side "I paid" control.
- Files: locked until paid in full (the folder names show Locked), the brand
  kit (a swatch copies its hex, Save your logo through src/lib/share.js),
  documents as rows.
- You: How did I do? (the review action), Alerts (the push doors), the
  reorder, the referral, Add to Home Screen once, Settings, Sign out.
- Sheets: Message Rob (the message action, Text me and Email me), Ask for a
  change (the approval's name, Website, Something else: an approval goes to
  approve with its reason, Website to site_change when the plan has it, else
  message), Book a call (the open times, Ask for this time, Calendly as the
  fallback), Pay (Card or Apple Pay, Zelle, Cash App, Venmo with Copy).
- On the CRM a waiting request is a row on the record's Portal card,
  "<business> asked for <time>", with Book it (the lead PATCH: the meeting
  through bookMeeting with the slot checked again, clearRequest and the
  Confirm call task done, one write) and Not this time. Neither invites
  anyone; the invite stays the Invite sheet's. Their messages show newest
  first on the card and all of them in the Portal sheet.
- Rob's previews (/preview/portal/:id and its tab paths) draw the same app
  with no Fab, no quick actions and no write control, and stamp nothing.

Tests: scripts/portal-app-test.mjs (the tabs, Next up, the bar, the change
areas, the links and the feed), portal-test (section 11: the three actions,
the open times read and the CRM's carry and clear), portal-guard-proof (a
cut per guard), portal-crm-test (the request and the messages, pure),
client-app-ui-test (the app in a browser at 390 and 1280).

## Forms (custom forms job)

Rob sends a form from the record (docs/FORMS-CONTRACT.md); the client fills it in here, in the app, behind the code like
everything else. The door is the portal's own, four POST actions (form_get, form_save, form_submit, form_reply), the lead from
the session only.

- Home: "Rob needs a few things", one row per open form with its one line intro, a Due pill when it has a date, and Fill it
  in (Finish the form when a draft is saved). A form already sent back that takes more answers stays below them as Send
  more, with no Due pill; with only those left the heading is Send Rob more. Nothing renders when no form is open.
- The form (/forms/:id, focused, Back to Home): the round note in change mode exactly as the door gives it ("This uses round 2
  of 2.", or the extra round line with its price); repeat groups (Change 1, Remove, Add another change, or Add another answer
  in collect mode, at most twenty); the page picker from the project's real pages, else, with a site link, Home page, Whole site and the pages this
  client already named on an earlier change, else free text; photos
  through the same upload path as Ask for a change; priority chips; the answers Rob already has filled in (the business
  name, the hours, the colors, the contact); Save and finish later keeps one draft; the send button names the count ("Send 3
  changes to Rob"). A missing answer is marked where it is; Testimonials will not go without its Okay to post box.
- Project: Your requests, each with its status (New, Working on it, Need more info, Done); Need more info shows "Rob asked:"
  and a reply box, and the reply moves it to Working on it.
- Pushes: Rob has a question (no text) and A form is due tomorrow (the day before at 9:00 New York, once per form).
- The Ask for a change sheet is unchanged for the client; on the server it now also writes a one change request row, so the
  change shows in Rob's Requests beside the form ones.
- Rob's preview (/preview/forms/:id) draws the form with no Save, Send, reply or upload.

## The builder (portal builder job)

One client can own more than one business and still has one app and one code. The record that holds the code is the home; the
other businesses are linked leads (`portal.homeId`, `portal.shown`), listed in order on the home's `portal.businesses`. Each
business has its own portal, built from blocks; with two or more shown businesses the app opens on a Main portal first. The
calls made along the way are docs/PORTAL-BUILDER-DECISIONS.md.

**What the client sees.**
- Main portal (two or more shown businesses): avatar and name, the greeting at 32px, the intro line, then its blocks. The
  default is Needs you, Businesses, the next call and Book a call.
- Needs you: a red count; the most urgent item with its title, the business badge, its due line and one full width verb
  ("Pay $150", "Done", "Review"); the rest as rows with a chevron; "You are all caught up." with a check when empty. It is
  the one thing pooled across businesses; everything else in a business reads only that business's records.
- A business card: badge, name, status, and the pill in the same top right spot on every card ("2 things for you" in a red
  tint, "All set" in green).
- A business portal (/b/:id, its tabs /b/:id/t/:tab): the 4px colour bar, All businesses (only with a Main portal), badge,
  name and status, the tab's blocks; the glass tab bar only with two or more tabs; Message Rob on every screen. A business
  with no layout draws today's four tabs untouched.
- The pay sheet: the amount at 34px, the invoice line, Pay with card or Apple Pay, rows for Zelle, Cash App and Venmo, and
  "For Zelle, Cash App or Venmo, I mark it paid as soon as it lands." There is no I paid control.
- The form block: title, Not started, In progress or Sent, a progress bar, and Start, Keep going or View what you sent.
- The tasks block: For you with N left and 26px boxes (task_done, with Undo), then What I am working on, read only: Rob's
  tasks marked Show it to them (`share: true`) as Up next, In progress (pinned) or Done.

**The blocks** (`src/shared/portalBlocks.js`, mirrored byte for byte in `api/_lib/portalBlocks.js`): a layout is at most four
tabs (home, tasks, money, files, calls, project or star icons) of at most thirty blocks. Your blocks are heading, text, button,
picture (the studio's cloud only) and divider; live blocks are card (a module, Rob's title and words over its own), form (a
form of this lead), tasks, projects, and on Main only needs and businesses. A button does one of calendly, link, form, pay,
message, call, text, request, upload, review, approve or business. `sanitizeLayout` is the only way Rob's writes get in; every
link goes through safeUrl. An empty live block renders nothing for the client and "Empty right now" on Rob's row.

**Rob's side** (/clients/:id/portal, a sub screen of the record, opened from Edit portal on the Portal card;
src/pages/AdminPortalBuilder.jsx over the pure src/lib/portalBuilder.js):
- The portals: Main (with two or more businesses), each business with its badge, status and Showing or Hidden, and Add a
  business (pick a client or lead, or make a new lead from a name and business). Linking refuses a lead with its own code,
  one already linked elsewhere, and a third level.
- Editing: Business details (show it, name, status, initials, six swatches plus their brand colour, Take it off this
  account) or Header text on Main (greeting and intro).
- Tabs · n of 4: chips, a dashed + Tab, Rename (name, icon, Delete this tab).
- On {tab} · n blocks: rows with icon, title and kind, Up and Down dimmed at the ends; a row opens its sheet (Title they see,
  Words under it, the button words, When they tap it, a link or a form where needed, Remove this block); Add a block opens
  the grid (Your blocks, Live blocks, Your templates).
- It saves itself (useAutoSave and the SaveChip): "Saved · {name} sees changes the next time the app opens". Save as a
  template copies the portal into `settings.portal.templates` (copied, never linked); Reset to default only unsets the layout.
- On a computer the client's app sits beside the builder (/preview/portal/:home, /b/:biz, /t/:tab, read only, following the
  portal and tab after each save); on a phone it is the Preview button in the top bar.

**The door.** Every read and action takes an optional `biz`, resolved by `accountLead` (no biz is the home; otherwise the
lead's homeId must be the home's id and shown must be true, the id cast; anything else is the one 404). `task_done { biz,
listId, itemId, done }` ticks only an item marked `client: true` on that lead or its projects, through the server's
completePatch, and pushes Rob as a form send does. Nothing else in a checklist is writable from the app.

## Phone, tablet and computer (portal fixes)

The calls behind this section are docs/PORTAL-FIXES-DECISIONS.md. Type is 32/26/20/17/15/13/11; cards are radius 20, one step
lighter than the ground, with no border and no shadow (shadows only on sheets and dialogs); buttons radius 14, pills 999.

**The brand colour** drives the 4px strip, the badge, the active tab's fill, progress and the Steps bar, and the primary
button, but the primary uses it only when white text on it reaches 4.5:1 (`brandPrimary` in src/lib/portalApp.js; the root's
`data-primary` says `brand` or `kit`); anything paler falls back to Red Deep. Message Rob is always red.

**A phone (under 768).** 20px sides and 14px between cards. Main's top is the avatar at 40, the name at 13, the greeting at
32/700 and the intro at 15; a business's top is Back "All businesses" (44px), the badge, the short name at 17/700 and the
status at 13. The tab bar is a 64px glass pill 22px over the safe area, a 20px icon over an 11px label, up to four tabs, the
current one filled with aria-current, and the 64px Message Rob beside it; one tab draws no pill. Sheets rise to 88% at most
with a grab handle, drag to close and the primary pinned. Pull to refresh on every Home; a business pushes in from the right;
offline, the line "You're offline. Showing what was saved." with the time of the last read.

**A tablet (768 to 1023).** The content 560 and centred, the tab bar 480.

**A computer (1024 and up).** Portal revamp 2 (docs/PORTAL-REVAMP-DECISIONS.md) replaced the business rows with a business
switcher. The 264px side menu (src/clientapp/portal/Side.jsx) is: the switcher row (src/clientapp/portal/Switcher.jsx: one
button with the place's tile, its name at 17/600 on one line and an up/down chevron, and the panel button on its right that
folds the menu); the pages as rows, the current one a filled pill one surface step up with aria-current; Needs you, a small
label over one row per shown business (its tile, short name and a tabular count) that switches to it, only with two or more
shown businesses; then a From Rob note card with the newest `portalFeed` line; You; and Message Rob (red, always). Settings
and Sign out live on You. No tab bar and no Fab. The switcher's menu (role menu, each item a menuitemradio with aria-checked)
lists All businesses first, only when the Main portal shows (two or more shown businesses), then each shown business with its
tile, name, Needs you count and a check on the current one; arrows, Home and End move, Escape and a tap outside close it with
focus back on the button, and a pick goes to `/` or `/b/:id` through the app's own routing. A hidden business never appears
(the door never sends one). With one business the switcher is plain text, no button and no chevron. On the rail it is the tile
alone, the name its aria-label and title. Under 1024 the same button is the top bar's left and opens a bottom sheet (the kit's
Sheet, `aria-haspopup="dialog"`); on a focused screen Back takes its place. With Main showing, All businesses leads the list
even before the Main read lands, so the switcher is never a dead end; opening it asks for that read again.

A 64px top bar holds the breadcrumb ("Legacy Therapy / Home", "All businesses / Home") and two icon controls, Alerts (to You)
and the avatar; never a filled button. Under it the page head: the title at 34 (30 on a phone) and one plain line: Home "Hi
<name>" over "Here's what needs you." or "You're all caught up.", Project, Money and Files a fixed line each (`PAGE_LINES`).
The content is at most 1040 with 32px sides. Home and every built layout are one card grid (`.pa-grid`): three columns with
16px gaps on a computer, one column in the same order on a phone; a card is 24px round, one surface step above the page, no
border and no shadow. Each block spans what its type sets (`blockSpan` in src/lib/portalApp.js, never placed by hand):
headings, text, dividers and Businesses 3; Needs you, a form, a picture, the review ask and approvals 2; everything else 1, and
a type the grid does not know 1; the grid packs dense so no hole is left, and the reading order stays Rob's. The hero is Needs
you: the count at 44/700, the top item, one button, the rest as rows; filled with the business colour when white text reads
on it (`brandPrimary`), else raised one more step with a 4px brand bar. Project shows each project's segmented bar and its
stages as chips; Money the Paid and Due now cards and Payments with All, Paid and Due; Files one card with a filter from her
own categories. Sheets become 520px centred dialogs; Escape closes them and focus returns to the opener. Every control has a
hover and a focus ring. Settings ends with "Made by Visualize." and no link is underlined.

**States, every size.** A skeleton shaped like each block, one line empty states, errors with Retry, and a 160ms fade and
rise on entry, off under Reduce motion.

## Asks, tasks, progress and the side menu (portal asks job)

- **Home leads with what is asked of her**: the review ask when her project is delivered and she has not reviewed
  (five stars, In your words, the consent, Send review through the existing `review` action; after it, Paste it on
  Google when my Google review link is set), then each open ask inline (the "Rob needs" pill, the question, a textarea
  that saves itself, Send to Rob), then the forms with their bar ("5 of 12 answered") and Start, Keep going or Look over
  your answers, then the rest of Needs you. The review card stays on You as well.
- **Your tasks** (/tasks, a focused sub screen of Home): her tasks as real checkboxes (26px box, 44px target, Undo) and
  "What Rob is on", read only, a filled circle when done. Add opens the Add task sheet: what needs doing, who is doing it
  (Me or Rob, a radio group), one help line, Add task. She ticks the ones she made for herself; never mine.
- **Progress you can tap**: every stage is a button (done green, now red, coming up grey); tapping one opens the panel
  under the bar with its line and, only when a stamp holds one, its date. The bar's fill moves on the motion tokens and
  stands still under Reduce motion.
- **The side menu** on a computer (1024 and up) collapses to a 72px rail of labelled icons with the panel button at its
  top ("Close the menu", "Open the menu"); the switcher is its tile alone, Message Rob is an icon, and the choice survives a
  reload (`vz-portal-side`).

## Collected and the share page (portal fixes)

**Collected** is the form block on a collect form: the count at 34px (the biggest thing on the card), "n from your team"
beside it, then rows of initials, the quote, the name and "from <sender>" or "from you", and Add one yourself. With Rob's Let
them manage it on, **Let your team add some** follows: the switch, the link, the PIN behind Show (read once when the card
mounts), Text it to my team (an sms: link with the link and the PIN, opened only by her tap), Copy link and PIN, and New PIN
behind a confirm with "A new PIN stops the old one right away. Your own code never changes." With the PIN off there is no PIN
row and the copy is the link alone.

**The share page** (/f/:token, no session): the badge, the short name and the title, "<first name> shared this with you.
Enter the PIN they sent you.", four boxes over one numeric input with the wrong and lock lines, then the form with a required
Your name and "Send to <first name>", then "Sent. Thank you." with Add another and I'm done. One column on a phone, a 480
card centred on a computer; no tab bar, no sidebar, no Message Rob. The draft stays on the device until it is sent.

**Rob's Share by link** (the form builder, collect forms only): Link on, PIN required, Let <first name> manage it, the link,
the PIN behind Show, the link buttons (Text it, Share, Draft an email through the Drafts rule, never the PIN in an email), New
link and New PIN each behind a confirm. The answers carry a From pill (the client, or Link · <sender>), a New dot until Mark
all seen, and Copy as prompt holds only answers with consent.

## The builder on a computer (portal fixes)

At 1100 and up the builder is three panes: her app list then the tabs (300), the blocks with the selected block's editor
inline under its row (440 at most), and the live preview with a Phone or Computer switch (a real iframe of the client's app
at 390 x 844 or 1280 x 800, scaled to its pane). Under 1100 it is one column, the editor in sheets and Preview in the top bar
opening a full screen preview with the same switch.
