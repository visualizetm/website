<!-- Milestone 7, the plan picked of two (the other kept one store and a body flag, `practice: true`). This one won because a single rule, an id that starts with practice-, decides what can never leave, and because the step travels in the history entry, so anything they do on their own is real with nothing to clean up.
Taken from the other plan:
- The tour's saves go out with keepalive, so closing the app right after the last tap still counts.
- Next step ignores taps for its first 400ms, so the second tap of a double tap on Send cannot skip the reason.
- A copy check: every line equals the design's, and no em dash.
Line numbers are from before milestones 4 and 5: find the named code. -->
# Plan: the walkthrough and its practice layer (SPEC 9 and 11, milestone 7)

Read at /home/user/website, branch portal-next, HEAD 9853bb9. Planning only: nothing changed, no test run. Line numbers are from that tree. Home, Needs, You and Task are being rebuilt, so edits there are given by content.
The server half is already built and tested: the `tour` action, `tourOf`, `tour_reset`, `src/shared/portalTour.js`, scripts/portal-tour-test.mjs, scripts/portal-tour-guard-proof.mjs. This plan adds one small read to it.

## 0. The idea in six lines
1. One in-memory store, `memo('tour')`. A practice item exists only there. `forget()` empties it; nothing is ever stored.
2. One rule, `isPractice(body)`: `id`, `itemId` or `postId` starts with `practice-`. One function, `answerPractice(body)`, is the FIRST line of the two doors out of the browser: `post` (PortalApp) and `write` (usePosts). Before Rob's preview check, before fetch.
3. A sheet opened from the ringed control puts a practice id in its body. Nothing else needs to know what is practice.
4. Practice pages have their own paths (`/task/practice-item`, `/posts/practice`), so they never enter the needs list, the posts store or a count.
5. The page a step opened carries the step in `location.state.tour`. The bar shows only on that history entry. She walks off by herself: no bar, and everything is real. No cleanup effect.
6. Client, Rob's preview and Show me around again run the same code. The last two are `quiet`: they skip the `tour` writes.
Moving parts: 3 new client files, 1 store, 1 reducer, 4 effects, 2 new paths, 1 new read.

## 1. New files

**src/clientapp/tour/practice.js** (pure, no React, explicit `.js` imports so node loads it)
```js
export const PRACTICE = { item:'practice-item', task:'practice-task', one:'practice-1', two:'practice-2', idea:'practice-idea', message:'practice-message' };
export const isPractice = (b) => [b?.id, b?.itemId, b?.postId].some(v => String(v ?? '').startsWith('practice-'));
export const practicePosts = (today) => [ /* one, two */ ];
//  each { id, kind:'post', format:'portrait', status:'review', date, time:'', caption, hashtags:'', slides:[], imageUrl:'', note, shape:1|2 }
//  dates: today+1 and today+2, so reviewIds keeps the order. No url of any kind.
export const EMPTY = { plan:null, done:['code'], saved:['code'], step:'', at:0, learned:false, key:'', task:null, replay:false, over:false };
export function turn(s, ev) {}      // section 2
export const tourNow = () => MEM.get('t') || EMPTY;      // MEM = memo('tour') from ../memory.js
export const tell = (ev) => {};     // turn, MEM.set, notify; the same object back means no notify
export const onTour = (f) => {};    // subscribe, for useSyncExternalStore
export function answerPractice(body) {
  if (!isPractice(body)) return null;
  tell({ t:'practice', body });
  return { ok:true, status:200, data:{}, practice:true };
}
export const nextOf = (s) => s.plan?.steps.find(id => !s.done.includes(id)) || '';
export function findPages(tabs, layout) {}   // { from, to, line }, section 3
export function lineOf(s, { wide, onItem, find }) {}  // the CO line for this moment
export function ringOf(s, { onItem, find }) {}        // a RINGS name, { tab:id }, or ''
export const RINGS = {};   // name -> CSS selector, section 4
```

**src/clientapp/tour/useTour.js**: `useTour({ data, state, route, tab, tabs, layout, bizId, readOnly, wide, location, api, post, goApp, toast })`, called once in PortalApp, returns the ctx object of section 3.

