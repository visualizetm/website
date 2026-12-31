# Security audit

A full review of the site and the admin, written before anything was
changed, then updated with what was fixed. The attacker assumed throughout
has read the public JavaScript bundle, can call every endpoint directly, and
has no admin cookie. Where a finding needs the admin cookie or a compromised
admin machine to exploit, it says so.

Scope: docs/ARCHITECTURE.md, docs/RUNBOOK.md, CLAUDE.md, vercel.json, every
file under api/, src/shared/api.js, src/pages/Planner.jsx, Review.jsx,
Clients.jsx, CaseStudy.jsx, plus a grep of all of src/ for rendering sinks,
a grep of dist/ for secrets, git history for committed secrets, and
`npm audit`.

Severity: critical (remote, unauthenticated, full compromise), high
(unauthenticated abuse of a real capability, or a path to the admin
session), medium (needs the admin cookie or a second fault, or is a defense
the site should have and does not), low (hardening, timing, hygiene).

Status is one of: fixed <commit>, open (with why). The guard is scripts/security-test.mjs (2f7fec0).

## Summary

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | high | Session signing secret falls back to a constant in the repo | fixed 8e568a2 |
| 2 | high | No rate limit on POST /api/admin/login | fixed 304e275 |
| 3 | high | Public form fields override the notification email's own parameters (Web3Forms key, reply address, subject) | fixed 12a1c59 |
| 4 | medium | /api/submissions: contact and start forms have no rate limit and store an unbounded, untyped `fields` object | fixed 3410214 |
| 5 | medium | No URL scheme validation on any stored image or link field; `javascript:` reaches `href` on public and admin pages | fixed 6168bf7 |
| 6 | medium | `.env` is tracked in git despite `.gitignore` | fixed 6d63a25 |
| 7 | medium | The marketing host has no Content-Security-Policy | fixed 30781de |
| 8 | medium | `npm audit`: 10 high, 4 moderate, 3 low | 76c0fd1: 17 to 9; xlsx, react-router-dom 7, lighthouse 13, puppeteer-core 25 open (below) |
| 9 | low | /api/planner responses carry no `Cache-Control: no-store`; the per token limiter stores the raw token as a settings `_id` | fixed 0f4d111 |
| 10 | low | A malformed `vz_admin` cookie throws inside `decodeURIComponent` and answers 500 from /api/admin/session | fixed 0f4d111 |
| 11 | low | A malformed ObjectId in several admin routes throws and answers 500 instead of 400 | fixed 0f4d111 |
| 12 | low | Crons compare CRON_SECRET with `!==` | fixed 0f4d111 |
| 13 | low | The backup carries the rate limiter documents (planner token keys) and the client error log | fixed 0f4d111 |
| 14 | low | ARCHITECTURE.md and RUNBOOK.md describe auth features that no longer exist | fixed 43fca01 |
| 15 | high | The admin password was a seven letter constant in a file anyone can read | fixed in the desktop job, see below |
| 16 | info | HSTS is not declared in vercel.json | fixed 30781de (declared explicitly) |
| 17 | info | Marketing index.html carries the admin chunk's URL in a meta tag | open, harmless |

What was confirmed sound, with the evidence, is in "Confirmed" at the end.

## Findings

### 1. Session secret falls back to a constant in the repo (high)

api/_lib/config.js:12 and :15

```js
export const SESSION_SECRET_FALLBACK = 'visualize-admin-session-fallback-2026';
export const sessionSecret = () => process.env.SESSION_SECRET || SESSION_SECRET_FALLBACK;
```

api/_lib/auth.js:16 signs `${expiresAt}.${hmac}` with `sessionSecret()`.

Exploit: if SESSION_SECRET is unset in Vercel (the RUNBOOK's own env table
says "sign in still works" without it), anyone who has read this repo can
mint a valid `vz_admin` cookie for any expiry with one line of Node and is
the admin on every endpoint, with no password, forever, and rotating the
password does nothing. The repo is private, but "private repo" is not a
secret store: a laptop, a fork, a CI log, or a future public push all leak
it. The fallback exists so "sign in can never fail on a missing secret",
which is exactly backwards for a signing key.

Fix: the fallback is gone from production. `sessionSecret()` throws when
SESSION_SECRET is unset and the code is running on Vercel (`VERCEL=1`,
which covers production and preview deployments, both of which are on the
internet). Local development and the node tests keep a fallback so nothing
needs an env file to run. api/admin/login.js and session.js catch the throw
and answer 500 `{ error: 'SESSION_SECRET is not set' }`, so a deployment
without the variable refuses every sign in instead of silently signing with
a public string. RUNBOOK's env table and rotation section say so.

### 2. No rate limit on POST /api/admin/login (high)

api/admin/login.js:23 to :40. The compare is constant time (sha256 of both
sides, `timingSafeEqual`), the password is not in any client bundle
(confirmed by grepping dist/, see "Confirmed"), but nothing counts
failures. RUNBOOK line 104: "There is no login rate limit."

