<!-- Milestone 6, the plan picked. Two were asked for; the second was stopped by a usage limit, so this one was read against SPEC 8 instead of against a rival. Section 1's build sizes are measured, its times are arithmetic. Line numbers are from before milestones 4 and 5: find the named code. -->
# PLAN: opening the app (SPEC 8, milestone 6)

Line numbers are HEAD 14db653. Milestones 4 and 5 move some, so the anchor is always the named code.
How I know: I read the code and built HEAD and variants in a scratch copy. Sizes below are gzip from those builds. **Times are my arithmetic, not measured: I ran no browser and no test.** The repo is unchanged.

## 1. Where 3.7 seconds go, and the new order

Profile: 200 KB/s, 150 ms latency, CPU 4x.
Today it is a chain: HTML, entry (64 KB), ClientApp chunks, `me`, PortalApp chunks, `/api/portal`, then forms and tasks. About 285 KB of JS and a 49 KB font, five waits in a row.

New order:
| When | What starts | What can honestly be on screen |
|---|---|---|
| HTML parsed | `me`, all core chunks and the font together. `/api/portal` too when a kept frame exists, else the moment `me` says yes. Neither waits for JS | Dark ground. With a kept frame: business name, greeting, menu outline, and the welcome if it is due |
| Portal answer lands (in the head) | The built page chunk, if the answer has `account` or `layout` | The same |
| JS runs | Nothing new for Home. forms or tasks only where the page needs them | The real shell from the kept frame |
| `me` yes and portal in | | Home |
| 1.5 s after ready | The other menu pages' chunks | |

Core JS, measured (what Home cannot start without):
| Build | Core KB / files | Core + every page | Admin | Landing |
|---|---|---|---|---|
| Today | 307 / 21 | 334 with Posts | 367 | 93 |
| Lazy pages + client kit styles, chunk floor still 20000 | 267 / 21 | 344 | 367 | 93 |
| **All five cuts, floor 5000** | **185 / 17** | **290 / 33** | **315** | **78** |
| All five, floor 2000 | 186 / 27 | 292 | 316 | 75 |

I tried hand grouped chunks (`manualChunks`). They were fragile: the landing went from 93 to over 220 KB because shared pieces moved. **No manualChunks.**

What Home does not need: SharePage, LeadPartner, Projects, CaseStudy, Contact, Services, Navbar and Footer (merged in by the 20000 floor); lead, table and chart styles (`uiStyles`); the admin's words (`copy.js` is 17.7 KB, the client part is 5); `portalModules` + `pricing` + `invoices` + `portalBlocks` (about 17 KB, pulled in for one map, `CARD_TAB`); the CRM nav (TabBar's default).

Estimate: (6 HTML + 3.5 CSS + 49 font + 185 JS) / 200 = 1.22 s, + about 0.45 s round trips, + 0.3 to 0.4 s CPU = **about 2.0 s**. That meets the 2000 aim, not yet half for Damian (1840). Sharon's Main also needs the built chunk (+29 KB). Next steps, one at a time, measured after each:
1. Trim what is left in core (Table, qr and StatCard riding with icons; form pieces if new Home no longer uses them): about 15 to 20 KB.
2. `fetchPriority = 'low'` on the font preload, app host only: about 0.25 s on a first ever load. Keep only if CLS stays under 0.05.
If it still misses, report the number.

## 2. Files

