# Custom forms: the contract

Written by the lead in milestone 1. Subagents build against it and may not change it; only the lead changes it, and logs why in
docs/FORMS-DECISIONS.md. Where a screen and this file disagree, this file wins.

## Modules (lead owned)

| File | What it is |
| --- | --- |
| `src/shared/formFields.js` | The schema. Mirrored byte for byte in `api/_lib/formFields.js` (forms-test asserts it). The only way in. |
| `api/_lib/forms.js` | The server half: views, draft, submit, request status, reply, task sync, the portal change row, the due reminder. |
| `api/_routes/forms.js` | Rob's route, `/api/admin/forms` (rewrite to `/api/admin/index?r=forms`), behind `route()`, admin only, 64 KB. |
| `api/_routes/portal-public.js` | The client's door, `/api/portal`, actions `form_get`, `form_save`, `form_submit`, `form_reply`. 64 KB. |
| `src/lib/formsApi.js` | The CRM's calls to the route. Screens call these and nothing else. |

### What formFields.js exports (use these, never re-type them)

`FORM_MODES` (`change`, `collect`), `FORM_STATUSES` (`draft`, `sent`, `answered`, `closed`), `REQUEST_STATUSES` (`new`,
`working`, `need_info`, `done`), `REQUEST_STATUS_LABEL` (New, Working on it, Need more info, Done), `PRIORITIES` (`low`,
`normal`, `high`), `PRIORITY_LABEL` (Whenever, Soon, Urgent), `REQUESTS_LIST` (`'Requests'`), `PREFILL_KEYS`, `FORM_CAPS`,
`FIELD_TYPES` (`{ id, label, icon }` x 10), `FIELD_TYPE_IDS`, `fieldTypeOf`, `sanitizeField`, `sanitizeForm(input, prev)`,
`sanitizeAnswers(form, groups, { strict, check })`, `requestsFromAnswers`, `requestTaskText`, `requestPatch`, `requestReply`,
`clientRequest`, `FORM_TEMPLATES`, `formTemplateOf`, `formFromTemplate(id)`, `prefillFor(form, facts)`, `roundLine({ used, max,
price })`, `sendLabel(form, n)`.

Field types (id: label): `short` Short answer, `long` Long answer, `choice` Multiple choice, `checks` Checkboxes, `date` Date,
`link` Link, `file` Photo or file, `page` Page picker, `color` Color, `priority` Priority.

Answer shapes per type: `short`, `long`, `page`: string. `choice`: one of `options`. `checks`: array of `options`. `date`:
`YYYY-MM-DD`. `link`: an https URL (safeUrl). `file`: array of upload URLs on the studio's Cloudinary cloud (at most 6).
`color`: `#rrggbb`. `priority`: `low`, `normal` or `high`.

A required `checks` question with one option is a consent: it must be ticked (Testimonials, "Okay to post this on the website?").

## Collections (additive)

**forms** `{ _id, leadId, projectId, templateId, title, intro, mode, usesRound, allowRepeat, dueAt, fields: [{ id, type,
label, hint, required, options?, prefill? }], status, sentAt, sentVia, answeredAt?, sendingAt?, dueRemindedAt?, createdAt, updatedAt,
deleted, deletedAt? }`. Index `{ leadId, deleted }`. `sendingAt` is the hold one send of a form taken once has while it is
written (fifteen seconds at most): the form turns answered only when the answers are stored, and a
save or a send that meets the hold is a 503 That did not save. Try again.

**form_responses** `{ _id, formId, leadId, formTitle, mode, source?, answers: [ { fieldId: value } ], draft, submittedAt,
roundUsed (number or null), extraRound, requests: [request], createdAt, updatedAt }`. One draft per form and client at most.
`source: 'portal'` is the portal's Ask for a change (formId empty). Indexes `{ formId, leadId }`, `{ leadId, submittedAt }`.