Exploit: the password is a single constant. An online guess costs one POST
and the endpoint answers at full speed, so a dictionary of a few hundred
thousand words runs in minutes from one machine.

Fix: 10 failures per IP per 15 minutes, in the settings collection under
`rate:login:<sha256(ip) truncated>`, the same rolling window shape the
review and planner limiters use (stamps trimmed on every read, the document
never grows). The 11th attempt inside the window answers 429 with
Retry-After before the password is even read; a successful sign in clears
the counter. The body is also capped at 4KB. A limiter read failure lets
the attempt through (a Mongo outage should not lock Rob out on top of
everything else), the same choice the other two limiters make.

### 3. Public form fields override the notification email (high)

api/submissions.js:61 stores `b.fields` as whatever object the request
sent. api/submissions.js:115 to :128 forwards it to `sendEmail` as
`{ Name, Business, Email, Phone, Type, ...doc.fields, 'Open in Admin' }`,
and api/_lib/notify.js:38 to :44 builds the Web3Forms request as

```js
{ access_key: key, subject, from_name: fromName, email: replyTo, ...fields }
```

with `...fields` last.

Exploit: a POST to /api/submissions with
`fields: { access_key: 'x', email: 'attacker@example', subject: '...', ccemail: 'victim@example' }`
overrides every parameter of Rob's own notification: the reply-to becomes
the attacker's address (Rob replies to the wrong person), the subject is
theirs, a `ccemail` (a Web3Forms feature) makes Rob's account send mail to
third parties on the attacker's behalf, and a wrong `access_key` makes
every real submission's email silently fail. No cookie needed, no rate
limit (finding 4), and the honeypot only catches bots that fill `company`.

Fix: `sendEmail` puts its own keys after the spread and drops every field
whose name is a Web3Forms control (`access_key`, `email`, `subject`,
`from_name`, `redirect`, `ccemail`, `botcheck`, `replyto`, anything
starting with `_`), so a form field can only ever be a form field.
Combined with finding 4, `fields` is a flat map of strings before it gets
anywhere near the email.

### 4. Contact and start forms: no rate limit, unbounded fields (medium)

api/submissions.js:61 `fields: (b.fields && typeof b.fields === 'object') ? b.fields : {}`
and :89, where only `type === 'review'` is rate limited.

