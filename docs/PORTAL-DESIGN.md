# Client portal: the product rules, the module registry, the security model

Read this before touching the portal. Prompt 1 built the shell; prompts 2 to
4 add cards by adding registry entries and nothing else. The client app job
moved it to app.visualizeclients.com behind the client's code, and the
portal revamp (below, "The app") redrew it as an app; the registry and the
gates are unchanged. What each screen does and how it behaves is
docs/portal-approved/SPEC.md and docs/CLIENT-APP-UX.md; where each part
lives is docs/PORTAL-NEXT-DECISIONS.md.

## The product

One link per client, `https://app.visualizeclients.com/c/<token>`, which sets
their code; after that they sign in with it. Each card is a module. A module has three states on
the CRM side: Off, On, Auto. Auto is the default and means render only when
there is something to show. A new client sees two or three cards; a Growth
retainer client sees many. An empty card never renders; the home never shows
a placeholder, a coming soon or a fake item. The old PIN per client is not
asked any more: a signed in session counts as unlocked.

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
| files | any project of theirs has deliverables, the active ones first, then the delivered: each group carries its own `unlocked`, so what they paid for stays open beside a new project's locked files; names only until that project is paidInFull (every line paid, or delivered with no open line), then every link, with the newest paid project's Drive folder; the card's own `unlocked` and `line` are the project they are in (filesProject); the gate runs inside resolve, a locked row is `{ label }` |
| brand_kit | a brand (or combined) project is delivered and the record has at least one brand colour; the mark, the colours (name and hex) and brand.fontDisplay / fontBody |
| pay | the oldest open invoice Rob has sent across the client's non retainer projects (a payment plan swaps in its next installment, once he sent it); the rows are Card or Apple Pay (the invoice's own Stripe link, made when its email goes out and stored as payUrl, else settings.profile.payMethods.stripe with the amount in the row's line), Cash App (the cashtag, amount filled), Venmo (the username, amount and label filled), Zelle (the address with Copy); a method with no identifier is left out; past due is a quiet flag; gone once paid, and the next read answers `paid: true` once (portal.lastPaidSeenAt, server stamped) |
| plan | a project has `plan.months` and an unpaid installment: Payment n of m, the next date and amount, a dot per installment, the unlock line |
| retainer | lead.retainer is active with a plan pricing.js knows (name, price, renewal from nextBillAt or the bill day, the 30 day notice, Message Rob); paused is `{ mode: 'paused', name }` and nothing is offered; else, after a delivered project, the one offer (Site Care for web, Content Kit for brand, Growth for both) when settings.profile.retainerLinks[id] is set; never two |

## Auto rules (prompt 3)

The token pages as cards: concepts and the review link open their page with
that page's own token (never a new one) plus `?from=portal` and nothing
else. The planner is a page of the portal, so its card's url is `/posts` with
no token. The other pages' own door answers `back`, the
owning client's portal path resolved on the server from its portal.token;
the shared client bar (src/components/ClientPageChrome.jsx,
`portalBackHref(search, back)`) shows one Back to your portal chip only
with both. That is the back chip contract: the param, the server resolved
path, one chip, nothing else changes, and a portal token never rides in
another page's URL (portal-test asserts it on every card and the Send
portal message, and the guard proof cuts it).

| Module | Shows when |
|---|---|
| planner | lead.planner.enabled with its token: this week's posts (the studio's Monday to Sunday), how many are in review, the ads live; the same rule puts Posts in the menu |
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

With nothing waiting, Home says You're all caught up and what I am on now,
only when there is a real current step. Nothing of the portal is drawn until
the app knows who they are, then there is one wait for the page they opened
("How the app opens", below); a repeat visit in the same session paints the
last answer from memory and reads again; offline, a quiet line says
"You're offline. Showing what was saved." over the cards it has. A print order
has a confirm step and thirty seconds of Undo before the request goes (flushed
with sendBeacon if the tab closes, and before Sign out); a site change goes
when they tap Send; a final approval asks once more and is final.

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
| POST push_on `{ subscription }` / push_off `{ endpoint }` | this device's row (role client, the account's home lead) saved or removed; the device count on the record | 10 a day (rate:ppsh) |
| POST tour `{ step }`, `{ finish: true }` or `{ skip: true }` | the walkthrough's memory, once an account, on the home lead: `portal.tour`, fixed step ids, `$set` only, nothing after finishedAt; it pushes nothing and logs nothing | 120 an hour (rate:ptour) |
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
with everything new in one message, never more than one per business per
six hours (portal.lastClientPushAt). The devices are the account's home
lead's, so a linked business rings them too and opens its own page (/b/:id);
a business they cannot see pushes nothing. The tick runs after the writes that
can add a key (the lead route on checklists or portal, the project route
on deliverables, invoices, stage or delivery, the invoice email, a Stripe
payment) and the reminders cron sweeps every client with a device, never
between 9 PM and 8 AM New York. The
CRM's Portal card shows a bell when a client has a device.

