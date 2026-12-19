# Portal Asks: contracts and decisions

The job: Asks, autosaving forms, client tasks, the review ask, live progress, the side menu, and the Responses page
(prompt of Dec 19, 2026). This file is written first, before any agent starts, and every agent builds against the
contracts below. Every decision made during the run is logged under "Decisions", numbered, with the rule it followed.

## Contracts (the shapes every part builds against)

### C1. Forms: new optional fields (src/shared/formFields.js, mirrored byte for byte in api/_lib/formFields.js)

- `form.kind`: `'ask'` or absent. Only `'ask'` is kept by `sanitizeForm` (anything else drops to no key). An ask is
  `mode: 'collect'`, `usesRound: false`, `allowRepeat: false`, one `long` question (`fields[0]`, id `a1`, label the
  whole question cut to `FORM_CAPS.label` 200, required false), title the question cut to 80.
- A new field type `heading` ("Section heading", icon `Heading01`): it holds no answer (`answerOf` gives undefined),
  is never required, and screens draw it as a section title above the questions after it. `FIELD_TYPES` becomes
  eleven; `QUESTION_TYPE_IDS` (the ten that take an answer) is exported for counting.
- `answeredCount(form, groups)`: `{ answered, total }` where total is the questions that take an answer (no heading)
  and answered is those with a non-empty answer in any group. The Home card and the Responses page both read it.
- Template `business-questions-trucking` (the twelve questions in four sections, each section a heading field).
- `form_responses.editedAt` (optional ISO): stamped when a collect form she already sent is sent again with changes.

### C2. The client door (api/_routes/portal-public.js, /api/portal), session lead through accountLead only

`form_get` with no id (the Home list) answers `{ forms, requests }` as today; each `forms[]` row now also carries:

```
{ id, title, intro, mode, dueAt, status, hasDraft,
  kind: 'ask' | '',            // an ask draws the inline card
  question: string,            // an ask's whole question ('' for a form)
  fieldId: string,             // an ask's one field id ('' for a form)
  answer: string,              // an ask's saved draft answer ('' when none)
  answered: number, total: number,   // answeredCount over the draft (or the sent answers when state is 'sent')
  state: 'new' | 'progress' | 'sent' }  // sent: a collect form she sent in the last 14 days, not an ask, not repeatable
```

Asks come first in the list (newest first), then the forms as today. An answered ask is not in the list.

`form_get { id }` also answers `sent: { groups, submittedAt, responseId } | null`: her newest sent answers on a collect
form (null otherwise). The screen opens on `draft` when there is one, else on `sent`.

`form_save { id, groups }`: limiter `pfsave` is 240 an hour (was 60). Unchanged otherwise.

`form_submit { id, groups, resend?: true }`: a plain submit on an answered form that is not repeatable is still 409
(FORMS-CONTRACT). `resend: true` on an answered collect form (not repeatable) updates her newest sent response in
place (`$set answers, editedAt, updatedAt`), writes no second Read answers task, and pushes Rob once with no text
("<business> changed their answers"). Answers `{ ok, responseId, requests: [], extraRound: false, line: 'Thanks. I have
your changes.' }`.