**request** `{ id, title (80), page, priority, text, files, status, question, answer, taskId, createdAt, updatedAt, askedAt,
answeredAt, doneAt }`. Change mode only. `taskId` starts `fr` (a form) or `sc` (the portal's site change).

## Rob's route: /api/admin/forms (src/lib/formsApi.js)

| Call | Body or query | Answer |
| --- | --- | --- |
| `formsApi.list(leadId?)` | GET `?leadId=` | `{ forms: [{ ...form, id, answers, requestsOpen, requestsNeedInfo }] }` newest edit first, deleted left out |
| `formsApi.get(id)` | GET `?id=` | `{ form: { ...form, id }, responses: [{ ...response, id }] }` (sent, not drafts) |
| `formsApi.templates()` | GET `?a=templates` | `{ templates: [{ id, title, mode, intro, count }] }` |
| `formsApi.preview(id)` | GET `?a=preview&id=` | the door's `form_get` answer for that form, `draft: null` |
| `formsApi.requests(leadId?)` | GET `?a=requests&leadId=` | `{ requests: [{ ...request, responseId, formId, formTitle, leadId, business, firstName, submittedAt }] }` |
| `formsApi.create(leadId, templateId?, projectId?)` | POST | `{ form }` a draft (400 unknown template, 404 unknown lead) |
| `formsApi.patch(id, set)` | PATCH `{ id, set }` | `{ form }`; `set` through `sanitizeForm`; `status` only `closed`, or `sent` from `closed` |
| `formsApi.markSent(id, via)` | POST `?a=sent { id, via }` | `{ form }` status `sent`, `sentAt`, `sentVia` (`sms`, `share`, `email`, `copy`); 400 with no question |
| `formsApi.setRequest(responseId, requestId, status, question?)` | PATCH `?a=request` | `{ request }`; `need_info` needs `question` (400); `done` and back finish and reopen the task; `need_info` pushes the client once, no text |
| `formsApi.remove(id)` | DELETE `{ id }` | `{ ok: true }` soft delete |

## The client's door: POST /api/portal (the session's lead only)

No session, or a token alone: 401 `{ error: 'sign in' }`. A form that is not this client's, not open to her (`sent`, `answered`, or placed in
her app: `formOpenToClient`, below), or deleted: 404. Each action has its own limiter (429 with Retry-After): `form_get` 120 an hour, `form_save` 240 an hour,
`form_submit` 20 a day, `form_reply` 30 a day.

| Action | Body | Answer |
| --- | --- | --- |
| `form_get` | `{}` | `{ forms: [{ id, title, intro, mode, dueAt, status, hasDraft }], requests: [{ ...clientRequest, responseId, formTitle }] }` (the forms in Needs you, Your answers and Your requests on Project) |
| `form_get` | `{ id }` | `{ form: { id, title, intro, mode, usesRound, allowRepeat, dueAt, fields, status }, draft: { groups, savedAt } or null, prefill: { fieldId: value }, pages: [label], round: { projectId, used, max, price, over, line } or null, client: { firstName, business } }` |
| `form_save` | `{ id, groups }` | `{ ok, groups, savedAt }` (409 when answered and not repeatable) |
| `form_submit` | `{ id, groups }` | `{ ok, responseId, requests: [clientRequest], extraRound, line }`; 400 `{ error, missing: [{ group, field, label }] }`; 409 answered and not repeatable |
| `form_reply` | `{ responseId, requestId, text }` | `{ ok, request, line }`; 400 when not waiting on them or empty; 404 another client's |

`groups` is an array of `{ fieldId: answer }`, one per repeat group (one unless `allowRepeat`, at most 20). `pages` empty
means the page picker is free text. `round.line` is the text to show ("This uses round 2 of 2." or the extra round line with
the price from pricing.js). Uploads go through `uploadToCloudinary` (src/lib/cloudinary.js), the path site_change uses; the
door keeps only the studio's own cloud.

## What a send does