Exploit: unlimited POSTs of up to 256KB each (the route's body cap), every
one stored, every one a push notification to Rob's phone and an email.
Field names and values can be any JSON shape at any depth, so the
Submissions screen renders `[object Object]` and the CSV export gets
JSON blobs.

Fix: `fields` is normalised to a flat object of at most 40 keys, key names
limited to 60 characters of `[A-Za-z0-9 _.-]`, values cast to strings
(arrays joined with ", "), control characters stripped, each value capped
at 3000 characters. Every submission type is now rate limited per IP: 10
an hour for start, contact and other; reviews keep their 3 an hour. Same
settings collection limiter, IP hashed, window rolling.

### 5. No URL scheme validation on stored links and images (medium)

Every link and image field is stored as a plain capped string:

- api/_routes/call-leads.js:55 `imgLink = (v) => str(v, 500)` (cover, logoUrl, brand.logo, brand.images[].link, website.screenshots[].link, cards.front/back, print.items[].image, instagram.profileImage, instagram.posts[].image, instagram.highlights[].image); :90 website.url; :112 instagram.url; :115 posts[].link; :123 highlights[].link; :230 concepts[].link; :259 to :260 conceptsTracker.demoUrl/driveUrl; :295 links.*; :301 brand.logoLink; :330 reviews.googleLink
- api/_routes/posts.js:86 imageUrl
- api/_routes/concept-packs.js:24 images[].link
- api/_routes/projects.js:43 links.*; :45 deliverables[].link
- api/_routes/orders.js:31 items[].artworkLink

and rendered as `href` on the public site (src/pages/CaseStudy.jsx:212
website.url, :232 instagram.url, :257 highlight link, :272 post link;
src/pages/Review.jsx:207 googleReview) and in the admin
(src/components/LeadDetail.jsx:315, ClientWorkspace.jsx:50, :480, :488).

Exploit: a `javascript:alert(document.cookie)` saved as a client's website
URL is a live script link on that client's public page and in the admin.
Writing it needs the admin cookie, so this is a stored XSS from a phished
or borrowed admin session, not from the public, and the admin cookie is
HttpOnly so the classic payload gets nothing; but a script on
visualizestudio.org can still deface, redirect, or phish visitors, and one
in the admin runs with the admin's session. Images are lower risk
(`javascript:` in `img src` is inert in every current browser), but the
same helper covers them so the rule is one rule.

Fix: api/_lib/url.js `safeUrl(v, max)` accepts `http://`, `https://`, or a
root-relative path (`/x`, never `//x`), rejects whitespace and control
characters, and returns '' for anything else. Every field listed above
goes through it in its route's sanitize(). The public pages and the admin
link buttons also pass the value through src/lib/safeUrl.js on the way to
`href`, so a record written before this change cannot render a
`javascript:` link either. Every external anchor already carried
`rel="noopener noreferrer"` or `rel="noreferrer"` (which implies noopener);
confirmed by grep, nothing to add.

### 6. `.env` is tracked in git (medium)

`git ls-files` lists `.env`; `.gitignore` lists it too, which only stops
new additions. It was committed in 538cd0a (2026-05-11) for the retired
Python client portal and carries SECRET_KEY, DATABASE_URL (sqlite),
SIGNUP_TOKEN, an empty CALENDLY_PAT, and VITE_STRIPE_IG_LINK (a public
payment link URL).

Exploit: none today. Nothing in api/, src/ or scripts/ reads any of those
names (grepped), the portal they belonged to is gone, and CALENDLY_PAT is
blank. But a tracked env file is where the next real secret gets pasted by
habit, and the file's presence in a clone tells anyone what the deployment
expects.

Fix: `git rm --cached .env`; the file stays on disk and ignored. The values
in history are treated as burned: SECRET_KEY and SIGNUP_TOKEN belonged to
an application that no longer exists, and the Stripe link is public by
nature. No rewrite of history (it would break every clone for a secret that
guards nothing).

### 7. The marketing host has no Content-Security-Policy (medium)

vercel.json:129 to :141 sets a CSP only for host admin.visualizeclients.com.
RUNBOOK line 110: "The marketing host has no CSP header and is unaffected."

Exploit: the marketing site renders admin supplied strings from
/api/showcase on every page, and the client planner and review form are on
this host. React escapes text, so today there is no injection, but a CSP
is the layer that turns a future one (a dependency, a `dangerouslySetInnerHTML`
added in a hurry, finding 5 before its fix) from a script into a console
error. There is nothing on the marketing host that needs a third party
origin: fonts are self hosted, gsap and lenis are bundled, images come from
res.cloudinary.com over https, Calendly and Instagram are plain links.

Fix: a second vercel.json header rule for host visualizestudio.org with
`default-src 'self'; script-src 'self' 'sha256-<pre-paint script>'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: https:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
The build plugin that pins the inline script's hash into vercel.json now
replaces every `'sha256-...'` in the file, not the first, so both policies
follow the same script. Verified by serving dist/ with the header from a
local static server and walking Home, Services, Clients, a client page, the
review form and the planner in Chromium with a `securitypolicyviolation`
listener: zero violations, every audit green.

### 8. npm audit (medium)

Before: 17 (3 low, 4 moderate, 10 high). What matters at runtime:

- react-router-dom 6.28 (moderate, open redirect via `//` and `\` in
  `<Link>`/`useNavigate`): the site only navigates to its own literal
  paths, so nothing user supplied reaches a redirect, but it is one
  `npm audit fix` away.
- xlsx 0.18.5 (high, prototype pollution and ReDoS): only reachable through
  the admin's own spreadsheet import (the admin picks a file on their own
  machine and the parse runs in their browser), so the attacker has to hand
  Rob a crafted file and Rob has to upload it into his own CRM. No fix is
  published on npm for 0.18.x (SheetJS moved releases off npm).
- vite 6 (high): the dev server only; never runs in production.
- postcss, nanoid, picomatch, browserslist, @babel/core, baseline-browser-mapping:
  build time only.
- lighthouse 11 and puppeteer-core 24 (high via extract-zip, @sentry/node,
  cookie): the audit scripts, never shipped; the fix is a major upgrade of
  each.

Fix: `npm audit fix` (non breaking) for everything it covers, then the full
audit battery re-run to prove the build and every script still pass.
After: 9 (2 low, 2 moderate, 5 high): vite 6.4.3, postcss 8.5.28, nanoid
3.3.19, picomatch 4.0.7, browserslist 4.28.9, @babel/core 7.29.7,
react-router-dom 6.30.6. Open: xlsx (no published fix; the only input is
Rob's own file), react-router-dom (the remaining advisory is fixed only in
7.x, a major; nothing here navigates to user input, so the open redirect
has no entry point), lighthouse and puppeteer-core (dev only, major
upgrades, left for a tooling prompt).

### 9. Planner responses cacheable; the token limiter keys on the raw token (low)

api/planner.js sets no Cache-Control, so a client's month can sit in a
shared cache or the browser's back-forward cache with the token in the URL.
api/planner.js:49 `_id: \`rate:planner:${token}\`` writes the token a
second time into the settings collection, which the backup exports.

Fix: `Cache-Control: no-store` on every planner response; the limiter key
is `rate:planner:<sha256(token) truncated>`, so the settings collection and
the backup never carry a token outside the lead it belongs to.

### 10. A malformed cookie answers 500 from /api/admin/session (low)