`task_add { action: 'task_add', biz, title, who }`:
- title: plain text (tags stripped, whitespace folded), trimmed, 1 to 120 characters, else 400 `{ error }`.
- who: `'me'` or `'rob'`, else 400.
- limiter `ptaskadd`: 30 a day per client (keyed by the account's token), 429 with Retry-After past that.
- lands on the business's own lead (accountLead), in the checklist with id `fromclient` named `From <first name>`
  (`From them` when no first name), made once; 50 items a list, past that 409 `{ error: 'That list is full.' }`.
- who me: `{ text, client: true, share: false, addedBy: 'client', due: '' }`.
- who rob: `{ text, client: false, share: true, addedBy: 'client', due: today 5 PM New York }` and one push to Rob,
  category `client`, title `<First name> added a task for you`, body `Open their tasks to see it.`, no task text.
- answers `{ ok: true, task: { listId: 'fromclient', itemId, text, who, done: false }, line }` where line is
  `Added. It is on your list.` (me) or `Added. I will see it on my list.` (rob).
- Rob's preview draws no control and the door is never reached from it.

`task_done` is unchanged: only `client: true` items, so she ticks the ones she made for herself and never Rob's.

### C3. Her tasks read: GET /api/portal?view=tasks (biz carried as every read), and Rob's preview
`GET /api/admin/client-app?view=tasks&id=<id>[&biz=]` (changed during the run, decision 11: the GET answer keeps its
exact keys)

```
tasks: { mine: [{ listId, itemId, project, text, done, due, owner, addedBy }],
         rob:  [{ id, text, state: 'next' | 'progress' | 'done', addedBy }],
         showRob: boolean }
```

`rob` is the items Rob shared (`share: true`) and that she added for him; empty when the layout's tasks block has
`hideRob: true` ("Show my tasks to them" off). A task Rob keeps private (`share` false) never shows. The Main
portal's read (two or more businesses) carries no `tasks`.

The `progress` card's `stages[]` gain `line` (Rob's line for that stage, else a plain default; renamed from `note`
during the run, decision 12) and `at` (an ISO date
from a stamp already on the project: `createdAt` for the first stage, `deliveredAt` for delivered, else `''`). Never an
invented date.

The `review` card gains `google` (the studio's Google review link from settings.profile.googleReviewUrl, https only,
else '') and `delivered: true` when the newest project's stage is delivered or it has deliveredAt.

### C4. Portal blocks (src/shared/portalBlocks.js, mirrored): the tasks block keeps `hideRob` (boolean, only written
when true). Off by default, so "Show my tasks to them" is on for every portal.

### C5. Projects (api/_routes/projects.js PATCH): `stageNotes: { [stageId]: string }`, only the project stage ids,
each plain text cut to 160; an empty string drops that stage's line. The project PATCH already owns the stages.

### C6. Tasks (src/shared/taskRules.js, mirrored): `addedBy` on an item is kept when it is `'client'`, never written
otherwise (older items stay as they are).

### C7. Rob's side (api/_routes/forms.js, admin only, route())

`POST ?a=ask { leadId, question }` makes an ask: question plain text 1 to 600 characters (400 otherwise), the lead
cast through idOf (400 for anything else, 404 when it is not there). The form is stored with `status: 'sent'`,
`sentAt` now, `sentVia: 'app'` (marked sent right away: it shows inside her own app, no link goes anywhere), then one
push to the client through formSenders.client: title `Rob asked you something`, body `Open the app to answer it.`, url
the app's form path. No text of the question in the push. Answers `{ form }`.

`GET ?a=responses&lead=<id>`: the lead id cast through idOf (an operator or anything else is 400). Reads every form
of the account (the home lead, and every lead whose `portal.homeId` is the home and that the home lists), its
responses (drafts included, team responses included) and every ask with no answer yet. Answers
`{ rows, forms, businesses }`, rows newest first:

```
{ id,                 // the response id, or 'ask-<formId>' for an ask waiting on them
  responseId, formId, title, kind: 'form' | 'ask', mode,
  bizId, business,
  who: 'client' | 'team', whoName,          // whoName: the team member's name on a link response, else the client's first name
  status: 'sent' | 'progress' | 'waiting',  // Sent, In progress (a draft), Waiting on them (an ask with no answer)
  answered, total,
  at,                 // submittedAt for sent, updatedAt for a draft, sentAt for a waiting ask (ISO)
  seenAt,             // '' when Rob has not opened it
  answers: [{ fieldId, label, type, group, value }] }  // in field order, headings and empty answers left out
forms: [{ id, title, kind }]        businesses: [{ id, name }]
```

`PATCH ?a=seen { responseId }` marks that one response seen (any via, not a draft); `{ id }` (Mark all seen on one
form) is unchanged.

