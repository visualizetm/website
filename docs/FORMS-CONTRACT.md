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
label, hint, required, options?, prefill? }], status, sentAt, sentVia, answeredAt?, dueRemindedAt?, createdAt, updatedAt,
deleted, deletedAt? }`. Index `{ leadId, deleted }`.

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

No session, or a token alone: 401 `{ error: 'sign in' }`. A form that is not this client's, not `sent` or `answered`, or
deleted: 404. Each action has its own limiter (429 with Retry-After): `form_get` 120 an hour, `form_save` 60 an hour,
`form_submit` 20 a day, `form_reply` 30 a day.

| Action | Body | Answer |
| --- | --- | --- |
| `form_get` | `{}` | `{ forms: [{ id, title, intro, mode, dueAt, status, hasDraft }], requests: [{ ...clientRequest, responseId, formTitle }] }` (the Home card and Your requests) |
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
Client app: `/forms/:id` (the form screen, focused chrome, back to Home); Your requests is a card in the Project tab.

## Wiring already in place (lead, milestone 1)

AdminApp sections `formBuilder` (lazy `src/pages/AdminFormBuilder.jsx`, props `{ formId ('' for new), templateId, lead,
projects, loading, onPatchLead, onBack }`) and `requests` (lazy `src/components/forms/RequestsScreen.jsx`, props `{ lead,
forClient, leads, loading, onPatchLead, onBack }`); the record's `forms` section (`src/components/forms/BuilderSection.jsx`,
default export `FormsSection({ rec })` and `formsSummary(rec)`), in the client mode right after Project; Home's Requests row
(nav id `requests`, icon `ClipboardCheck`); backTree parents for every path above; the client app's `/forms/:id`
(`src/clientapp/forms/FormScreen.jsx`, props `{ id }`; focused chrome, title Form), `FormsHomeCard.jsx` mounted under Home's
hello, `YourRequests.jsx` mounted at the top of the Project tab; `/preview/forms/:id` renders `FormScreen` with `{ api:
'/api/admin/forms?a=preview&id=...', readOnly: true }`; `previewPath('forms', formId)` builds its link; icons `ClipboardCheck`
and `MessageQuestionCircle` are in the kit's registry. Audit fixtures: scripts/audit-forms-fixtures.mjs (clients L11 and L12).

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
| `data-forms="home-card"` | the client's Home card |
| `data-forms="form"` | the client's form screen; `data-group={index}` on each repeat group |
| `data-forms="your-requests"` | Your requests in the Project tab; `data-request={requestId}` on each |

Button and heading words the test may read: Send to {first name}; Add a question; Copy as prompt; Ask {first name}; Rob needs a
few things; Fill it in; Finish the form; Save and finish later; Send {n} changes to Rob (sendLabel); Add another change; Add
another answer; Remove; Your requests; Rob asked:.