api/_lib/auth.js:32 `decodeURIComponent(v.join('='))` throws on `%E0%A4%A`
and similar. api/admin/session.js has no try/catch, so a garbage cookie is
a 500 with a stack in the log instead of a 401.

Fix: the decode is wrapped; a cookie that does not decode is no cookie.

### 11. A malformed ObjectId answers 500 instead of 400 (low)

api/_routes/call-leads.js:434, :454, :474 (`new ObjectId(String(id))` in
PATCH), api/_routes/submissions.js:39 (`toIds`) and :53 (`?id=`). The route
wrapper catches the throw, so nothing leaks, but the RUNBOOK's promise that
"a bad id is a 400, never a query operator" is only half true: never an
operator, yes; a 400, no.

Fix: cast with the same `oid()` helper the other routes use and answer 400.

### 12. Crons compare CRON_SECRET with `!==` (low)

api/_routes/cron-reminders.js:38 and cron-daily.js:21. A string compare
that stops at the first wrong byte is a timing oracle in theory; over the
internet, through Vercel, against a random secret, it is not a practical
one. Fixed anyway because it is one line: sha256 both sides,
`timingSafeEqual`.

### 13. The backup exports the limiter documents and the error log (low)

api/_routes/backup.js:13 masks `settings._id === 'auth'` (which no longer
exists) and nothing else. The `rate:*` documents carried planner tokens
(finding 9) and the `client-log` document carries stack traces. Admin only,
and the lead records in the same file carry the tokens anyway, so this is
tidiness: the backup should be the data, not the plumbing.

Fix: `rate:*` and `client-log` documents are skipped.

### 14. Documentation describes auth that does not exist (low)

docs/ARCHITECTURE.md:58 "api (apiFetch with the CSRF header)", :113
"POST (rate limited)", "GET (renews the cookie)", :133 settings documents
`auth {salt, hash, changedAt}` and `login-limit`. None of these survived
the auth rebuild; a reader trusting the doc would believe in a limiter that
was not there. RUNBOOK lines 23, 104, 105 describe the fallback secret and
the missing rate limit as accepted.

Fix: both documents rewritten to match the code after this audit.

### 15. The admin password was seven uppercase letters in a public file (fixed)

api/_lib/config.js:10 a seven letter constant (its value is not written here).

It stood in the repository, which GitHub lists as public, so anyone could
read it and the limiter did not matter. Fixed in the desktop job: no file, doc or
test holds the password. `adminPassword()` reads ADMIN_PASSWORD and throws
without it, so sign in is refused (500 `ADMIN_PASSWORD is not set`) and an
empty value never matches; security-test signs in with a password it makes
up on each run and fails if a tracked file ever sets one again. The old
value is still in the git history: never use it again.

### 16. HSTS not declared (info)

vercel.json declares no Strict-Transport-Security. Vercel adds
`max-age=63072000` itself on every deployment, so the header is present in
production; this sandbox cannot reach the live hosts to show it. Declared
explicitly in vercel.json anyway (`max-age=63072000; includeSubDomains`),
so the policy is in the repo and not a platform default.

### 17. The admin chunk's URL is in the marketing HTML (info)

index.html:5 `<meta name="vz-admin-chunk">` is filled by the build and
served on both hosts; only the admin host preloads it. The chunk is static
JavaScript with no secret (confirmed, finding "Confirmed" below) and the
route it serves is cookie guarded, so knowing its URL gains nothing. Left
as is.

## Confirmed

Things the audit set out to break and could not, with what was checked.

- Cookie: `vz_admin`, HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age 30
  days (api/_lib/auth.js:25). HMAC-SHA256 over the expiry, base64url,
  compared with `timingSafeEqual` after a length check (:43 to :45). The
  expiry is inside the signed value, so it cannot be extended.
- Password compare: sha256 of both sides then `timingSafeEqual`
  (api/admin/login.js:21, :31), so the compare is constant time whatever
  the lengths.
- Nothing secret in the bundle: `npm run build`, then grep of dist/ for
  every env var name the code reads, for the password, the old
  fallback secret, `api_secret`, `sk_live`, `whsec_`, `mongodb://`, PEM
  headers and JWT shapes. The only hits are the env var NAMES inside
  AdminSettings' help copy ("Add STRIPE_SECRET_KEY for read access"). No
  value, no key.
- Git history: no `.env` other than finding 6; config.js has only ever
  held the two constants above; a grep of every commit for Stripe, Mongo,
  VAPID, Web3Forms, AWS and private key shapes finds only a redacted
  `mongodb+srv://…` in a migration script's comment.
- CSRF: with SameSite=Lax the cookie is not sent on a cross site POST,
  PATCH or DELETE, and the marketing site is a different site from the
  admin host. Every admin write is POST, PATCH or DELETE. The GETs that
  touch the database (settings creating its default documents, backup
  stamping lastBackupAt, call-leads and submissions purging tombstones
  past 30 days) change nothing an attacker would want changed and return
  JSON a cross site page cannot read. The X-Requested-With check is not
  restored; nothing needs it.