## The card order

Encoded as each module's `order`, for a page that draws several cards (Home
picks its own, below): needs_you 10,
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
3. Give the card a tab in `CARD_TAB` (src/shared/portalCards.js: Home if it asks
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

The page the client opens is src/clientapp/portal/: PortalApp.jsx is the one
shell, routes.js every path, Home, Project, Money, Files and You the pages,
screens/ what opens over them, sheets.jsx the sheets; tokens only. It is dark
only, in the CRM's look and type: the --v tokens under its own `.lay-root`
with `data-v-type="crm"`.

- **The pages** are Home, Posts, Project, Money and Files in the glass pill
  (/, /posts, /project, /money, /files); on a page Rob built his own tabs, with
  Posts second. Posts draws only when that business's planner is on and not
  switched off, and it is never a layout tab. The red round button is Message
  Rob on every page. You (/you) opens from the round mark.
- **Everything else opens over a page**, focused: Back and a title, no menu,
  the screen's buttons in a bar at the bottom. Over Home: /needs, /approve/:id,
  /task/:id, /ask/:id, /call, /updates, /forms/:id. Over Posts: a review, a
  post and Your ideas. Under You: Alerts, Order more prints, Refer someone,
  Leave a review, Settings. /tasks is the old name of /needs.
- **Home** is where things stand and the next thing: the greeting and one line
  ("5 things need you."), one card for the first item with its reason or due
  date and one filled button, "4 more things" to the list, at most three small
  cards with no buttons in them (`homeCards`: the project's step, a call within
  seven days, posts going out this week, a payment that is not already the
  next thing), then Latest from me and See all. No form, ask, review box or
  row of quick buttons is on Home. A call is the next thing only from ten
  minutes before it.
- **Needs you** (/needs) is the one list of what I need, in the one order
  (`orderNeeds`, src/shared/portalNeeds.js and its mirror): late first, then the
  soonest due, then posts and approvals, then the rest, the review last. Posts
  are one row a business. Under it Your tasks, their own list, with Add a task,
  and the tasks Rob shares, read only.
- A post they put up today (approved, not an ad, its day today in New
  York) is one item, `putup`: "Put up today's post" opens that post, two or
  more open Posts, and the menu's Posts number counts it with the ones that
  wait for a yes.
- **Your tasks** is a small row at the foot of Home's one large thing while
  something on their own list is open. Its number is `tasksOpen` on GET (no
  key at 0), so Home reads nothing more for it.
- **Project**: where we are (each stage opens its line), Your requests, what
  you get, the website, then Things you approved and Your answers, closed.
  **Money**: what is owed and Pay once, the plan, what is paid, what renews.
  **Files**: the newest, the folders closed, the brand kit. There is no client
  side "I paid" control and no receipt.
- **After approve, pay or send** a Done screen says what happened and what is
  next. A final approval asks once more, a post does not.
- `portalFeed` (the registry) builds the updates on read from stamped fields
  only: createdAt, a revision round's at, deliveredAt, a paid line's paidAt,
  an approval's requestedAt and respondedAt. There is no feed collection and
  no invented event.
- **Alerts** (under You) turns this phone on or off through the portal's door
  and holds the planner's three switches, once per business that has posts,
  through the planner's door. It is the only place they show.
- On the CRM a waiting request is a row on the record's Portal card,
  "<business> asked for <time>", with Book it (the lead PATCH: the meeting
  through bookMeeting with the slot checked again, clearRequest and the
  Confirm call task done, one write) and Not this time. Neither invites
  anyone; the invite stays the Invite sheet's. Their messages show newest
  first on the card and all of them in the Portal sheet. The same card has the
  walkthrough's line (not started, 3 of 7 done, finished or skipped and the
  day) with Show it again behind a confirm (PortalTour.jsx), on the home lead
  only.
- Rob's preview (/preview/portal/:id, its paths and /b/:biz) draws the same
  screens and controls and stamps nothing: a write says "Preview: <First> would
  ... here. Nothing was sent or saved." /preview/planner/:id opens it on Posts.

