# Custom forms: decisions

Every call the lead made that the prompt did not settle, and why. Newest last.

## Milestone 1

1. **Star rating is a Multiple choice** (5 stars to 1 star). The ten types are fixed; a star rating is not one of them, and a
   choice reads the same in the answers and in Copy as prompt. Plainer option.
2. **The consent is a required Checkboxes question with one box.** sanitizeAnswers treats a required single option checkbox as a
   consent that must be ticked, so the Testimonials rule is the schema's, not a screen's.
3. **Pages**: the web project's deliverable labels; else, with a site link on the record, Home page and Whole site; else free
   text. The record has no list of site pages to read, and inventing one would be typed data.
4. **Collect mode's task goes on the Portal list**, the list the door's other client asks already use; change mode's go on
   Requests, as the prompt says.
5. **An extra round does not raise revisions.used.** It writes the log line with `extra: true`; `revisionsUsed` already counts
   only non-extra lines, so the portal's Round n of m stays honest and the extra is flagged for Rob.
6. **Done in the CRM goes through taskWrite** (`completePatch` on the lead patch helper), so the next action is recomputed on
   the same write; the lead PATCH then marks the request done. The route's `done` also finishes the task server side for a
   screen with no record loaded. Two doors to one fact, but the task stays the source of truth and both end in the same state.
7. **The door's body cap rises from 4 KB to 64 KB.** A form of twenty changes does not fit in 4 KB; each answer is still held to
   its own cap by sanitizeAnswers.
8. **form_get is a POST action**, beside the door's other actions, so the door's GET keeps answering exactly the cards.
9. **The due reminder's key is the form's own `dueRemindedAt`**, claimed by a write that only lands when it is not set, so two
   cron runs cannot both push. It runs inside the existing reminders cron.
10. **The portal's Ask for a change** keeps its task (`sc...`) and adds a one change `form_responses` row pointing at it, so
    the sync treats `sc` tasks like `fr` tasks.
11. **forms and form_responses ride in the backup**: they are client data, with no secret in them.
12. **src/lib/formsApi.js is the lead's**, written in milestone 1, so the builder and the requests screens call one module.
13. **The lead PATCH's sync reads the lead's responses and filters in code** rather than querying `requests.taskId` with `$in`:
    the same result, and the test fake answers it the way Mongo does.
14. **The lead wired every shared file before the fan out** (AdminApp, backTree, nav, the record registry, PortalApp, Home,
    Project, Preview, adminPaths, icons) with stub components the subagents replace, and wrote the audit fixtures
    (scripts/audit-forms-fixtures.mjs). The subagents then own disjoint files and the merge has nothing to resolve.
15. **No separate /clients/:id/forms page.** The forms list is the record's Forms section (a tab on a computer, a row on a
    phone), so the builder backs straight to the record. One fewer screen.
16. **Test hooks are part of the contract** (data-forms and friends), so the browser test (D) and the screens (A, B, C) meet
    without seeing each other's code.

## Milestone 2 and 3