Change mode: one request per group, each one task on the lead's `Requests` checklist (`addTask`, id `fr...`, due today 5 PM New
York), in the same lead write; with `usesRound`, one round on the newest active project (`revisions.used + 1` and a log line
`{ at, note: 'Form: <title>', extra }`); past the included rounds it still takes it, `extra: true`, used unchanged. Collect
mode: the answers, one task "Read <title> answers" on the Portal list, no request, no round. Either way the draft is removed,
the form turns `answered`, and Rob gets one push naming the count or the form, with no answer text.

## The two ways a request and its task move together

- The CRM's Done on a request is `completePatch(record, request.taskId, true, ctx)` through the lead patch helper
  (src/lib/taskWrite.js), like any task; the lead PATCH then marks the request done (`syncRequestsFromTasks`). Unticking opens
  it again (Working on it). Other statuses go through `formsApi.setRequest`.
- `formsApi.setRequest(..., 'done')` also finishes the task on the server, for a screen with no record loaded.

## Pushes (never a text, never an answer)

Rob: "<n> changes from <business>" or "<business> answered <form>", body "Open the record to read them."; a reply: "<business>
answered your question". Client: "Rob has a question" / "Open the app to answer it."; the due reminder "A form is due
tomorrow" / "Open the app to finish it.", the day before at 9:00 New York from the reminders cron, once per form
(`dueRemindedAt`).

## Paths