**How the app opens.** Nothing for half a second, then the page's own
skeleton, "Still loading. Your connection looks slow." at five seconds and Try
again at fifteen: one wait, never three in a row. A phone that was signed in
draws its frame at once (names, initials, colours and the menu's words; nothing
else is kept, and Sign out, a 401 and Reset code clear it with what the phone
knew of their tips).

- **The welcome** is the hello over Home, once for each part of the day on a
  phone: the greeting and one true line, up to 1.2 seconds, then it slides up. A
  tap, a key or a scroll skips it, Reduce motion has none, and a push, a link or
  Back never plays it.
- **The first welcome** (FirstTime.jsx) waits for them right after they set
  their code: Show me around or I'll look around first. Once an account.
- **The walkthrough** (src/clientapp/tour/) leads Home until it is finished: only
  the steps they have, each on the real screen with a slim bar and a white ring
  on the control, done when they do the thing. What they practise on never
  leaves the browser. You has Show me around again. Tips wait until it is done.
- **Rob's preview** has one Welcome control in its bar: morning, afternoon, evening
  or first time, played over their Home. It sends and keeps nothing.

Tests: scripts/portal-app-test.mjs (the pure half), portal-test (the doors),
portal-guard-proof (a cut per guard), portal-crm-test (the record's side,
pure), portal-less-ui-test (Home and what opens over it), portal-posts-ui-test
(Posts), portal-tour-test (the walkthrough's memory), portal-practice-test
(practice and the first welcome), client-app-ui-test (the
app in a browser at 390 and 1280).

## Forms (custom forms job)

Rob sends a form from the record (docs/FORMS-CONTRACT.md); the client fills it in here, in the app, behind the code like
everything else. The door is the portal's own, four POST actions (form_get, form_save, form_submit, form_reply), the lead from
the session only.

- Needs you: one row per open form, with "n of m answered" and its due day when it has one; Home shows it when it is the next
  thing. A form already sent is under Your answers on Project, with Send changes or Send more.
- The form (/forms/:id, focused, Back to Home): the round note in change mode exactly as the door gives it ("This uses round 2
  of 2.", or the extra round line with its price); repeat groups (Change 1, Remove, Add another change, or Add another answer
  in collect mode, at most twenty); the page picker from the project's real pages, else, with a site link, Home page, Whole site and the pages this
  client already named on an earlier change, else free text; photos
  through the same upload path as Ask for a change; priority chips; the answers Rob already has filled in (the business
  name, the hours, the colors, the contact); it saves itself as they type; the send button names the count ("Send 3
  changes to Rob"). A missing answer is marked where it is; Testimonials will not go without its Okay to post box.
- Project: Your requests, each with its status (New, Working on it, Need more info, Done); Need more info shows "Rob asked:"
  and a reply box, and the reply moves it to Working on it.
- Pushes: Rob has a question (no text) and A form is due tomorrow (the day before at 9:00 New York, once per form).
- The Ask for a change sheet is unchanged for the client; on the server it now also writes a one change request row, so the
  change shows in Rob's Requests beside the form ones.
- Rob's preview (/preview/forms/:id) draws the form as they see it and saves, sends and uploads nothing.

## The builder (portal builder job)

One client can own more than one business and still has one app and one code. The record that holds the code is the home; the
other businesses are linked leads (`portal.homeId`, `portal.shown`), listed in order on the home's `portal.businesses`. Each
business has its own portal, built from blocks; with two or more shown businesses the app opens on a Main portal first. The
calls made along the way are docs/PORTAL-BUILDER-DECISIONS.md.

**What the client sees.**
- All businesses, the Main portal (two or more shown businesses): the greeting, Rob's intro line when he wrote one, then its
  blocks. The default is Needs you and Businesses; a call card or a Book a call button is there only when Rob put it there. A
  stored page he never touched counts as the default (`mainUntouched`). It has no Posts of its own: /posts there opens the home
  business's.
- Needs you: the next thing across the businesses with that business's badge, one filled button, and the rest behind "4 more
  things"; "You're all caught up" when empty. It is the one thing pooled across businesses; everything else in a business reads
  only that business's records. A tap opens the item right there and Back returns to All businesses.
- A business card: badge, name, status, and the pill in the same top right spot on every card ("2 things for you" in a red
  tint, "All set" in green).
- A business portal (/b/:id, its tabs /b/:id/t/:tab): the 4px colour bar, the business switcher (a plain name with one
  business), the status, the tab's blocks; the glass tab bar only with two or more pages, Posts among them; Message Rob on every page.
  A page Rob built keeps his blocks in his order; the greeting and the next thing go above them and the frame drops its copy of
  what his blocks already show. A business with no layout draws the plain pages.
- The pay sheet: the amount at 34px, the invoice line, Pay with card or Apple Pay, rows for Zelle, Cash App and Venmo, and
  "For Zelle, Cash App or Venmo, I mark it paid as soon as it lands." There is no I paid control.
- The form block: one closed row ("6 of 12 answered", Continue) that opens in place, or open from the start with Rob's Start
  open switch (off by default). Collected and the team link are inside it, once it is open.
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
32/700 and the intro at 15; a business's top is the switcher (below) with the badge and the short name, and the status at 13. The tab bar is a 64px glass pill 22px over the safe area, a 20px icon over an 11px label, up to five pages (four
tabs and Posts), the current one filled with aria-current, and the 64px Message Rob beside it; one page draws no pill. Sheets
rise to 88% at most with a grab handle, drag to close and the primary pinned. Pull to refresh on every Home; a business pushes in from the right;
offline, the line "You're offline. Showing what was saved." with the time of the last read.

**A tablet (768 to 1023).** The content 560 and centred, the tab bar 480.

**A computer (1024 and up).** Portal revamp 2 (docs/PORTAL-REVAMP-DECISIONS.md) replaced the business rows with a business
switcher. The 264px side menu (src/clientapp/portal/Side.jsx) is: the switcher row (src/clientapp/portal/Switcher.jsx: one
button with the place's tile, its name at 17/600 on one line and an up/down chevron, and the panel button on its right that
folds the menu); the pages as rows, Posts second with how many wait for a yes, the current one a filled pill one surface step up
with aria-current; Needs you, a small label over one row per shown business (its tile, short name and a tabular count) that
switches to it, only with two or more shown businesses; then You and Message Rob (red, always). The updates are on Home. Settings
and Sign out live on You. No tab bar and no Fab. The switcher's menu (role menu, each item a menuitemradio with aria-checked)
lists All businesses first, only when the Main portal shows (two or more shown businesses), then each shown business with its
tile, name, Needs you count and a check on the current one; arrows, Home and End move, Escape and a tap outside close it with
focus back on the button, and a pick goes to `/` or `/b/:id` through the app's own routing. A hidden business never appears
(the door never sends one). With one business the switcher is plain text, no button and no chevron. On the rail it is the tile
alone, the name its aria-label and title. Under 1024 the same button is the top bar's left and opens a bottom sheet (the kit's
Sheet, `aria-haspopup="dialog"`); on a focused screen Back takes its place. With Main showing, All businesses leads the list
even before the Main read lands, so the switcher is never a dead end; opening it asks for that read again.

