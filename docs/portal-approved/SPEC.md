# The approved client portal: what to build

Rob approved this design on Dec 28, 2026. This file says how it behaves. The pictures say how it looks. Every agent reads section 0 and the sections its brief names.

## 0. How to read this folder

| Folder | What it is |
|---|---|
| `phone/` | 77 pictures at exactly 390 x 844. `1a` to `6c` are the screens, `-scrolled` is the same screen at its end, `walk-01` to `walk-21` is the walkthrough in order, `state-` is something that opens |
| `computer/` | 16 pictures at exactly 1440 x 900 |
| `code/screens.mjs` | Every screen's markup and words. It uses the portal's real class names (`pa-`, `v-`, `sh-`, `fm-`, `pl-`), so most of it maps straight onto today's components |
| `code/logic.js` | The behavior, the sample data and every line of text that changes (`CO` holds the walkthrough's lines) |
| `code/phone.css` | **Only what is new.** Everything not in it is today's real CSS, unchanged. `@S@` is the page's root |
| `code/computer.css` | Only what differs from 1024px up |
| `pictures/`, `fonts/` | The sample posts and logo for the fixture, and the correct Inter file |

- It is the target, not code to paste. Build with the repo's components, `src/ui` and `var(--v-...)`.
- The demo controls ("Open the app at real speed", "Try any four digits in this demo") are not part of the app.
- Damian, Northside Detailing and every post, amount and date are samples. They belong in the audit fixtures and nowhere else.
- Where the design shows a fact the server doesn't send, leave that line out and list it in the report. Never invent it.
- **Nothing disappears.** If a card, link or action exists today and the design doesn't draw it, it moves one tap deeper and gets a line in the map (section 12).

## 1. Foundations

**1a. The font is broken today.** `public/fonts/inter.woff2` holds 733 characters and "A" is the only plain letter or number in it, so the site, the CRM and the portal all fall back to the device's font. Add `fonts/inter-latin.woff2` from this folder as a **new file name** (`/fonts/` is cached for a year, so replacing the old file would not reach anyone), give it the latin unicode-range, and keep the old file as the extended range face. Point the preload and `scripts/fetch-fonts.mjs` at it. Add `scripts/font-test.mjs`: the Inter files must hold every letter, number and common mark, or preship fails. Every host's text will now measure differently, so run layout-audit everywhere and fix what moved by fixing the layout. The Barlow Condensed files have the same fault. Leave them and list it.

**1b. Sizes.** What they read or tap is 17px, supporting text 15, dates and small labels 13. Page title 30. The client app follows the phone's own text size setting: measure Apple's `-apple-system-body` in a hidden probe and scale the client app's type tokens from 1 to 1.35.

**1c. One filled button per screen.** Everything else is secondary, a row or a text link.

**1d. Words.** One name per thing: **Needs you** (anything I need from them), **Your tasks** (their own list), **From me** and **Latest from me** (updates), **Posts**, **Payments**, **Files**. Never: module, block, asset, pending, submit, simply, oops, please note. Rob writes as "I", never "we" and never "Rob needs". Buttons named Message Rob and Send to Rob keep those names. The reason comes first ("To finish your Services page, I need 5 or 6 photos"). Buttons say the result. Errors say what happened and what to do. No promised reply time.

**1e. Motion.** Opacity and transform, easing out, from the tokens, nothing with Reduce motion. A sheet rises once in 260ms. Things people do often barely move.

## 2. Posts is a page of the portal (4a to 4e, computer 1b)

- Paths: `/posts`, `/posts/review`, `/posts/<24 hex id>`, `/posts/ideas`, and the same under `/b/:biz`. Label **Posts**, second in the menu, calendar icon, with the count of posts waiting for their yes.
- It shows when that business's planner is on, has its token and its module isn't off. It is an app page, not a layout tab: it sits beside a custom layout's tabs and uses none of the four, so `LAYOUT_CAPS.tabs` stays 4. Five items must fit the pill at 320 with 44px targets and no cut labels.
- One shell. The portal's top bar, switcher, menu, toasts, Back, Escape and edge swipe. The planner's own top bar, tab bar, toast, gear and + never draw here.
- Order: Review n posts (filled, only when posts wait), Ready to post, This week, Suggest an idea, Your ideas, then the calendar card with Posts and Ads, and List, Month and Feed behind its menu button.
- Review, a post and Your ideas are focused screens. Back returns to Posts, or to Home when it was opened from Home.
- Behavior stays as it is: approve, ask for a change with a reason, carousels, Save to photos, Post it in 4 taps, ideas, months. Move the screens, don't rewrite the logic. `src/lib/plannerView.js` stays the one source. It stays its own lazy chunk.
- Carousels show arrows on a phone as well as swipe.

**The door.** `/api/planner` takes an optional `biz` on GET and POST, resolved by `accountLead` and nothing else, exactly like the portal door. Anything not theirs is the same 404. Every write runs on the resolved lead, and the post lookup keeps `leadId` in its query. A linked business's limiter keys must not collide with another's. Rob's preview read takes `biz` the same way.

**Old links and pushes.** `/planner`, its `?review=1`, `?post=` and `?tab=ideas` forms and `/planner/:token` land on the matching Posts screen, after the code if they are signed out. `safeNext` learns `/needs` and the four Posts paths, plain and under `/b/:biz`, each matched whole. Pushes open the new paths for the right business and reach the **home lead's** devices for a linked one (today they look on the linked lead, so they would reach nobody). Switches, quiet hours and one push per post stay. `/preview/planner/:id` opens the portal preview on Posts. Client links and the retainer email point at the portal's Posts when there is a portal. A planner with no portal (nobody today) keeps the old standalone page, with one line in that client's planner setup telling Rob to turn the portal on.

## 3. Needs you: one list, one order (3b)

- Everything that asks something of them: payments, forms, asks, posts, approvals, tasks marked for them, and the review ask.
- One pure rule for every Home, All businesses included: overdue first, then soonest due, then posts and approvals, then the rest, the review ask always last. Ties by the order they were sent. `nextUpFrom` and `sortNeeds` become this one function, mirrored where the server needs it. Today they disagree: one puts an approval above an overdue payment.
- Posts are one item per business, "Review 3 posts", never three rows.
- A call is not in the list. It is a status card. From ten minutes before it starts (the Join rule that exists) it becomes the next thing on Home, with Join.
- `/needs` is a focused screen over Home: the list, then **Your tasks** with "Your own list. Only you tick these." and Add a task. `/tasks` goes there. Tasks Rob shares to show his side stay visible under theirs, read only.

## 4. Home (3a, 3g, computer 1a)

1. The greeting and one line: "5 things need you.", "1 thing needs you." or "Here's where things stand."
2. **The next thing.** One card with the first item, its reason or due date, one filled button that says the result ("Pay $200"), and "4 more things", which opens the list. A past due item says so in words and in red. When it's done, the next one takes its place.
3. **At most three small cards:** the project's step, the next call within 7 days, posts going out this week, a payment when one is owed and isn't already the next thing. No buttons inside. Each opens its page. The picking is one pure function with its own tests.
4. **Latest from me:** the newest update and See all.

Nothing waiting: "You're all caught up" with what I'm on now, only if there is a real current step. No empty cards. Forms, asks, the review form and quick actions leave Home and live in Needs you.

## 5. Screens that open on top, and what happens after (3c to 3f, 4b, 4d, `state-`)

- An item opens over Home as its own screen, and Back goes to Home. Never a jump to another tab.
- Pay opens the sheet: the amount, card or Apple Pay filled, then Zelle, Cash App and Venmo. There is no "I paid" button.
- An approval shows the picture first, then one bar at the bottom: Ask for a change, Approve. A final one confirms in plain words. A post doesn't.
- A task shows what I need, why if the task carries a note, one button to do it, and I did this.
- A form is sections, one open at a time, saving as they type. Forms they already sent stay reachable from a closed "Your answers" row on Project, with Send changes as today.
- After approve, pay and send: a Done screen with what happened, what comes next, one filled button to the next item, and Back to Home. Between posts it's the approved state with "Next post, 2 left". Only facts the app knows.
- A tick shows at once and undoes itself with a message if it fails. Approve, pay and send wait for the real answer.
- Messages sit at the bottom, above the menu or the bar, never over Back.

## 6. The other pages (5a to 5f, `state-you-`)

| Page | Leads with | Then |
|---|---|---|
| Project | Where we are, and what happens next | Your requests (a question from me is answered in place), what you get, the website, Things you approved and Your answers, both closed |
| Money | What is owed and Pay, once | The plan, five past payments and Show all, what renews |
| Files | Newest | Folders, closed, then the Drive folder. Colors copy |
| You | Their name | Alerts, Order more prints, Refer someone, Leave a review, Show me around again, Settings, Sign out. Each opens its own screen |
| Alerts | This phone, on or off | New posts, post day, answers to ideas. The planner's switches keep writing where they write today, and this is the only place they show |

**Asking for alerts.** Never on open. Once, on the first Done screen after a real approve, pay or send: "Want a ping when the next one is ready?" On an iPhone that isn't using the Home Screen app, it shows how to add it first.

## 7. Two businesses, and pages Rob built (6a to 6c, computer 2b)

- All businesses: the greeting, one next thing across all of them with that business's badge and color, then the business cards with how many things each needs.
- A page Rob built keeps his blocks in his order. The frame adds the greeting and the next thing above them, and drops its own copy of what his blocks already show.
- A form block starts as one closed row ("6 of 12 answered", Continue) and opens in place. The builder gets **Start open** per form block, off by default, through `sanitizeLayout` and its mirror. A tab with more than six blocks gets a quiet note in the builder: "Clients find things faster with 6 or fewer." Advice, never a limit.
- One tip on a screen at a time, never for something they've already done, at most one new tip a day.

## 8. Opening the app (1a, 1b, 2a to 2f)

**Greeting.** One pure function on the device's clock: 5:00 to 11:59 Good morning, 12:00 to 4:59 PM Good afternoon, 5:00 PM to 4:59 AM Good evening, then the first name, else the business. It updates when the app comes back in a new part of the day. A greeting Rob typed for a Main portal still wins.

**The first time ever.** A screen that waits for them: the icon, "Welcome, Damian.", one line naming only the pages they have, Show me around, I'll look around first. It is the next thing after Set your code, with no spinner between.

**Every open after that.** The icon, the greeting and one true line, on the ground color, then it slides up as one piece onto Home with the same greeting as its title.
- It plays while Home loads, never on top of the wait: 700ms at least, 1200ms at most, then a 320ms slide, even if the data isn't in. A tap, key or scroll skips it.
- No data yet means the greeting alone. Never "You're all caught up" before that is known. A call today with nothing waiting says "Your call with me is today at 3:00 PM."
- Only on a fresh open that lands on Home, once per part of the day per device. Never from a push, a form or post link, Back, or between pages. None with Reduce motion. A screen reader hears the greeting once.

**One wait, not three.** Today it's `me`, then `/api/portal`, then forms and tasks, and a built page with two forms reads the portal seven times. On a device that was signed in, start them and the page's code together, ask for each once, share the answer. Nothing from the portal draws until `me` says yes. A 401 goes to Sign in exactly as today.

**The frame is there right away.** The device keeps only the frame: first name, business names, initials, colors, menu labels. No amounts, posts, tasks, messages, links or tokens. Cleared on Sign out, a 401 and a code reset.

| Wait | What they see |
|---|---|
| Under 500ms | Nothing new, the old screen stays |
| 500ms and up | Skeletons in that page's real shape, held 300ms so they never blink |
| 5 seconds | "Still loading. Your connection looks slow." |
| 15 seconds or an error | What didn't load, and Try again |

A failed card fails alone (`state-one-card-failed`). Coming back to a page keeps the last answer on screen and updates it quietly. A working button keeps its width and ignores more taps. Uploads show a real percent. A failed send keeps every word they typed. No white flash from the Home Screen: check the boot frame, the manifest and the iPhone launch image.

## 9. The walkthrough (1c to 1e, `walk-`, computer 2a)

**Steps, only the ones this client has.** Set your code (already checked), Switch between businesses (two or more), See what needs you, Add a task and tick it, Approve a post, Suggest an idea (both only with Posts), Find payments and files, Message me. Damian has 7, Sharon 6. The count always matches. It runs once per account, on the first shown business that has what a step needs.

- The card leads Home. Its button is the one filled button and the next thing's turns secondary. The small cards wait until it's done.
- A step opens the real screen. A slim bar says one thing to do, in at most two lines, and the control gets a steady white ring. **It finishes when they do the thing**, then says what it was for and offers Next step. Three taps or fewer. The bar never covers the control, a sheet's button or the keyboard.
- They can leave with the X and pick up at the same step on any device. No dark overlay, no slideshow, nothing locked. Tips stay hidden while it shows.
- The end: "You're all set.", Turn on alerts, Add to your Home Screen, Done.

**Practice is really practice.** Practice items live in the browser's memory. Nothing practice is ever written, pushed to Rob or counted anywhere. Do it at one layer: while a step runs, the portal's `post` and the planner's `send` answer a practice item locally, the way Rob's preview does. An item is practice only by its `practice-` id or because the step's own sheet was opened from the bar. **A real item they touch meanwhile still goes through.** Practice items carry a Practice tag, and their sheets say "Practice, this won't be sent." The practice posts are neutral shapes made from tokens. No practice payment.

**Once, then never again.** Saved on the home lead as `portal.tour` `{ v: 1, done: [], startedAt, finishedAt, how }`. One new action on the portal door, `tour` with `{ step }`, `{ finish: true }` or `{ skip: true }`: fixed step ids, `$set` only, its own limiter. After `finishedAt` nothing changes it. The read sends a small `tour` object while it's unfinished and no key at all after. Never localStorage as the memory of whether it's done. If the finish call fails, retry on the next open and don't show it again in that visit. Skip has one confirm and is final. Every current client sees it once. **Show me around again** in You replays it from the browser and saves nothing.

## 10. On a computer

The same content, not extra cards to fill space. The page centers at 1040. Sheets are 520px boxes in the middle, the business menu drops from the top left, the walkthrough's bar sits bottom right and moves up when a screen has its own bar. Posts puts the lists beside the calendar. Focused screens are a 640px column with Back above the title and their buttons stuck to the bottom. The folding side menu stays.

## 11. Rob's side

- The record's Portal card gets one line: "Walkthrough: not started", "3 of 7 done", "Finished Dec 29" or "Skipped Dec 29", and **Show it again** behind a confirm, which clears `portal.tour` through the call-leads PATCH `action: 'portal'` ops.
- His preview shows everything exactly as the client sees it, the walkthrough included, usable start to finish, with nothing written. The preview frame gets one control to play the welcome: morning, afternoon, evening, first time.

## 12. The map (milestone 0 writes it into `docs/PORTAL-NEXT-DECISIONS.md`)

One row for every card, module, block type, link and action the portal has on main today: what it is, where it lives now, where it lives in the new design, how many taps from open. No row may be blank. Start from `portalCards()`, `CARD_TAB`, the block types in `portalBlocks.js`, the door's actions and the planner's writes. Book a call lives on the Our call screen and on You. Concepts and the showcase page live on Project.