**src/clientapp/tour/Tour.jsx**: `TourCard`, `PracticeNext`, `PracticeTask`, `TourBar`, `TourEnd`, `PracticeTag`, `tourStyles`. Kit pieces only (Card, Button, IconButton, Icon, useConfirm).

**src/components/record/PortalTour.jsx**: Rob's line and Show it again.

**scripts/portal-practice-test.mjs** (pure half) and **scripts/portal-tour-ui-test.mjs** (browser).

## 2. The state machine: `turn(s, ev)`

| ev | From | To |
|---|---|---|
| `read {tour}` | replay or over | s unchanged |
| | tour is null | `s.plan ? {...EMPTY, over:true} : s` (finished on another phone: ends quietly) |
| | tour | plan `{steps,on}`; saved and done each the union with `tour.done`; same object when nothing changed |
| `start {step}` | any | step, at 0, learned false, key '', task null |
| `leave` | any | step '', at 0, learned false, key '', task null |
| `practice {body}` | step needs, id item | learned |
| | step task, action task_add | task `{text, who, done:false}`, at 1 |
| | step task, action task_done, at 1 | task.done true, learned |
| | step approve, postId one, at 0 | at 1 (either answer) |
| | step approve, postId two | learned (either answer) |
| | step idea with idea id; step message with message id | learned |
| | anything else, or no step | s unchanged, and it is still answered locally |
| `look {n}` | step approve, at 1, n 2 | at 2 (the second post is on screen; ReviewScreen `onPos`) |
| `arrive {key}` | step switch or find | learned, key = location.key |
| `saved {id}` | any | saved gains id |
| `end` | any | `{...EMPTY, over:true, step:'end'}` |
| `over` | any | `{...EMPTY, over:true}` |
| `replay {tour}` | any | `{...EMPTY, plan, done:tour.done, saved:tour.done, replay:true}` |

"learned" always also adds the step to done. `over` means not again in this visit.

**Derived in useTour**
```js
const live = s.step && s.step !== 'end' && state === 'ready';
const active = live && (location.state?.tour === s.step || (s.learned && s.key === location.key));
const rootHome = !route.focused && tab === tabs[0].id && !bizId;
const card = !!s.plan && !s.over && rootHome && state === 'ready' && !active && !!nextOf(s);
const quiet = readOnly || s.replay;
const onItem = route.id === PRACTICE.item;
const item = active && s.step === 'needs' && !s.learned && rootHome;
```

**Four effects**
1. `read`: when `data` changes and is not null, `tell({t:'read', tour:data.tour || null})`. Then, if everything is done, and not over or quiet, call `finish()` and `tell over`: the silent retry of a failed finish.
2. `arrive`: step switch, not learned, `bizId` set: arrive. Step find: section 3.
3. `save()` when done changes.
4. Guard: `/posts/practice` or `/task/practice-*` with no `live`, or `/all-set` with step not `end`: `goApp('/', {replace:true})`. This is what a reload there does.