### C8. Routes and screens

- CRM: `/clients/:id/responses` (section `responses`), parent the record (backTree), from a "Responses n" row on the
  record's Forms section. `src/pages/AdminResponses.jsx` over `src/lib/responses.js`.
- Client app: `/tasks` is a focused portal sub screen of Home (portalParentOf '/'), drawn by
  `src/clientapp/portal/Tasks.jsx`, opened from Home's "Your tasks" row.
- The side menu's collapse choice: `localStorage['vz-portal-side']` = `'rail'` or `'open'`.

### C9. Pure helpers and test hooks (so the tests and the screens agree)

Pure (src/lib/portalApp.js, agent B):
- `projectBar(progress)` keeps its shape; each segment also carries `line` and `at` from the card (`''` when absent).
- `stagePanel(progress, stageId)`: `{ id, label, state, text, at }` or null; text is the stage's note, at is the
  stage's own `at` only (never a date from another stage, never today).
- `SIDE_KEY = 'vz-portal-side'`, `readSide(storage)` answers `'rail'` or `'open'` (default open, any error open),
  `writeSide(storage, v)` never throws.

Pure (src/lib/responses.js, agent C): `responseViews(rows)` (All, New, Not sent yet with counts),
`filterResponses(rows, { view, q, form, biz, who })`, `responsesCsv(rows)`, `statusWord(row)`
(Sent, In progress, Waiting on them), `answerLine(row)` ("5 of 12 answered").

Data hooks (the UI tests read these, nothing else):
- FormScreen: `[data-forms="save-chip"]` (text Saving..., Saved, Not saved, retrying; `aria-live="polite"`), the foot
  buttons "Done for now" and "Send to Rob" ("Send changes" on a sent collect form).
- Home: the ask card `[data-forms="ask"][data-form-id]` with its textarea and "Send to Rob"; the forms card rows
  `[data-forms="home-row"]` with the line "5 of 12 answered"; the review ask `[data-portal="review-ask"]`; the tasks
  row `[data-portal="tasks-row"]`.
- Tasks screen `[data-portal="tasks"]`; her boxes `button[role="checkbox"]`; Rob's list `[data-portal="rob-tasks"]`;
  Add opens `[data-sheet="task-add"]` with a radio group (Me, Rob) and "Add task".
- Progress: stage buttons `[data-stage="<id>"]` with `aria-expanded`; the panel `[data-portal="stage-panel"]`.
- Side: the aside carries `data-side-state="open" | "rail"`; the toggle `[data-side="toggle"]` with `aria-expanded`
  and aria-label "Close the menu" / "Open the menu".
- Responses page `[data-responses="page"]`; rows `[data-response-row][data-id]`, unseen rows also `data-unseen="1"`;
  the detail `[data-responses="detail"]`; "Copy as prompt", "Download CSV"; the Ask field `[data-forms="ask-field"]`
  with button "Ask them" (also on the record's Forms section); the record's row `[data-forms="responses-row"]`.

## Decisions

1. (Swarm) The lead owns every server file and the shared schemas; each agent edits only its own files and asks the lead
   for the rest. Agents do not run `npm run build` (one build at a time, by the lead).
2. (Ask marked sent at once) An ask shows inside her own app, so it is stored sent with `sentVia: 'app'`; no LinkSend tap.
   The rule "a form turns sent only from LinkSend's onSent" stays true for every form; an ask is not sent by a link.
3. (Send changes vs FORMS-CONTRACT) The contract answers 409 to a second send of a one time form, and forms-test holds
   it. The plain submit keeps the 409; "Send changes" sends `resend: true`, allowed only on a collect form, and updates
   the same response in place rather than adding a new one. A change form never resends (it makes requests and rounds).
4. (Reopened form saves) A collect form she already sent reopens with her answers and does not autosave: her changes
   go only through Send changes, so Rob's copy never changes under him mid typing.
5. (Headings) The field schema had no heading, so a `heading` field type is added (eleven types); the builder offers
   it as Section heading. The forms-test and forms-ui-test checks that counted ten types now count the ten question
   types (`QUESTION_TYPE_IDS`) plus the heading.
6. (Show my tasks to them) A block setting on the tasks block, stored inverted as `hideRob` so a portal with no
   setting shows Rob's shared tasks (default on). Rob's tasks show only when he shared them (`share: true`); nothing
   private ever shows, because normalizeChecklists cannot tell a private task from an older one.
7. (Paste it on Google) The link is the studio's own Google review link (settings.profile.googleReviewUrl, the one the
   review link page already offers), since her review is of Rob's work; it shows only when set and https.