CRM: `/clients/:id/forms` (the client's forms), `/clients/:id/forms/new`, `/clients/:id/forms/:formId` (builder),
`/clients/:id/requests` (one client's requests); `/requests` (every client's, under Home's groups); `/preview/forms/:id` (the
client's view, no write control). Each backs up one level through src/shell/backTree.js (record, or Home for `/requests`).
Client app: `/forms/:id` (the form screen, focused, Back to where it was opened, else Home) and `/ask/:id` for an ask, plain or under
`/b/:biz`; an open form is a row in Needs you (`/needs`); Your requests is a card on Project.

## Wiring already in place (lead, milestone 1)

AdminApp sections `formBuilder` (lazy `src/pages/AdminFormBuilder.jsx`, props `{ formId ('' for new), templateId, lead,
projects, loading, onPatchLead, onBack }`) and `requests` (lazy `src/components/forms/RequestsScreen.jsx`, props `{ lead,
forClient, leads, loading, onPatchLead, onBack }`); the record's `forms` section (`src/components/forms/BuilderSection.jsx`,
default export `FormsSection({ rec })` and `formsSummary(rec)`), in the client mode right after Project; Home's Requests row
(nav id `requests`, icon `ClipboardCheck`); backTree parents for every path above; the client app's `/forms/:id`
(`src/clientapp/forms/FormScreen.jsx`, props `{ id }`; focused chrome, title Form), a row per open form in Needs you (src/clientapp/portal/screens/Needs.jsx), `YourRequests.jsx`
on Project; `/preview/forms/:id` renders `FormScreen` with `{ api:
'/api/admin/forms?a=preview&id=...', readOnly: true }`; `previewPath('forms', formId)` builds its link; icons `ClipboardCheck`
and `MessageQuestionCircle` are in the kit's registry. Audit fixtures: scripts/audit-forms-fixtures.mjs (clients L11 and L12).

## Shared by link (portal fixes; api/_lib/formShare.js, docs/PORTAL-FIXES-DECISIONS.md)

A collect form with an "Okay to post" question can be opened by anyone with its link, so a client's team can add testimonials
without an account. A change form is never shared; neither is a closed form.

**Data** (additive, `$set` only). `forms.share { on, token, version, pinRequired, pinEnc, clientCanManage, createdAt,
rotatedAt }`: the token is 22 characters of base64url minted on the server and never a portal token; `pinEnc` is the four digit
PIN sealed under SESSION_SECRET (AES-GCM), never stored as digits, never weak (the clientCode rule), never in any answer, the
backup or a log; a new link or a new PIN bumps `version`, which shuts every open `vz_form` cookie. `forms.lastLinkAt` is the
last link answer. `form_responses` gained `via: 'link'`, `senderName` (the required Your name), `consent` and `seenAt` (empty
until Mark all seen). At most 200 link answers per form; no uploads through a link.

**Rob's route** (behind route()): `formsApi.share(id, op, value)` is PATCH `?a=share { id, op, value }` with op `on`, `off`,
`pinRequired`, `manage`, `link` or `pin` (a typed PIN is checked, else one is minted), answering `{ form, share }` where only
Rob's own answers carry the digits (`shareView` withPin); the list carries the share without them. `formsApi.seen(id)` is PATCH
`?a=seen { id }` stamping `seenAt` on the link answers. Turning the link on never marks the form sent: only LinkSend's onSent
does (`?a=sent`), and Draft an email goes through the Drafts rule with the link and never the PIN.

**The public door** (api/_routes/app-public.js on /api/app/:action, no session): `share_open` (GET `?token=`), `share_pin`
(POST `{ token, pin }`) and `share_submit` (POST `{ token, senderName, answers }`). Every token that is not open (unknown,
rotated, off, closed, deleted, not shareable, a business that is gone) is the one 404 `{ error: "This link isn't open" }`. Five
wrong PINs lock that link for that address for fifteen minutes (423 with the minutes); the address limiter is twenty share_pin
an hour, 120 share_open and 60 sends. A right PIN sets `vz_form` (Path=/api/app, HttpOnly, Secure, SameSite Lax, 30 minutes,
signed over form, id, version and expiry), which opens nothing else. `share_open` answers the badge (`look`), the short name Rob
set, the title, who shared it (the home's first name), whether a PIN is asked, `full`, and the questions only once nothing
more is asked. A responder never reads another answer.

**The client's three actions** on /api/portal (her session, only while Rob's Let them manage it is on, her own collect form on
that business; anything else the one 404): `share_toggle { id, on }`, `share_pin_new { id }` and `share_view_pin { id }`. Her
Collected (`collected { count, team, rows }`) and the share without the PIN ride on the form block's read, and draw inside that
block once it is open.

**Pushes.** Rob: "New testimonial for <business>" (or "New answer"), body "From a shared link. Open the form to read it.". The
client: "New testimonial from your team", inside the client quiet hours rule. No name, no answer text and no token in either.

**Paths.** The share page is `/f/:token` on the app host (src/clientapp/share/), no session, no tab bar, no sidebar. Hooks:
`data-forms="share-card"`, `share-link`, `share-pin`, `new-count`, `new-dot` on Rob's builder; `data-collect="true"` and
`data-block="team-link"` (`data-action="text-team"`, `copy-team`, `new-pin`) in the client's portal; `#sh-pin-input`,
`.sh-box` and `.sh-root[data-state]` on the share page.

## Asks, autosave, Send changes and Responses (portal asks job; docs/PORTAL-ASKS-DECISIONS.md)

- **An ask** is a form with `kind: 'ask'`: collect mode, one long question (`a1`), the title the question cut to 80.
  Rob makes it with `POST /api/admin/forms?a=ask { leadId, question }` (1 to 600 characters); it is stored sent at once
  (`sentVia: 'app'`, it shows inside her own app and no link goes anywhere) and pushes her once, "Rob asked you
  something", with no text of the question. An open ask is a row in Needs you that opens its own screen (`/ask/:id`: the question, one
  box that saves itself); Send to Rob is `form_submit`; an answered ask leaves the list.
- **Autosave**: the form screen and the ask card save through `form_save` a second and a half after she stops typing
  (useAutoSave: retries at 2, 4, 8 and 15 seconds), with the Saving, Saved and "Not saved, retrying" chip. Back and Done
  for now save first. A save that fails keeps her text in memory for the next open. `pfsave` is 240 an hour.