- /api/showcase: `slug` is used only when `typeof === 'string'`
  (api/showcase.js:195), so `?slug[]=x` and `?slug[$gt]=` cannot become an
  operator; the find is on two literal keys. Every response goes through
  `publicClient()`, the whitelist scripts/showcase-endpoint-test.mjs
  asserts by key against a lead stuffed with private fields, and that test
  passes. No path returns a raw document.
- /api/planner: the lead is the session's (the vz_client cookie), never a
  token's: no session is 401 `{ error: 'sign in' }` and a token on its own
  reads nothing. `biz`, on GET and POST, picks one of the businesses on that
  account through `accountLead` (the id cast, `homeId` the home, shown), and
  every read, write and limiter then runs on that business. A business that
  is hidden, someone else's or malformed, a planner that is off, a malformed
  postId and another client's or another business's postId all go through the
  one `notFound()` and are byte identical (asserted by
  scripts/planner-endpoint-test.mjs and scripts/security-test.mjs). The
  ownership check is `leadId` inside the filter, not a comparison
  afterwards, and postId is cast with `new ObjectId()`.
  The action limiter is per valid token; omitting the token is a 404
  before any counting and any database write, so there is nothing to
  bypass. The lastViewedAt stamp only runs for a valid token, so it
  cannot distinguish two invalid ones. The POST re-runs `clientFor()`
  every time, so a revoked or disabled token cannot act from a cached
  page.
- The planner and review pages set no cookie (`document.cookie` appears
  nowhere in src/), send none (the admin cookie is scoped to the admin
  host, a different site), and load no third party script (index.html and
  the bundle reference no external origin; the only cross origin requests
  are Cloudinary images). Referrer-Policy strict-origin-when-cross-origin
  sends only the origin on the outbound Calendly, Instagram and Google
  links, never the path with the token.
- Rendering: one `dangerouslySetInnerHTML` in src/ (src/shell/BootFrame.jsx:9,
  a build time constant). No `innerHTML`, no markdown or HTML library. Every
  admin and public string (captions, notes, welcome, blurbs, testimonials,
  hashtags, review text, change request notes, form fields) is rendered as
  a React text child; the Submissions screen wraps values in `String()`.
- Every MongoDB filter that takes request input casts it: ids through
  `ObjectId`, strings through `String()`, enums through `includes()`,
  search text through a regex escape, dates through `Number()`/`new Date()`.
  No request value is spread into a filter. Every write is `$set` of a
  sanitize() result; `_id`, `createdAt`, `deleted` and `leadId` are not
  keys any sanitize() emits (posts and projects delete `leadId` on PATCH;
  call-leads has no `leadId`).
- Stripe webhook: raw body, `t=` within 300 seconds, HMAC compared with
  `timingSafeEqual` after a length check (api/_lib/stripe.js:31 to :40),
  event row inserted under a unique index before any ledger write, second
  delivery is a no-op (api/_lib/stripe.js:134 to :138).
- Backup: admin guarded (api/admin/index.js:30), push_subscriptions not
  exported, stripe_events exported without `raw`.
- Headers (both hosts): X-Content-Type-Options nosniff, X-Frame-Options
  DENY, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy
  camera/microphone/geolocation/payment/usb/interest-cohort off. Admin CSP:
  script-src is `'self'` plus one sha256, no unsafe-inline, no unsafe-eval;
  connect-src `'self' https://api.cloudinary.com`; frame-ancestors none.