8. (Stage notes owner) The project PATCH owns the stages, so it owns `stageNotes`.
9. (New on Responses) A row is New until Rob opens it (`seenAt`); older client responses carry no seenAt, so they read
   New once and clear on open.
10. (Existing pushes) The tick push (`task_done`) and Message Rob carry text today; this job leaves them as they are and
    adds no text to any new push.
11. (Tasks read, changed mid run) portal-test holds the GET answer to exactly { client, cards, pinned, unlocked, paid };
    adding `tasks` there would widen a whitelist the test exists to hold. Her tasks are their own read instead,
    `?view=tasks` on the door (accountLead, the same 404) and `view=tasks` on Rob's preview route, read only.
12. (Stage line key, changed mid run) portal-test forbids a `note` key in any card payload (notes are internal), so the
    stage's client line is `line`.
13. (Pre-existing red) security-test fails three Calendly open time checks (event type times, the five minute cache,
    the booked time) on untouched main 942b95d as well; they are clock dependent and outside this job. Left as found.
14. (Side menu freed width) The column had a 1040px cap, so folding the menu only re-centred it. When the rail is on, the
    cap grows by the 192px the rail frees (`.pa-root:has(> .pa-side[data-side-state='rail'])`, 1232px), so the main
    column really takes the width (portal-desk-test: 976 to 1168 at 1440).
15. (Review ask heading) The review card carries `site: true` for a website project (C3), not an address; ReviewAsk reads
    "Your site is live" for that or for a live address, else "Your project is done".
16. (Her tick target) The 44px hit measured 43.99 in the browser; it is now the tap size plus one space step (48px) around
    the 26px box.
17. (Responses entry) The record keeps one way into a section: the Responses row is inside the Forms section (its tab on
    a computer, its row on a phone), not a seventh tab. responses-ui-test opens Forms first (openSection, as
    forms-ui-test does) and reads the kit's ListSearch (inputmode search), the Filter button's name ("Filter, 1 on") and
    the Download CSV button by its leading words; no check was dropped.
18. (Button words) forms-ui-test's Home card check now asks for the spec's Start and Keep going (it asked for Fill it in
    and Finish the form); forms-link-test's 401 mid form step taps Done for now, which replaced Save and finish later.

19. (Bug found by forms-link-test) A 401 on Done for now sent the device to Sign in, then the form's own unmount saved
    again, met a second 401 and remembered Home as the next path, so the code landed on Home. useDraftSave now answers
    'signedout' on a 401, Done for now stops there, and the way out does not save once the session is gone (the text is
    kept on the device). forms-link-test types one answer first, since a form that saves itself only writes on a change.
20. (Reviewer E, settled) Fixed: the kickoff stage line said "We" (now "You and I agree..."; both mirrors); asks and the
    review ask now lead a layout business's first tab too (LayoutAsks; sharon-walk checks it on the trucking business);
    Done for now stops on a refused save, since onRefused already chose the screen; the way out never re-posts a refused
    key; a send holds the autosave and waits for a save in flight, so no draft lands after form_submit (form and ask);
    every save drops Home's cached forms list and the ask box follows a newer stored answer when nothing typed waits;
    the tasks block's and Your tasks' "n left" follow the ticks; the review ask reloads the portal as she leaves after a
    send; the forms list watches the door's own answer, not the view with tasks merged in, so a load reads form_get once.
    Refused by the verifiers: a resend clearing seenAt (decision 9 keeps New as never opened, and the edited row moves to
    the top by editedAt) and the progress bar fill on open (the kit's bar animates a change, and the spec's motion rule
    is kept).