**New, 9 source files (one is a mirror) plus launch PNGs**
| File | Holds |
|---|---|
| src/clientapp/open.js (about 130 lines) | Everything about opening: `readOnce`, `warm`, `dropEarly`, the kept frame, the welcome's controls, `useWait` |
| src/clientapp/portal/FirstTime.jsx | The first time screen, its styles, nothing else |
| src/shell/appBoot.js | `APP_BOOT_HTML`, `APP_BOOT_CSS`, `WELCOME_HTML`, `LAUNCH_LINKS`: strings, colours from tokens like bootFrame.js |
| src/ui/appStyles.js | `appUiStyles`: tokens plus only the kit parts the client app draws |
| src/shared/clientCopy.js | `CLIENT_COPY = { clientApp }`, moved out of copy.js:759-997 |
| src/shared/portalCards.js + api/_lib/portalCards.js | `CARD_TAB`, `TAB_ICON_GLYPH`, `CARD_TIP`, `tipKeyOf`, moved out of portalBlocks.js, byte for byte |
| scripts/portal-open-ui-test.mjs, scripts/portal-open-guard-proof.mjs | Section 7 |
| public/launch/*.png | 12 flat #080808 portrait sizes, a few KB each, same origin |

**Changed**
- index.html: the one inline script (section 3), empty metas, `<!-- vz-welcome -->` before `#root`, `<!-- vz-launch -->` in head.
- vite.config.js:
  - :25-26 also inject the app boot CSS, welcome and launch links. `APP_BOOT_HTML` goes inside `#root` beside the splash.
  - :100 floor 20000 to 5000.
  - **:83 fix `vzHomePreload`**: match `c.moduleIds.some(id => id.endsWith('/src/pages/Home.jsx'))`. In the five cut build a client chunk is also named `Home-*.js`, so today's name match can preload the wrong file on the landing.
  - New `vzAppPreload`, a copy of that plugin: fills `<meta name="vz-app">` (static closure of ClientApp and PortalApp minus the entry) and `vz-app-built|posts|project|money|files|needs|forms|you`, space separated. The inline script stays static.
- src/App.jsx:53: `ClientBoot` draws `APP_BOOT_HTML` on app paths (BootFrame.jsx's pattern); elsewhere unchanged.
- src/clientapp/ClientApp.jsx, portal/PortalApp.jsx, memory.js, appApi.js, forms/formsData.js, portal/parts.jsx, portal/Tasks.jsx, portal/routes.js, Door.jsx: section 4.
- src/shared/copy.js: `...CLIENT_COPY` in place of the block. Client files import `{ CLIENT_COPY as COPY }`, except PreviewFrame.jsx and posts/index.jsx, which also read admin words. posts reads only `COPY.planner`: move that key too if Posts gets heavy.
- src/lib/portalApp.js:17 imports from portalCards; portalBlocks.js and its mirror import and re-export the four names; blocks.jsx:7 imports portalCards.
- src/shell/TabBar.jsx:3,19: drop `TAB_NAV`, default `tabs = []`; AppShell.jsx:307 passes `tabs={TAB_NAV}`.
- public/sw.js:92 and src/lib/cloudinary.js:72 + forms/fields.jsx:41: section 4.
- vercel.json: only the pinned hash, written by the build. Commit it.

## 3. The head (index.html, inside the one inline script)

ES5, after line 25, only when `app`:
```js
var rel = location.pathname.replace(/^\/app(?=\/|$)/, '') || '/', seg = rel.split('/')[1] || '';
var door = /^(c|f|planner)$/.test(seg), biz = /^\/b\/([A-Za-z0-9_-]{1,64})/.exec(rel), kept = null, E = window.__vzOpen = {};
try { kept = JSON.parse(localStorage.getItem('vz_app_frame') || 'null'); } catch (e) {}
de.dataset.vzApp = kept && !door ? 'frame' : 'plain';
// get(u): GET, no-store, same-origin, aborted at 15 s, answers { ok, status, data } (appApi's own shape)
if (seg !== 'f') E['/api/app/me'] = get('/api/app/me');
if (!door) { var P = '/api/portal' + (biz ? '?biz=' + biz[1] : '');
  E[P] = kept ? get(P) : E['/api/app/me'].then(function (m) { return m.data.signedIn && m.data.portal ? get(P) : null; });
  E[P].then(function (r) { if (r && r.ok && (r.data.account || r.data.layout)) pre('vz-app-built'); }); }
if (seg !== 'f') { pre('vz-app'); if (/^[a-z]+$/.test(seg)) pre('vz-app-' + seg); }   // modulepreload each name in that meta
```
Then the frame words and the welcome:
- `--vz-place` and `--vz-hi` are set on `<html>` with `JSON.stringify(text)` and drawn by `::before{content:var(--vz-hi)}`. The body is not parsed yet, so CSS variables are the one way to have words in the first paint without a second script.
- The welcome plays when ALL hold: `kept`, `rel === '/'`, `!location.search && !location.hash`, navigation type is `navigate`, no reduced motion, and the part key differs from `vz_app_part`. Then it stores the key and sets `data-vz-wel`.
- The part key is `partKey` from src/lib/portalApp.js:276 repeated in 4 lines; a test holds the two equal.
- `?from=push` is removed with `history.replaceState` after it is read.

A signed out device makes only the `me` call, so there is no new 401. No kept frame means no welcome: the device does not know their name yet.

## 4. The parts and their edits

**open.js**
```js
readOnce(url)            // takes the head's promise once (null = ask), else GET; shared while running; 15 s stop -> { ok, status, data }
warm(url)                // starts a GET and leaves it for the next readOnce
dropEarly()
frameOf({ client, place, tabs, account })   // pure whitelist: { v, first, place, initials, color, tabs:[label], biz:[{ name, initials, color }] }
readFrame() / keepFrame(f) / clearFrame()   // 'vz_app_frame'; text capped, colour only #rrggbb, 6 tabs, 12 businesses
welcome.say({ hi, line }), welcome.ready(), welcome.skip(), welcome.play({ hi, line })
waitPhase(ms)            // 'quiet' < 500 <= 'skeleton' < 5000 <= 'slow'
useWait(pending, since)  // -> phase or 'done'; once a skeleton is drawn it stays 300 ms
```
No ids, logos or links go in the frame, because SPEC names the only things allowed.

**The welcome is one CSS animation, not a component.** `.vz-wel` is a sibling of `#root`, so React's first commit does not touch it: fixed, inset 0, z 400, ground colour, `aria-hidden`, `animation: vz-up 320ms cubic-bezier(.3,0,.1,1) 1200ms both` (translateY(-100%), hidden at the end).
- The 1200 ms limit is the animation's own delay, counted from the first frame it is seen. It holds even if no JS ever arrives.
- To go early, `ready()` waits until `getAnimations()[0].currentTime >= 700`, then sets it to 1200. `skip()` sets it to 1200 at once. No second path.
- pointerdown, keydown, wheel and touchmove call skip, wired in the inline script so they work before React.

**ClientApp.jsx**
- :99-117 `const [frame, setFrame] = useState(readFrame)`. `appApi.me` (appApi.js:25) becomes `readOnce('/api/app/me')`.
- `loadMe`: `signedIn:false` calls `forget()` and `setFrame(null)`. **Today it does not clear on open**, and this is how a code reset clears the frame. A frame whose first name differs from `me.firstName` is cleared the same way.
- :124 `gate`: while `me` is null, a portal path with a frame draws `<PortalApp known={false} frame failed onRetry={loadMe}>`. No frame: nothing until 500 ms, then today's `DoorSkeleton`.
- :81-87 after Set code: `onSignedIn`, then `await warm('/api/portal')` while "Save my code" keeps its spinner, blur the field, then navigate. AddToHome leaves this path (decision 46).
- :128 after Sign in on Home: `welcome.play({ hi })` when the part key is new, as the design does.
- :41, :149 `Boot` becomes the app boot markup; `uiStyles` becomes `appUiStyles`.

**PortalApp.jsx**
- Props `known = true`, `frame = null`, `failed = false`, so Rob's preview is untouched.
- :20-28 only `Home` stays static. Project, Money, Files, You, FormScreen, Sheets, Blocks and MainHead become `page(() => import(...))`, which is `lazy` with `.load` kept. `layoutTabs` moves to portalCards.
- :138-151 `if (!known) return;` then `readOnce(api)`. So nothing from the portal is even handled before `me` says yes. When ready at the root and the tour is not unstarted: `keepFrame(frameOf(...))`.
- :153 `go`: if the page's code is not in, wait for it up to 500 ms with the old page still up, then navigate. Latest tap wins.
- :186-194 tasks are read only when asked: `useTasksRead` calls `ctx.askTasks()`. Early start per page by a `wants` field in routes.js (`project: ['forms']`, `needs: ['forms','tasks']`), fired when `known` turns true.
- :217-227 the Main read under /b/:biz happens only when the switcher opens (`acctTry > 0`; :230 already re-asks). Until then names come from the frame.
- :256-268 place, initials and menu come from the frame until data. Unknown menu labels get an empty 20 px icon box and no path. The head is always drawn, so the greeting does not move.
- :265 greeting reads a `part` state refreshed on `visibilitychange` and `pageshow`. The same handler reads again quietly when the last answer is over 60 s old.
- :271-275 body from `useWait`: `Skel` in that page's shape, slow line, or the failed card.
- After ready: `welcome.say({ hi: pageTitle, line: welcomeLine({ needs, call, known: true }) })` then `welcome.ready()`. After 1.5 s load Posts, Project, Money, Files and Needs, unless data saver is on.
- FirstTime shows when `!readOnly && ready && at Home && data.tour && !data.tour.started`.

**parts.jsx**: `Skel({ shape })` with `home | posts | rows` from screens.mjs:168-177 (replaces ScreenSkeleton at :106, same `.pa-skel` class), and `Part({ title, retry })`, an ErrorBoundary around one card that says "This part didn't load. Everything else is fine." with Try again. Cards with their own read use the same block when it fails.
**formsData.js:71-86**: one FLIGHT map keyed by api, like usePosts.js:21, so two screens make one request.
**memory.js:13**: `forget()` also calls `clearFrame()` and `dropEarly()`. That covers Sign out, 401, code reset and person change in one place.
**FirstTime.jsx**: icon, "Welcome, Damian.", `pagesLine(tabs)`, "Show me around" (filled), "I'll look around first" (ghost); role dialog, kit focus trap and scroll lock. Both buttons slide it up and post `{ action: 'tour', step: 'code' }`, which stamps `startedAt` in the existing door. No new field, and it never shows again on any device. "Show me around" also calls `onStart`, empty until milestone 7.
**Door.jsx**: the design's words (1b) in clientCopy only.
**sw.js**: at `notificationclick`, on an `app.` host with path `/`, add `?from=push`. Nothing else changes; no version bump.
**cloudinary.js**: optional `onProgress`, using XMLHttpRequest when given; fields.jsx shows "Uploading 42%".

## 5. State machines

**Open**
```
boot -> frame kept? -> yes: SHELL(from frame), me + portal running
                    -> no : ground, after 500 ms the door skeleton
me yes  -> portal in -> tour not started ? FIRST TIME : HOME
me no   -> forget() -> SIGN IN (path kept, as today)
me fails or 15 s -> FAILED (inside the shell with a frame, the door card without) -> Try again -> loadMe
portal 401 -> forget() -> SIGN IN      portal 404 -> expired, as today
```
**Welcome**: `off` or `showing` (0 to 1200 ms) -> `sliding` (320 ms) -> `gone`. Moves to sliding on: skip at any time; data in, from 700 ms; 1200 ms always.
**Wait**: `quiet` (0 to 500) -> `skeleton` (300 ms at least) -> `slow` (5 s) -> `failed` (15 s or error). Any -> `done`. A refresh with an answer on screen never enters it.

## 6. A real iPhone
| What goes wrong | How it is avoided |
|---|---|
| White flash from the Home Screen | Launch PNGs per size; `html[data-vz-app]` ground and `color-scheme: dark` in the inline style, before the CSS file; manifest already #080808. iOS may read launch images only when the icon is added, so an old icon may need adding again |
| Keyboard still up over the first time screen | Blur before navigating |
| App frozen and resumed | No welcome (not a fresh open); the greeting updates; a read that died asleep is asked once more on return |
| Notch and home bar | `env(safe-area-inset-*)` in the layer and the boot frame |
| iOS 16 and older ignore `modulepreload` | Code loads the old way; the reads still start early |
| Private mode or storage off | Every storage call in try/catch: no frame, no welcome, app works |
| Push opens the app cold and iOS drops the address | Known iOS risk: the welcome could play over plain Home. Harmless, but check on a phone |
| Tap during the slide hits a card below | The layer takes the tap |

## 7. SPEC, tests, guards
| SPEC line | Met by | Proved in portal-open-ui-test unless named |
|---|---|---|
| Greeting edges, name, typed greeting | portalApp.js, exists | portal-app-test, plus the inline part key against `partKey` for all 24 hours |
| Greeting updates on return | `part` state | Clock moved from 11:59 to 12:01, visibilitychange |
| First time waits, right after Set code | FirstTime, `warm` | `tour:false`: still there after 5 s; no spinner between; not shown after a tap and reload |
| 700 / 1200 / 320 | One animation | Rect recorded every frame: fast read never leaves before 700; 4 s read gone by 1520 + 100 |
| Skip by tap, key, scroll | Head listeners | Each one, gone within 400 ms |
| Greeting alone until known; call today | `welcomeLine` | Slow read: line empty. Fast: "5 things need you." and the call line |
| Once per part per device; never push, link, Back, between pages | Head conditions | Reload, `?from=push`, /forms/:id, /posts, goBack, tab taps. sw-test gets the mark |
| None with Reduce motion; heard once | Condition, `aria-hidden` | Emulated; one greeting in the accessibility tree |
| One wait, asked once | Head, `readOnce` | `server.requests()`: me 1, portal 1, forms and tasks at most 1 on Damian Home, Sharon Home and her built page. Portal starts before `me` answers when a frame exists |
| Nothing drawn before `me` yes; 401 to Sign in | `known` | `me` delayed 2 s: no portal text. 401: Sign in and the path kept |
| Frame only holds what is allowed, cleared | `frameOf`, `forget` | Exact keys; no amount, caption, task, link or token from the fixtures inside it; gone after Sign out, 401 and code reset; another person never sees the first name |
| The waits | `useWait`, `Skel` | 300 ms no skeleton, 900 ms skeleton held 300; 5 s line; 15 s and a 500: message, Try again works |
| One card fails alone | `Part` | form_get fails on Project; a broken feed row on Home |
| Quiet refresh, button width, upload percent, words kept | Exists or section 4 | Refresh keeps the page; percent seen; failed send keeps text |
| CLS | Fixed head, Project waits for portal and forms together | portal-score, under 0.05 |

**Guard proofs** (copy, edit, build where needed, the named check must fail):
1. Welcome on a push: remove `!location.search` from the inline script.
2. No time limit: change `1200ms` to `600s` in appBoot.js. The slow read check fails.
3. An amount in the kept frame: `frameOf` also returns the pay card's `amountText`.
Also worth cutting: `known` ignored, and `forget()` not clearing the frame.

New states in scripts/audit-screens.mjs (`marketing: true, app: true`): welcome, first time, loading home, posts and rows, slow, failed, one card failed.

Tests that change because the behaviour does: client-app-ui-test (door words, Add to Home Screen after Set code, one more allowed post), portal-switcher-test:217-223 (Main is read on opening the switcher), portal-blocks-test (new mirror), sw-test. Add a check that every kit part imported in src/clientapp has its styles in `appUiStyles`.

## 8. Order of work
1. The five cuts and the `vzHomePreload` fix. Then portal-score, perf-landing, landing-test, layout-audit. The admin and the public site change here too.
2. Head script, `readOnce`, `known`. Then portal-score.
3. Frame, `useWait`, skeletons, `Part`.
4. Welcome, FirstTime, sw.js, launch images.
5. Tests and guards.

## 9. Risks
- **The score will not show the welcome.** It opens with only a cookie, so there is no frame and no welcome. On a real phone the welcome can cover Home for up to 1.5 s from its first frame. That is what SPEC asks, but report both numbers.
- 24 KB is left under the 314 KB cap with every page loaded, before milestones 4 and 5 add theirs. If it goes over, take pages out of the idle load.
- With a kept frame on a shared device, the last person's first name and business names show until `me` answers. SPEC allows this; it clears at that moment.
- A typed Main greeting is not in the allowed list, so a slow open shows the clock greeting first.
- A stripped kit style would show as an unstyled part; hence the added check.

## 10. Left out
- Playing the welcome from Rob's preview, and FirstTime in his preview: milestone 7. `welcome.play()` is ready for it.
- A time limit on the service worker's page load. An old page can point at files that are gone.
- React Router transitions: they would change all three hosts. `go` does the same job here.
- Keeping any portal answer on the device, a second inline script, hand grouped chunks, a splash image with a logo.
- Saving typed words as the page hides when a push is tapped (noted in the decisions): it belongs to forms. Someone should own it.

Decisions to log: no frame means no welcome; the welcome also plays after Sign in; both first time buttons stamp step `code`; the switcher reads Main on opening.