- /admin/* on the marketing host: vercel.json redirects it to / at the edge
  and src/App.jsx does the same client side; every /api/admin/* call is
  cookie guarded whichever host it arrives on.
- The service worker never caches /api/planner, /api/showcase or
  /api/submissions (public/sw.js:18, five admin list GETs only), so a
  revoked token cannot be served from a cache.
- Vercel functions: 10 of 12 before and after (api/_lib/url.js is a
  library under `_lib`, not a function).

## The guard that stays

scripts/security-test.mjs (wired into CLAUDE.md's script list) runs the
real handlers against an in memory MongoDB fake, the same way the showcase
and planner endpoint tests do, and asserts:

- operator injection: `{ "$gt": "" }` as slug, token, month, postId, id,
  ids, leadId, status, type, q, days, and the login password, on every
  public and admin query, is refused or cast, never matched
- a `javascript:` URL, a `data:` URL, a protocol relative `//` URL and a
  URL with a newline, in every image and link field of call-leads
  (showcase and otherwise), posts, concept-packs, projects and orders,
  stores as an empty string, while `https://` and a root relative path
  store unchanged
- a `<script>` tag in every text field that reaches a public page
  (showcase blurb, notes, captions, testimonials, planner welcome, post
  caption, hashtags, note, review text, change request note) is stored
  verbatim (React escapes it) and never re-emitted as HTML by any endpoint
- the planner: a malformed token, a token for a disabled planner, an
  unknown token and no token answer the same bytes; a cross client postId
  is that same 404; a revoked token stops on the next call
- the login limiter: 10 wrong passwords lock the 11th out with 429 and a
  right one after the window succeeds
- the submission limiter and the field normaliser: an 11th contact form in
  an hour is 429, nested `fields` flatten to strings, and reserved
  Web3Forms keys never reach the email
- the concepts answers (Review each, section 4c of security-test, the
  checks in scripts/concepts-review-lib.mjs): a direction id from another
  set is the same 404 and writes nothing; a note is cut at 1,000
  characters and stripped of HTML tags before it is stored (notes on the
  public concepts door are plain words, so this is a change from the
  stored verbatim rule above for that door); an answer on a For reference
  direction is refused; Not this one is refused unless the set allows it;
  Needs changes without a note is refused; decide and submit on a Pick one
  set, and approve or change on a Review each set, are 409; Send my answers
  with an unanswered item is 400 and does not lock; a second submit and an
  answer after a submit are 409; the admin cannot change the mode, Not
  this one or which items need an answer once the client has sent, cannot
  send a Review each set with nothing to decide, and cannot write or erase
  a client's answer by saving the editor. scripts/concepts-guard-proof.mjs
  cuts each of the 13 guards out of a copy of api/ in turn and requires the
  guard's own check to fail, so a guard nothing tests cannot sit there.

## Client docs (the docs job)

Docs are Rob's private notes per client, so the door is the admin session and nothing else: no public link, no public endpoint, nothing on the marketing site reads the collection. Section 4d of `scripts/security-test.mjs` runs the checks in `scripts/docs-lib.mjs` against a copy of `api/`; `scripts/docs-guard-proof.mjs` cuts each of the 15 guards out of a copy in turn and requires the guard's own check to fail.

| Guard | What it stops | Check |
|---|---|---|
| admin-only | every docs method without the admin cookie is 401 and writes nothing | `admin: false` on the route makes it fail |
| block-type | a block of a type the schema does not know (iframe, script, anything) is not written | the type check removed, an iframe block with a reference is stored |
| text-cap | a paragraph is cut at 4,000 characters | the cap removed, 10,000 stored |
| block-cap | a doc holds at most 400 blocks | the slice removed, 600 stored |
| link-url | a link or link mark that is not http or https (javascript:, data:, spaces) is emptied; only bold, italic and link survive as marks | the check removed, javascript: stored |
| image-host | an image keeps only an https URL on res.cloudinary.com | the host check removed, any https host stored |
| ref-same-client | a reference to another client's concept set, project, task, invoice or file, or to nothing, is 400 and the doc is not written; a reference already stored stays savable | the check removed, all of them stored |
| project-same-client | a doc cannot be attached to another client's project, on create or edit | the check removed |
| whitelist | a PATCH writes title, type, projectId, pinned and blocks only: leadId (moving a doc to another client), deleted, template and createdAt are ignored | the fields added to sanitize(), the doc moves |
| deleted-readonly | a doc in Recently Deleted cannot be edited | the filter removed |
| purge-needs-deleted | purge removes a doc only after it is deleted | the check removed, a live doc is purged |
| doc-cap | a client holds at most 300 docs | the cap removed |
| lead-exists | a doc for a client that does not exist is 400 | the check removed |
| type-whitelist | an unknown type is General, a title is cut at 160 | the whitelist removed |
| list-meta | the list answers titles and the block text for search, never the blocks | the projection removed |

Rendering: no stored string is ever read as markup. Text goes into the page as text nodes inside strong, em and a built with createElement, read back by `domToRuns` which keeps text, bold, italic and an http or https link and nothing else; paste is plain text; the print sheet draws React text and links through `safeHref`. The security test scans every file that draws or edits a doc (`src/components/docs`, the doc pages, `src/lib/docs.js`, `docTemplates.js`, `src/shared/docBlocks.js`) for `dangerouslySetInnerHTML`, `innerHTML =`, `outerHTML =`, `insertAdjacentHTML` and `document.write(`, and first shows the detector catches each. The browser audit types `<img src=x onerror=...>` and a script tag into a block and checks nothing ran and nothing was created.

Not done: the doc images are uploaded to Cloudinary through the existing unsigned preset (the same flow as the showcase), so a deleted doc leaves its images on Cloudinary, as clearing any other image field does.

## The caller (Billy's Call Room, part 1)

Billy is a second person with a login, so every wall here is on the server and each one is proven: `scripts/caller-test.mjs` runs the checks in `scripts/caller-lib.mjs` against the real handlers (108 checks, also run as section 4e of `scripts/security-test.mjs`), and `scripts/caller-guard-proof.mjs` cuts each wall out of a copy in turn and requires that wall's own checks to fail (41 walls). A cut copy that makes the checks throw counts as a failed proof.

| Wall | What it stops |
|---|---|
| cookie-payload, role, admin-refuses-caller | `vz_caller` is signed with SESSION_SECRET over `caller:<version>:<expiry>` and scoped to Path=/api/caller; neither cookie verifies as the other. An admin cookie is 401 on the caller route and a caller cookie is 401 on every admin route. `route()` takes a role; nothing skips the guard. |
| version-kill, can-sign-in | Pause now, Reset passcode and Can sign in off bump the version, so the cookie Billy holds stops verifying on his next request. |
| passcode-hash, login-body, login-limiter | the passcode is a scrypt hash and a salt, never plain text and never logged; sign in is a POST body, never query values; ten wrong tries in fifteen minutes per address is 429; a wrong email, a wrong passcode, a paused account and a missing account answer the same bytes. |
| team-secrets, backup-out | `passHash`, `passSalt` and `version` are in no response, Rob's own included (his access, his day, the event types); `team` and `team_activity` are not in the backup. |
| read-line, write-line | a lead that is booked, a deal, a client, declined or deleted is 404 on every caller read and write, the same bytes as a lead that does not exist, and nothing is written. |
| whitelist, log-notes, booked-word | every response goes through api/_lib/callerView.js; a forbidden value planted in every field of a lead never appears; a call note is there only when Billy made the call; a lead he booked is one word. |
| write-whitelist, stamp, stamp-log, activity | a write reads only the fields its action names; who and when are stamped on the server whatever the request says; each write is one `team_activity` row. |
| outcome-parity, callback-past, outcome-rob-list | an outcome writes what the console writes; a callback in the past is refused; a lead on a list Rob calls cannot be logged or booked until Billy moves it. |
| rob-list-confirm, rob-list-switch, lists-together, system-list, rename-own | a move off Rob's list needs `confirm: true` and is 403 when Rob switched it off; a move writes the list and the lead together; Callbacks due is never filled, renamed or reordered by the caller; Billy renames only the lists he made. |
| slot-check, book-write, booked-by-once | the slot is checked at the write (409 when taken or not one of the open times); the booking is the console's booked outcome with `bookedBy` from the server, set once and never changed. |
| book-push, book-push-pref, book-draft | Rob's push says to add it to his calendar and obeys his toggle; the confirmation is a draft through the drafts path and nothing is sent. |
| open-minus-crm, open-cache, open-read-only, open-fallback | a time the CRM already holds is not offered; Calendly's answer is cached five minutes under a `rate:` key; every request to Calendly is a GET; when Calendly cannot answer the weekly hours stand in. |
| no-destructive, no-send | the caller route has no hard delete, no merge and no import; none of the caller files can send an email or a text (email-safety-test scans them too, and every file under a `room` folder in src). |
| no-store, sw-no-cache | caller responses are `Cache-Control: no-store`, and public/sw.js never answers or stores a `/api/caller/` request (sw-test). |

What is deliberately not here: a rate limit on the caller's own writes (he is one trusted person behind a cookie, like Rob), and CSRF tokens (the cookie is SameSite=Strict and scoped to /api/caller).

## Quotes (the Quotes page)

`api/_routes/quotes.js` is one more admin route behind `route()` (the admin cookie, the method list, the body cap, one try/catch); there is no public door and nothing in it sends.

- **Filters are cast.** `id` goes through `ObjectId`, `leadId` must be 24 hex characters or it matches nothing (quotes-test sends an operator object and gets no rows).
- **The whitelist.** `sanitize()` names `leadId`, `lines`, `retainerPitch`, `note`, `privateNote`, `validDays`, `status` and `emailLogId`. The number, the author (`by`), the times, `deleted`, `business` and `person` are not writable: the names are copied from the lead at the write, and a lead id that names no lead is refused.
- **Lines.** A price list line is kept only when its id and list price are pricing.js's for its kind; one that is not refuses the whole save. A custom line's supplier link is the one URL on a quote and goes through `safeUrl()` (a `javascript:` link is dropped; quotes-test and the deal.quote check both plant one) and through `safeHref()` at the render. Text is stored as text and drawn as text; no quote field is ever written as HTML.
- **What a client can receive.** The quote email, the copied text and the deposit invoice are built from a line's label, quantity and charged price alone. Cost, supplier link, line note, list price, what is off list and the private note are not inputs to them (quotes-test, email-test over the server's rendered HTML, quotes-ui-test).
- **Saved items** ride on the admin settings read. They carry Rob's cost and supplier, so they must stay off any public response; `/api/showcase`, the portal and the caller view do not read the settings document `quotes`.
- **The caller.** Billy's view never carries the deal, so `deal.quote` (which may carry a custom line's cost) does not reach the Call Room. When part 2 lets Billy draft a quote, the caller route must answer through a view that leaves `cost`, `supplierUrl`, the line `note` and `privateNote` out.

## Stickies (the stickies job): the privacy wall

`api/_routes/stickies.js` is one more admin route behind `route()` (the admin cookie, the method list, a 16 KB body cap, one try/catch). A sticky is Rob's alone.

- **The wall.** No client read, portal door, planner door, showcase, concepts page, review page, caller (Billy) endpoint, email, push, export or log line carries a sticky or its text. stickies-test seeds notes with a secret on a lead that has a portal, a planner, a review link, a showcase entry, concepts and a meeting, and on a lead Billy can see, then calls every one of those doors against the real handlers (the portal and app door and Rob's preview through a real sign in, Billy's door through his own cookie, the reminders cron and the push sweep, the export, every email template rendered) and checks two things at each: the secret and the ids never appear, and the door never touches the `stickies` collection. The admin route refuses Billy's cookie.
- **Casts and the whitelist.** `lead` and `meeting` filters are cast (a bad value is 400, an operator object never reaches a filter); `sanitize()` names text, color, pinned, done, leadId and meetingAt only; leadId must name a lead that exists; meetingAt must equal that lead's meeting now; every write is `$set`.
- **No hard delete.** DELETE stamps deletedAt; nothing in the route removes a document.
- scripts/stickies-guard-proof.mjs puts each guard back as its fault in a copy of api/ (the admin guard, the whitelist, the lead cast, the meeting check, a sticky in the portal read, a sticky in a caller view, a hard delete; 7 cuts) and names the checks that must fail.

## The client app (the client app job)

A client's portal, with Posts as one of its pages, is behind their own four
digit code on app.visualizeclients.com. Four digits are short, so these carry it:

- The code is a scrypt hash and a salt on the lead (`portal.code`), never
  the digits, and no response to a client carries any part of it: the
  never-send list is `CODE_SECRET_KEYS` (hash, salt, version, fails,
  lockedUntil, locked) in api/_lib/clientSession.js, and client-app-test and
  security-test 4f scan every client response for them. The CRM's list read
  and the backup carry its status only (codeStatus: set, setAt, locked,
  lockedUntil, fails); a CRM portal save carries the stored code forward and
  never takes one from a request.
- Weak codes are refused on the server: four of one digit, straight runs
  up or down, and the ten most picked codes (src/shared/clientCode.js and its
  byte for byte mirror).
- Lockout per lead: the fifth wrong code in a row locks fifteen minutes (a
  try during it is refused unread and not counted), the tenth locks until Rob
  resets it and pushes him once. A right code clears the count. Each wrong
  code is written over exactly the count that was read and the lock goes in
  that same write, so codes sent at the same moment are counted one by one
  (client-app-test section 7b). The lock is
  told only to the holder of the setup link or of the right code; by phone or
  email a wrong code is the same 401 as any miss.
- Per IP: twenty tries an hour on set and on sign in, through the shared
  limiter, so codes cannot be sprayed across many phones. A try is taken
  before it is answered (`rateTake`, api/_lib/limit.js), here and on a shared
  form's PIN, so a burst gets no more than one after another does.
- The door never says which phones are clients: no match, two matches and a
  wrong code are one `401 { error: 'did not match' }` after the same scrypt
  (a dummy salt when there is no lead).
- The session is `vz_client`, HttpOnly, Secure, SameSite=Lax, Path=/, host
  only, 365 days, HMAC SHA-256 with SESSION_SECRET over
  `client:leadId:version:expiry`, so it never verifies as the admin's or the
  caller's cookie. The signature is checked with no database; the doors then
  load the lead and refuse a cookie whose version is not the stored one.
  Setting a code and Reset code both bump the version, which signs out every
  device. Reset code also forgets this client's own phones
  (push_subscriptions, their lead id and role client only), so a signed out
  phone gets no more pushes; a phone that signs in again turns pings back on.
  A hard lock leaves devices already signed in alone, so a stranger
  locking the code cannot lock the real client out.
- A token only opens the code door. Every data read and write takes the lead
  from the cookie; a token with no session is `401 { error: 'sign in' }` on
  every door (security-test 4f walks thirteen). Every whitelist, cap, per
  client limiter and 404 rule is unchanged.
- The walkthrough's memory is one action on the portal's door, `tour`, with
  exactly one of `step` (one of eight fixed ids), `finish: true` or
  `skip: true`: it writes `portal.tour` on the session's own home lead, by
  `$set` on its own keys, under its own limiter (rate:ptour, 120 an hour), and
  nothing once it is finished. It pushes nothing. Practice never reaches a
  door: it is answered in the browser. Only Rob's Show it again (the op
  `tour_reset`, behind route()) clears it.
- A client's phone belongs to the account. A push about a linked business is
  sent to the home lead's devices (`deviceLeadId`, api/_lib/clientDevices.js)
  and opens that business's own path; a business that is not shown to them
  reaches nobody, and no push carries a caption, an amount or a token.
- Rob's previews are behind route() and the admin cookie, stamp nothing and
  make no client cookie. No push and no email carries a token once the client
  has a code; the setup link Rob sends is the one token in a URL.
- scripts/client-app-guard-proof.mjs puts each of these back as its fault in
  a copy of api/ (18 cuts) and client-app-test must fail.