21. (Pre-existing red, same cause as 13) caller-test's three Calendly open time checks (event type times, the five
    minute cache, the time just booked) fail on untouched main 942b95d too; preship counts them. Left as found.
22. (Responses skeleton, found by the feel audit) The skeleton was one column of 96px rows; the page loads flush flat rows
    of 115px and, on a computer, the list beside the detail pane. The skeleton now draws the kit's search width
    (`lsr-skel`), flush 115px rows and, at 1024 and up, the split with a 204px pane, and a row's title is one line with an
    ellipsis (the whole question is in the detail and the row's label), so a long ask no longer makes its row taller
    than the skeleton's. The phone's detail has its own entrance. The list fits at 390 and 1280 in both themes and
    motions. Open: the detail state at 390 reports fit, because the phone detail replaces the list and the audit
    measures the list's skeleton against it; the audit entry was left as it is (no noFit added).
23. (Commits that do not build alone) M3 (5860e9e) and M4 (2da894e) carry src/pages/AdminTasks.jsx, which imports
    src/lib/responses.js from M5, so a checkout of either alone fails `vite build`; lint passes since it does not
    resolve imports. M1, M2, M5 and the tip build. Main receives all the commits in one push, so no pushed main is red;
    the branch was already pushed, so history was not rewritten.
24. (Pre-existing red, regression.mjs) 25a and 25c expect Home and the sidebar without the Requests row that Custom forms
    M1 (0bf2dd2) added; nav.js on main 942b95d has it and the script there expects the same old list. Left as found.
25. (Open, found by the feel audit) back-dashboard at 390 (Home, open the third row's record, Back) measures CLS 0.118 on
    this branch and 0.035 on main 942b95d, every run; main's build with this branch's audit and fixtures gives 0.035, so
    the shift comes from this job's code, most likely the record's Forms section (the Ask field and the Responses row
    whose count arrives after a second read). Repro: `AUDIT_ONLY=back-dashboard AUDIT_WIDTHS=390 node
    scripts/feel-audit.mjs`. Not fixed in this run.

## Follow up (Dec 19, 03:31 UTC)

26. (Decision 25, the cause) The shift was not the record's Forms section: the record opened from Home is lead L1. A
    frame probe (every layout shift's sources and Home sampled each frame) showed Home's Next up drawing Today one row
    short for one frame ("2 of 2", then "3 of 3"): Today reads the projects too, Home's `loading` covered the leads only,
    and the leads answered a frame before the projects. A second path did the same through the skeleton, whose row count
    is the last saved count, saved as soon as the leads landed. Both happen on main 942b95d as well (1 run in 10 there).
    Fix: AdminApp passes `projectsLoading` (it only goes true to false, once) to AdminHome and NextUpHome; Next up keeps
    its skeleton and does not save its counts until the projects have answered. back-dashboard at 390: 0.035 in 30 of
    30 probe runs and in the feel audit (was 0.118 in about 1 run of 8).
27. (Decision 22, the Responses detail at 390) On a phone the detail now sits in the same Card the computer's pane draws,
    so the sub screen opens where the list's first block stood (fit ok, no audit entry changed). Answers wrap
    (`overflow-wrap: anywhere`, `pre-wrap`), Copy as prompt and Download CSV are 44px kit buttons in a wrapping row.
28. (Regression 25a and 25c) Run on a 942b95d worktree build and on main's code: both fail the same two steps with the
    same lists (Home and the sidebar carry the Requests row from Custom forms M1, 0bf2dd2). Not new; the steps are left
    as they are.