- **Send changes**: a collect form she sent (not repeatable) reopens on her sent answers (`form_get`'s `sent`) and does
  not autosave; Send changes is `form_submit { resend: true }`, which updates that same response (`editedAt`) and pushes
  Rob once with no text. A plain second send is still 409, and a change form never resends.
- **The section heading** is the eleventh field type (`heading`): no answer, never required, a title over the questions
  after it. `QUESTION_TYPE_IDS` is the ten that take an answer; `answeredCount(form, groups)` counts those.
- **The list** (`form_get` with no id) rows add `kind`, `question`, `fieldId`, `answer`, `answered`, `total` and
  `state` (new, progress, or sent for a collect form she sent in the last two weeks, Look over your answers).
- **Responses**: `GET /api/admin/forms?a=responses&lead=<id>` (the id cast; anything else 400) reads every form on the
  account (the home and the businesses it lists that point back at it), drafts as In progress, team link answers, and
  every ask not touched yet as Waiting on them; each row through `responseRow`'s whitelist (contract C7).
  `PATCH ?a=seen { responseId }` marks one row seen. The page is /clients/:id/responses (src/pages/AdminResponses.jsx).
- The template `business-questions-trucking` (Business questions): four headed sections, twelve optional questions.

## Placed in her app (inline forms job; docs/INLINE-FORMS-DECISIONS.md)

The sent rule had one way in: a form turns sent only from LinkSend's onSent (`?a=sent`). It now has a second way to reach her,
which is not sending: **placed in her app**. A form that a block on her portal refers to (a form block, or a button whose
action is Open a form) is open to her, the same as a sent one.

- **The one rule** is `formOpenToClient(db, lead, form)` in api/_lib/forms.js, mirrored nowhere: this lead's own form, not
  deleted and not closed, that is `sent` or `answered`, or whose id a block refers to in a layout of one of the account's
  shown businesses (`placedFormIds`: the home's own layout; a linked lead's only while its `homeId` is the home and `shown`
  is true, accountLead's rule; the Main portal's layout only with two or more shown businesses, and only for forms of those
  businesses). A form referenced from another client's layout never opens: the one 404.
- **Where it holds**: the door's `formOf` (form_get with an id, form_save, form_submit, and Rob's preview parts), her list
  (`formsHome`), the portal GET's `forms` rows that FormBlock reads (`blockData`), and Main's Needs you (each form row also
  carries `blockId` and `tabId`, where it sits on that business's own portal, beside `biz`). All of them read
  `openFormsOf`, which runs every candidate through `formOpenToClient`. form_reply stays keyed on her own response.
- **Placing is not sending**: no `sentAt`, no status change (the form stays `draft` in the database), no push, no email. What
  she reads computes the status: a placed draft reads `sent` (`asClientForm`). Taking the block off closes the door again
  (a draft no block refers to is the one 404); anything she saved stays in her draft row.
- **Let them know** is the only push placing can make: `PATCH /api/admin/forms?a=notify { id }` (`formsApi.notify`), behind
  route() and the builder's confirm sheet, one push per tap, "Rob added a form to your app" / "Open the app to fill it in.",
  no text of the form; 409 for a form not placed and open to her. It stamps nothing, so it never marks a form sent.
- **Rob's reads**: `GET ?leadId=` and `GET ?id=` carry `placed` (a form not sent that is open to her through a block); the
  record's Forms section reads it as In their app instead of Not sent. In the builder a placed form block shows "They can
  answer this in their app now." and Let them know, and a draft form block is no longer listed as hidden.

## Hooks for tests (every screen carries these; forms-ui-test reads them)

| Hook | Where |
| --- | --- |
| `data-forms="section"` | the record's Forms section root |
| `data-forms="open-requests"` | the Open requests card |
| `data-form-row={formId}` | one form row in the section |
| `data-forms="builder"` | the builder's root; `data-question={fieldId}` on each question row |
| `data-forms="type-sheet"` | the Add a question sheet |
| `data-forms="requests"` | the Requests screen's root; `data-request={requestId}` on each row |
| `data-forms="request-sheet"` | the request sheet |
| `data-forms="form"` | the client's form screen; `data-group={index}` on each repeat group |
| `data-forms="your-requests"` | Your requests in the Project tab; `data-request={requestId}` on each |

Button and heading words the test may read: Send to {first name}; Add a question; Copy as prompt; Ask {first name};
Send {n} changes to Rob (sendLabel); Add another change; Add
another answer; Remove; Your requests; Rob asked:.