**Saving** (`post` is the door's; practice never matches a tour body)
```js
let saving = null; // module level, so a business switch (PortalApp remounts) never sends twice
save = () => quiet ? null : (saving ||= loop().finally(() => { saving = null; }));
// loop: the first id in done not in saved; await post({action:'tour', step:id}); ok -> tell saved, else stop. Re-reads tourNow() each turn.
finish = async () => { if (quiet) return; await save(); await post({ action:'tour', finish:true }); }; // a failure is left for the next open
skip = async () => { if (!quiet) { const r = await post({ action:'tour', skip:true }); if (!r.ok) { toast.error(T.skipFailed); return; } } tell({ t:'over' }); };
```

**Moves**
- `start(step = nextOf(s))`: tell start, then `goApp(place + PATH[step], {tour:step, replace})`. `place` is `s.plan.on[step] ? '/b/' + it : ''` for task, approve, idea and find, else ''. PATH: switch, needs, message `/`; task `/needs`; approve `/posts/practice`; idea `/posts`; find `/money`. Replace when leaving a focused screen or when the path is the current one.
- `next()`: a step left -> `start(it)`. None: `finish()` first (it captures quiet), then tell end, then `goApp('/all-set', {replace, tour:'end'})`.
- `leave()` (the X): tell leave, `goApp('/', {replace:route.focused})`. With nothing left to do it also calls `finish()` and tells over.
- Continue on the card is `start()`, so a half done step begins at its start, on any device.

## 3. The ctx object and the find step

`usePortal().tour = { card, item, active, showing: card || active, task: active ? s.task : null, step, learned, line, ring, n, of, label, last: !nextOf(s), rows, doneN, started, start, next, leave, skip, got, replay, opens, look }`
- `opens(kind, opts)` is true only when active, not learned, and: `message` with no `opts.text` on step message; `task` on step task at 0; `idea` on step idea. Everything else is real (when unsure: real).
- `got()`: `post({action:'practice', id:PRACTICE.item})`, then `goApp('/', {replace:true, tour:'needs'})`.
- `replay()`: tour still unfinished and not over -> `goApp('/')`, the real card. Else GET `?view=tour` (preview: `previewPartUrl(api,'tour')`), tell replay, `goApp('/')`; a failure is one toast.
- Seam for the opening piece: Show me around calls `tour.start()`, I'll look around first only closes the welcome. `play=first` calls `tour.replay()` when `data.tour` is missing.

**find, custom tabs.** `findPages(tabs, layout)`: a page is the tab with id `money` or `files`, else (built page) the first tab with a card block whose `CARD_TAB[ref]` is that word, else none.

| Rob's pages | from | to | Lines |
|---|---|---|---|
| both, different | money | files | "This is where you pay. Now open Files." (Files is that tab's own label), then the CO line |
| both on one page | it | none | learned on arrival: "You pay here, and your finished files are on this page too." |
| only money | it | none | "This is where you pay." |
| only files | it | none | "Finished files land here, and they are yours to keep." |
| neither | first page | none | "When there's something to pay, it's the first thing on Home." |

matchPortal already sends `/money` to his page of that name or his first page. Once `ready`: if tab is not `from` and `location.state.tour === 'find'`, replace to `from.path`; no `to` -> arrive; tab is `to` -> arrive (the menu's tap has no tour state, so it is never bounced back). The step still counts, so "n of N" never changes with his layout.

## 4. The bar, the ring, the card

**RINGS** (existing hooks): `open .tw-open`, `gotit .tw-got`, `add [data-action="task-add"]`, `tick [data-task="practice-task"] .pa-task-box`, `approve .pl-approve`, `next .pl-next`, `ask .pl-ask`, `suggest .pl-suggest`, `message .pa-fab, .pa-side-msg`, `switch .pa-top-switch button, .pa-side-switch button`; a tab is `.sh-tab[data-tab="ID"], .pa-side-tab[data-tab="ID"]` (ids match `[A-Za-z0-9_-]`).
TourBar renders one `<style>` for the current selector: `outline:3px solid var(--v-text) !important; outline-offset:3px`; tabs -3px and radius 24; fab round; task box `--v-radius-sm`. No motion. One selector gives both the ring and the scroll.
Scroll: after each change of ring or path, look for the control by rAF for up to 2s; only when it is off screen or meets the bar's box, `scrollIntoView({block:'center', behavior:'instant'})`. Fixed controls never meet it.

**TourBar**, a sibling after `<TabBar>` in PortalApp (outside `.pa-col`, so the entrance and pull never move it):
- `role=status aria-live=polite`: "Step n of N", the X (IconButton "Leave the walkthrough for now"), the line, and when learned one filled full Button "Next step", or "Finish" on the last.
- Phone: fixed, left and right 16, bottom `calc(var(--v-inset-bottom) + 102px)`; focused `max(calc(var(--v-inset-bottom) + 22px), calc(var(--pa-bar-h,0px) + 8px))`. Radius 20, padding 4 16 16, surface-3, border-strong, z `--v-z-tabbar`, 240ms opacity and transform from `--v-dur-*`, none under Reduce motion.
- 1024 and up: left auto, right 32, width 320, bottom 32; focused `max(32px, calc(var(--pa-bar-h,0px) + 20px))`.
- `.pa-root:has(.v-sheet-back, .v-modal-back) .tw-bar { visibility:hidden }`, and the ring selector sits under `:not(:has(...))` of the same. Also hidden while an `input` or `textarea` on the page has focus.
- `.pa-root.has-coach .pa-col` gets 200px more bottom padding on a phone, none more on a computer. `.pa-root.has-coach .v-toasts` goes to the top, as it already does over a sheet (portal.styles.js:330). Static numbers, no second ResizeObserver.

**TourCard**: h2 "Complete these steps", "Takes about 3 minutes. Everything you do here is practice.", `.pa-segbar` plus "1 of 7", an `ol` of 48px rows (current 60px with the one filled Button "Start", or "Continue" when more than code is done; done rows a green check and a visually hidden "Done"), then "Skip the walkthrough" as a 44px text button opening useConfirm (`className="pa-dialog"`): "Skip the walkthrough?", "You won't see this again. You can always message me.", "Keep it", "Skip it", `onConfirm: tour.skip` (the button works until it answers).
**PracticeNext**: a star tile, "Next for you", PracticeTag, "A practice item from me", "Open it to see how these work", "Open it" -> `goApp('/task/practice-item', {tour:'needs'})`.
**PracticeTask**: setTitle("Practice"), h2 "A practice item", its paragraph, "Got it" -> `tour.got()`.
**TourEnd**: check tile, h2 "You're all set.", the line, two rows, Done -> `goApp('/', {replace:true})`. Alerts row: `usePings()`, On or Off; on an iPhone in Safari (`needsHomeScreenForPush()`) it says `settings.pingsIos` and is not a switch. Home Screen row: `installPrompt.show()` when available, else it opens the how-to line in place; not drawn when `standalone()`.

## 5. Changed files, exact edits

**src/clientapp/portal/PortalApp.jsx**
- :80-88 SCREENS: `'posts-practice': Posts, 'tour-end': TourEnd`.
- :154-155 `goApp(to, { replace=false, tour='' } = {})`, state `{ ...(replace ? {} : {pa:true}), ...(tour ? {tour} : {}) }` or null when empty. Callers unchanged.
- :169, first two lines of `post`, before `if (readOnly)`: `const mine = answerPractice(body); if (mine) return mine;`
- :181 `openSheet`: `setSheet({ kind, ...opts, ...(tourRef.current?.opens(kind, opts) ? { practice:true } : {}) })`; `tourRef` is a ref set after the hook.
- before ctx (:212): `const tour = useTour({...}); tourRef.current = tour;`; `tour` joins ctx and its deps.
- body switch (:271): first branch once ready: `else if (route.id && isPractice({ id: route.id })) body = <PracticeTask />`.
- :276 and :280: draw `{tour.card && <TourCard />}{tour.item && <PracticeNext />}` as the first child of the page when `rootHome`: one place that covers plain Home, his built first page and All businesses.
- :288 className gains `has-coach` while active. After :346 `{tour.active && <TourBar />}`. :348 append `tourStyles`.

**src/clientapp/portal/routes.js** TABLE: after `/posts/ideas` add `{ path:'/posts/practice', screen:'posts-practice', up:'/posts', title:'Practice' }`; at the end `{ path:'/all-set', screen:'tour-end', up:'/', title:'All done' }`. `/task/practice-item` already matches. Not in safeNext: a link must never open practice.

**src/clientapp/posts/usePosts.js** :137-141 `write` begins `const mine = answerPractice(body); if (mine) return mine;`, then the readOnly line; delete the `local` option (:48 and the seam). `decide`: `if (r.practice) return 'ok';` before the swaps. `suggest`: `if (r.practice) return 'practice';` before the push into memory.

**src/clientapp/posts/index.jsx**
- drop `local` (:131, :136).
- `practice = screen === 'posts-practice'`; its branch comes BEFORE the error and ready checks (:150), so a slow or failed planner read never stops it: `<PracticeReview posts toast />`, which is `<ReviewScreen items={practicePosts(today)} client={usePortal().client in the shape nameOf reads} decide={posts.decide} onPos={(p) => p && tour.look(p.i)} remind={remind} ... />`, items in a useState. Title stays "Practice". `onDone` and `onEmpty` go Home.
- `onSuggest: () => setSuggesting(tour.opens('idea') ? 'practice' : 'real')`; `suggest` adds `id: PRACTICE.idea` when practice; `if (r === 'practice') return true;` before the toast. IdeaSheet gets `practice={suggesting === 'practice'}`.

**src/components/planner/** (words from COPY.clientApp.tour, never an import from clientapp)
- parts.jsx :71 `Media`: first branch `if (item?.shape)` draws `<span className={`pl-media pl-media--${ratio} pl-shape pl-shape--${item.shape}`} role="img" aria-label="A practice picture" />`: two or three token gradients and blocks, no img.
- Review.jsx: `ReviewPost` (:113-115) kind says "Practice post" with the tag when shape. `ApprovedCard` (:156): title T.approvedTitle when shape; `canSave` also true when shape, and `save` then only toasts "This one is practice, so there is nothing to save."; no ActionBar when `item.shape && left === 0`. `SentBackCard` (:194): the same ActionBar rule. The bar's Next step is then the only filled button. `ChangeSheet` (:33, call :320) takes `practice` and draws the line over its button.
- Ideas.jsx :25 `IdeaSheet({..., practice=false})`: the line above `.pl-send-idea`; Add photos is not drawn (it would upload to the cloud).

**src/clientapp/portal/sheets.jsx**
- `Sheets` (:229) passes `practice={!!s.practice}` to message and task only. The kept `last` already holds it while the sheet closes.
- MessageSheet :38 body gains `id: PRACTICE.message` when practice; next line `if (r.practice) { onClose(); return; }` (no toast, no reload). Text me and Email me are not drawn in practice (they leave the app). The line sits over Send in the footer.
- TaskSheet :141 the same with `PRACTICE.task`; placeholder "Send Rob my logo"; the line over Add task.

**src/clientapp/portal/Tasks.jsx**: MyTasks prepends `tour.task` as `{ itemId:PRACTICE.task, listId:'practice', text, done, practice:true }` with the tag, and "For Rob" when who is rob. `left` skips practice rows. `send` returns false after `if (r.practice)`, so no Undo and no onTicked. Whatever screen decides "nothing here" for /needs must also check `!tour.task`.

**Small seams**: Tip.jsx `Tip` returns null while `tour?.showing`. Side.jsx, the `.pa-side-tab` button: `data-tab={t.id}`. Home: its next button is secondary while `tour.showing`, its own next card is not drawn while `tour.item` (the practice one stands there), small cards wait while `tour.card`. You: the row "Show me around again" -> `tour.replay()`.

**src/shared/copy.js**: `clientApp.tour` holds every CO line of logic.js word for word, the row titles (SPEC 9), the find lines above and the confirm. `clientApp.crm.tourAgain*`. `clientApp.preview.play` = Welcome with Morning, Afternoon, Evening, First time.

**Server, one read**: portal-public.js after :238, `if (view === 'tour') return res.status(200).json(await tourPlanOf(db, home));`; pull the businesses and projects lines out of `tourOf` (:156) into `tourPlanOf(db, home)` = `tourRead(null, tourPlan(...))`, called by both. It stamps nothing. `portalPreviewPart` (:204): `if (part === 'tour')` the same; client-app.js :42 adds `tour` to the allowed parts.
Why it is needed: after finishing there is no `tour` key, and on All businesses the account rows do not carry who has posts, money or files, so the browser cannot know the steps.

**Preview**: Preview.jsx :87 reads `play` (morning, afternoon, evening, first; anything else dropped) and passes it to BarePortal; the opening piece draws it. PreviewFrame.jsx :165 src adds `&play=`; one `Select` (`data-control="play"`) after the tab Select, which sets tab `/`, bumps nav and clears itself.

**Rob's side**: AppShell.jsx :211 and its deps gain `leads` (already a prop, :48). WorkspaceCards.jsx PortalCard, under `rc-ws-activity`: `{st.on && !lead.portal?.homeId && <PortalTour lead={lead} readOnly={readOnly} shell={shell} />}`. Plan from `accountOf(shell.leads, lead._id).businesses.filter(b => b.shown)` through `tourHas(b.lead, shell.projects)` and `tourPlan`; the line is `tourLine`. Show it again only when started or finished: useConfirm "Show the walkthrough again?", "They see it the next time they open the app, from the first step."; PATCH `{action:'portal', op:'tour_reset', id}`; then `shell.leadOps.applyLocal(id, {portal:{...p, tour:undefined}})`. ClientCode.jsx is the pattern.

**Also**: scripts/audit-screens.mjs, `marketing:true, app:true`: card, card at step 4, ring and bar on approve, a learned bar, a practice sheet, the end, the skip confirm. back-test: `/posts/practice` -> `/posts`, `/all-set` -> `/`. CLAUDE.md: "Practice never leaves the browser: `answerPractice` is the first line of the portal's `post` and the planner's `write`, and an item is practice only by its practice- id."

## 6. A real iPhone
| What can happen | Answer |
|---|---|
| iOS drops the page while she is away | The store is gone, `data.tour.done` is not: Home shows Continue at the same step. A practice path reloads to Home |
| history.state survives a reload | `active` also needs `s.step`, which is empty, so no ghost bar |
| The keyboard | Practice typing is only in sheets, and the bar is hidden while one is open. An answer box on Home hides it too |
| A sheet's Send at the bottom | Sheets are z 60, the bar 50, and `:has` hides it. `:has` is already used at portal.styles.js:330 |
| The home indicator, Safari's bar | `--v-inset-bottom` in every bottom; fixed, so no 100vh maths |
| An iPhone SE | Bar about 172px; a centred control ends near 357 of 667 and the bar starts near 393. The UI test adds 375 x 667 |
| The ring before iOS 16.4 | Square corners there, still a steady 3px ring |
| Edge swipe Back out of practice | navigate(-1) to an entry without the step: no bar, the card says Continue |
| Back onto a step's own entry | It carries the step, so the bar returns with her place kept in memory |
| Two phones | The server merges done. A read with no key ends the other one quietly |
| Alerts in Safari | The row says to add me to the Home Screen; permission is asked only on a tap |
| Offline on a step | It stays in memory and is tried at the next step, at the finish and on the next read |

## 7. SPEC, line by line
| SPEC | Met by |
|---|---|
| Only their steps, the count matches | `data.tour.steps` from the server; n and N from that list; find never drops out |
| First shown business that has it | `tour.on[step]` through `goApp('/b/:id...')` |
| Card leads, one filled button, small cards wait | PortalApp :276 and :280, `tour.showing`, `tour.card` |
| The real screen, two lines, white ring | PATH, TourBar, RINGS; the test measures the line at 48px or less |
| Finishes when they do it, then why | `practice` and `arrive`; `lineOf` swaps to the second CO line |
| Never covers control, button, keyboard | section 4 and 6; box checks in the UI test |
| X, same step on any device | `leave`; done lives on the lead |
| No overlay, nothing locked, tips hidden | One small box; Tip returns null |
| End screen | `/all-set` |
| Practice at one layer | `answerPractice`, first line of both doors |
| A real item goes through | Real ids never match; a sheet is practice only through `opens()` |
| Practice tag, the sheets' line | PracticeTag, PracticeLine in four sheets |
| Shapes from tokens, no practice payment | `Media` by `item.shape`; find only looks |
| Not counted anywhere | Own paths; never in `needs`, `counts` or the posts store; `left` skips it |
| Once, never localStorage | The server's key; `over` in memory for the visit |
| Failed finish | Effect 1: silent retry on the next open |
| Skip, one confirm, final | useConfirm, `{skip:true}` |
| Show me around again saves nothing | `replay` makes the run quiet |
| 10: bottom right, moves up | CSS from `--pa-bar-h` |
| 11: line, Show it again, preview, welcome control | PortalTour, quiet preview, the Welcome Select |

## 8. Tests
**portal-practice-test (node):** every row of section 2; `isPractice` on real shapes (24 hex ids, `r_` ids, a real task whose TEXT says practice) false; `answerPractice` with no step still answers and changes nothing; the five find rows; every line equals logic.js's CO; no practice post has a url; and by reading the source, `answerPractice` is the first statement of `post` and of `write`, and nothing in src/clientapp/tour names fetch, sendBeacon, localStorage or sessionStorage.
**portal-tour-test (add 3):** `?view=tour` after finishing answers the plan, leaves the database hash as it was, and the plain GET still has no `tour` key; the preview's part=tour the same; a business of another client gets nothing.
**portal-tour-ui-test (390 and 1440, one pass at 375 x 667), on scripts/portal-serve.mjs with `tour:false`:**
- Three accounts by changing `s.stores` before opening: damian with `planner.enabled` false (5 steps), damian with a four tab `portal.layout` (7), sharon (6).
- One helper `practice(fn)` around every practice tap: takes `s.requests()` and the stores, runs it, then asserts every POST since is `/api/portal` with action `tour`, no request went to another host, only `portal.tour.*` and the `ptour` limiter row changed (the reads' own view stamps are compared apart), `s.pushes()` is empty, and the menu counts, Home's line and "n left" are the same text as before.
- At every ring: the bar's box does not meet the control, the tab bar or the screen's bar; the line is at most two lines; with each sheet open the bar is not visible and Send is.
- Real halfway: after the first practice approve, open `/posts/review`, approve a real post, assert it is approved in `s.stores.posts`, one planner POST, then Home says Continue. A real message sent before the message step is stored.
- X at step 4, reload, same step. A second context (another phone): same step. Reload on `/posts/practice`: Home.
- `s.failNext(/tour/, 500)` on the finish: gone for this visit; next open sends one finish, shows no card, and the key is gone. Skip failing: the card stays and says so; then Skip works.
- Finish, sign out, sign in: no card, no key. Show me around again to the end: zero POSTs. Rob's preview to the end, plus every Welcome choice: zero POSTs and the database hash unchanged.
- Prints tour writes by step for the report. Expected: one per step after code, plus one finish.

**Guard proofs** (extend portal-tour-guard-proof.mjs; the two server faults are already cut there as `final` and `no-key`):
| Fault | Cut | Must fail |
|---|---|---|
| A practice action reaching the network | `isPractice` returns false | practice-test, the ids |
| The same, at the portal's door | delete the first line of `post` | practice-test's source check, and one built copy (GUARD_BUILT=0 skips it): the ui test's "only tour" on the message step |
| The same, at the planner's door | delete the first line of `write` | the same pair, on the approve step |
| The finished check removed; the key after finishing | cuts `final`, `no-key` | portal-tour-test, as today |
| Practice in Rob's preview answered by his toast | the readOnly line moved above it in `write` | practice-test's order check |

## 9. Risks
1. Home, Needs, You and Task are moving. The seams there are five small ones (`tour.showing`, `item`, `card`, `task`, `replay`); everything else is drawn by PortalApp. Build after M4 and M5 merge.
2. RINGS relies on class names. The UI test asserts each ring finds exactly one visible control, so a rename fails loudly.
3. If both a step's save and the finish fail, and the page closes, the next open shows that last step again: the server never heard, and SPEC forbids keeping it on the phone.
4. On a computer the bar can lie over the right edge of a picture in the 640 column. It never meets a control; the approved picture does the same.
5. "Three taps or fewer": each line asks for three or fewer. The approve step as a whole is approve, next, ask, a reason, send, as the design draws it.

Order: practice.js with its test, the two doors, useTour, card and bar, sheets and Review, find, the end, the server read with replay, Rob's side, the UI test, the cuts.

## 10. Left out on purpose
- No spotlight library, no portal outside `.pa-root`, no second bar height variable, no per step component.
- No server refusal of practice ids: nothing sends one, and the door already 404s an id it does not hold.
- No practice payment, no practice in the switcher, no push or email about the walkthrough, no Home tag for Rob.
- No resume in the middle of a step: Continue starts that step again.
- No stored welcome or replay flag. The welcome itself, `play` drawing and removing AddToHome from Door.jsx belong to the opening piece.
- Differences from the design, for the match list: the reminder line on a practice approved post shows only when alerts are really on; Home's next button stays secondary while the bar has Next step, so there is one filled button.