17. **A: the form email is a custom draft.** LinkSend's own Draft an email opens a fixed template with no place for the form
    link, so the builder drafts through `email/send` with the custom template (the quote editor's path) into the send sheet;
    nothing leaves without Send now. A form sent by email is stamped `sentVia: 'email'` only when that email's status turns
    sent. LinkSend's Text it reports `text`, mapped to the contract's `sms`. Plainer than a new template.
18. **A: Answers only** is the pill for an answered collect form; an answered change form reads Answered, a sent one Waiting,
    a draft Not sent, a closed one Closed. The builder also has Close, Open again and Delete, and a read only Answers card,
    since nothing else shows Rob a collect form's answers.
19. **The lead's wiring missed ClientApp's route for /forms/:id** (C found it); added beside the portal's tab routes.
20. **client-app-ui-test's sign in walk allows one more post**, exactly `/api/portal {"action":"form_get"}`: the Home card's
    read is a POST by the contract (decision 8). The check still fails on any other post; nothing it guarded is loosened.
21. **C: prefill fills the first group only when no draft is saved**; the send counts groups with an answer and drops wholly
    empty extra groups; Rob's portal preview shows no forms card (the preview has no POST), while /preview/forms/:id does.
    Without a Cloudinary cloud name the upload button gives a line asking for a text instead.
22. **D: the route reads `via: 'text'` as `sms`** (LinkSend's Text it reports `text`); A maps it too. Fixture names aligned with
    the record fixtures (Lead Business 11 and 12, Damian).
23. **D: the consent guard is two holds** (answerOf drops an unticked box, and `unanswered` requires the one option): the cut
    removes both, and forms-test gained the unticked consent checks (pure and at the door). forms-test 96, guard proof 19 cuts.
24. **forms-ui-test followed the screens, never loosened**: the template pick is read inside the open sheet (the record's own
    Website change request row behind it has the same words), and on a phone the questions are opened through the builder's
    Questions step and the Send card reached by Back (the mobile guide's overview of rows). Every check still asserts the same.
25. **B: the Requests screens** take one title, Requests, on both doors (a business name wrapped on a phone); the client's
    page names the business in its meta line. Copy as prompt is a visible button beside the meta line, one per screen; on
    /requests it copies one block per client. Done goes through completePatch when the loaded lead holds the task, otherwise
    the route's Done finishes both on the server. The Open requests card renders nothing until a client has sent a request.
26. **B's empty copy moved into src/shared/copy.js** (`requests.client`, `requests.all`) with one action each, Send a form
    (back to the record's Forms section) and Open Clients, and both doors joined scripts/empty-audit.mjs's SCREENS.
27. **M4, the independent review: 10 misses, each fixed.** (1) The request sheet lost focus after a write (the status buttons
    disable, Ask closes its box), so Escape stopped closing it and forms-ui-test's Copy as prompt checks failed: focus returns to
    the pressed status. (2) An answered form that takes more showed Fill it in and a Due pill on Home: it is Send more, no due,
    after what is waiting, and the heading is Send Rob more when nothing waits. (3) /clients/:id/forms fell to the Clients grid:
    `formsRedirect` (backTree.js) sends it to the record. (4) back-test gained the portal's /forms/:id and that redirect. (5) The
    builder's due line was the browser's zone labelled New York: formatted in New York now. (6) Reopening a done request unticked
    its task with a raw write: it goes through completePatch and the lead patch helper first. (7) A send deleted the draft row:
    the draft becomes the sent row by $set. (8) No template prefilled hours: Brand intake asks for the opening hours. (9) The
    site link's pages are the two every site has plus the pages this client already named (the door fetches nothing outside,
    and the record keeps no crawl): logged as the plainer option. (10) The due reminder read 200 unsorted forms: only forms due
    in the next two days, soonest first. forms-test gained a check for 2, 7, 8, 9 and 10 (102 checks).

## Forms link fix

28. **Reproduced with fixtures only.** Lead Business 12 (code set) is client A signed in; Lead Business 11 is client B with
    its forms; the live Legacy Therapy Testimonials form and every live client are untouched and unread. The test is
    scripts/forms-link-test.mjs beside forms-ui-test, so neither existing test's steps change.
29. **The path survives sign in through an allowlist of paths, never a URL** (src/clientapp/nextPath.js): `/forms/:id` with
    PortalApp's own id pattern and the five tab paths, matched whole, so a full URL, a //host path, a path with .., a query, a
    hash and anything else in the app are dropped. It is kept in sessionStorage (try/catch), read once and checked again on
    the way out. A signed out tab or form route keeps it (`ToSignIn`), so does a 401 (`signInAgain`) and Sign out from a
    form; Sign out from Settings clears it. Both sign in doors (Sign in on /, and a setup link's Sign in or Set your code)
    open it, else Home. scripts/forms-link-lib-test.mjs holds the allowlist (42 checks).
30. **The door tells the client's own closed form apart, and only that.** `formOf` answers 'closed' for a form of this client's with
    status closed: form_get, form_save and form_submit are 409 `closed`, with nothing of the form. Another client's form, a
    draft, a deleted form and an id that does not exist stay the one 404, so nothing about another client leaks, and
    forms-test's "a draft form is not readable" stays as written (forms-test gained three checks: 105).
31. **The 404 card is honest without guessing.** It cannot tell a wrong account from a draft link (the door keeps them the
    same), so it says: "This form is not on this account. It may be for someone else. If it is yours, sign in with your own
    phone or email, or message me and I will send it again." Back to Home and Not you? Sign out (the app's own signOut then
    onSignedOut, keeping the form for the right client). Copy in COPY.clientApp.form; Rob's preview keeps the closed card.
32. **Found on the way: the closed card's Back to Home was an empty button.** EmptyState takes `{ label, onClick }` and the
    card passed a Button element, so it drew a red button with no label. Both cards now use the kit's shape. The two states
    joined audit-screens.mjs (`mkt-app-forms-elsewhere`, `mkt-app-forms-closed`, marketing and app).
33. **Item 3: option 1, the setup link carries the form.** `formSendLink` (src/lib/formLink.js) gives a client with a code
    the plain form link and a client with no code their setup link plus `?next=/forms/:id` (the same setup link the CRM already
    sends, through portalUrl). TokenDoor reads `next` through the same allowlist (decision 29) and opens it after Set your
    code, after Sign in with the code, and straight away when the device is already that client. The sheet says "{First
    name} has not set a code yet, so this link sets it first, then opens the form." (the brief's "She" is not assumed: the
    line shows for every client, so it names them, and says They with no name). With no setup link at all the sheet keeps
    the plain link and says to tap Generate link on the record's Portal card. The form email's button uses the same link.
    No code, cookie or token is added to any response: the token was already on the CRM's record, and once a code is set no
    form link carries one (the rule clientAppLink already keeps for emails). Option 2 was not needed.
34. **Item 4, Text it on an iPhone: it stamps on the tap, and the tap is all it gets.** Text it is an sms: link whose click
    posts `?a=sent` (via sms) before the browser follows the link; nothing knows whether Messages then sends. Two weak spots
    were in the way of that post on an iPhone, where Messages takes the screen straight after the tap and iOS puts the page
    away: the stamp waited behind a save when the builder had unsaved changes (so it left only after the save came back,
    by then often with the app suspended), and the request had no keepalive. Now the Send sheet saves when it opens, the
    stamp goes inside the tap (forms-link-test measures it leaving before the tap's task ends) and it carries keepalive.
    Share stamps when the share sheet resolves, as before. Copy never stamps, by the links rule (a link counts as sent only
    when Messages opens or the share sheet resolves): a form whose link was only copied stays a draft, which the client
    sees as not on this account. When a form can be closed is unchanged. Not run on a real iPhone: there is none here.
35. **Item 5, Back on a deep linked form** already went to the signed in client's Home (PortalApp's parent of /forms/:id);
    forms-link-test now asserts it at 390 and 1280.
36. **Guard cuts.** forms-guard-proof gained the door's two (the client's closed form as 404, a closed answer for any client's form),
    four on the pure half (any slash path kept, storage trusted on the way out, the plain link to a client with no code, the
    setup link to a client with a code) and four built ones run against forms-link-test (a 404 reading closed, the path
    dropped at sign in, the setup link's next ignored, the stamp without keepalive).