A 64px top bar holds the breadcrumb ("Legacy Therapy / Home", "All businesses / Home") and two icon controls, the bell (to
Alerts, /alerts) and the avatar (to You); never a filled button. Under it the page head: the title and one plain line: Home the greeting for the time of
day over how many things need them, Project, Money and Files a fixed line each (`PAGE_LINES`).
The content is at most 1040 with 32px sides. Home and every built layout are one card grid (`.pa-grid`): three columns with
16px gaps on a computer, one column in the same order on a phone; a card is 24px round, one surface step above the page, no
border and no shadow. Each block spans what its type sets (`blockSpan` in src/lib/portalApp.js, never placed by hand):
headings, text, dividers and Businesses 3; Needs you, a form, a picture, the review ask and approvals 2; everything else 1, and
a type the grid does not know 1; the grid packs dense so no hole is left, and the reading order stays Rob's. The next
thing leads. Posts puts the lists beside the calendar. Sheets become 520px centred dialogs; Escape closes them and focus returns to the opener. Every control has a
hover and a focus ring. Settings ends with "Made by Visualize." and no link is underlined.

**States, every size.** A skeleton shaped like each block, one line empty states, errors with Retry, and a 160ms fade and
rise on entry, off under Reduce motion.

## Asks, tasks, progress and the side menu (portal asks job)

- **What is asked of her is in Needs you**, not on Home: each open ask is a row that opens its own screen (the question, one
  box that saves itself, Send to Rob), each open form a row with "5 of 12 answered", and the review ask comes last, once her
  project is delivered and she has not reviewed (five stars, In your words, the consent, Send my review through the existing
  `review` action; after it, Paste it on Google when my Google review link is set). You has Leave a review as well.
- **Your tasks** (under the list on /needs; /tasks goes there): her tasks as real checkboxes (26px box, 44px target, Undo) and
  the ones Rob shares, read only. Add opens the Add task sheet: what needs doing, who is doing it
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
