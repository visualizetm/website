# Inline forms, tips and Portal tasks: decisions

The job: a form placed on her portal is open to her, the form is drawn and answered on the page, short tips in Rob's voice, and
a Portal tasks page in the CRM. One line per decision, numbered, with the reason.

## Decisions

### Placed forms (agent A, tests by agent D)

1. `formOpenToClient` lives in api/_lib/forms.js with `placedFormIds`, `openFormsOf` and `asClientForm`; every client read and
   form_* action goes through it and nothing mirrors it. Reason: one rule, one place.
2. A button whose action is Open a form places its form, the same as a form block, because the button opens /forms/:id.
3. Placed means the form's lead is a shown business of the account (accountLead) and its id is named in a shown business's
   layout, or in the Main layout only with two or more shown businesses. Another client's layout never opens it: the one 404,
   compared body for body with a missing id in forms-test.
4. The stored status stays `draft`; `asClientForm` makes what she reads say sent. Reason: no client screen needs a new status,
   and placing stamps nothing (no sentAt, no push, no email).
5. form_reply still goes by her own response's leadId, so a closed form never stops her answering Need more info.
6. Let them know is `PATCH forms?a=notify { id }`: one push per tap ("Rob added a form to your app"), no form text, stamps
   nothing, 409 "Put this form on their portal first." when the form is not placed and open.
7. Rob's `placed` flag is computed on read (GET ?leadId= and ?id=), never stored; the CRM Forms section reads In their app.
8. The builder no longer marks a draft form block hidden; portal-blocks-test's old "hidden until it goes out" check now
   asserts the new rule, and portal-builder-guard-proof's pb-needs-own cut moved to where the guard now lives (openFormsOf).
9. Guard cuts: placed-no-layout, placed-any-draft, placed-no-account, placing-pushes, notify-text, each failing its own check.

### Inline form (agent B)

10. One form core, `useFormState` in formCore.jsx; FormScreen and InlineForm only draw. `Question` takes the block id as a
    scope so two forms on a page never share an input id.
11. Sections only over six questions with at least two non-empty sections; questions before the first heading are "To start".
    The open section is chosen once per load (first with something unanswered) and never moves while she types.
12. The Collected layout (Add yours, Collected, team card) is for a collect form she manages by link, with team answers, or a
    repeat form already answered; Business questions is the plain inline form.
13. After a send on the page the form reads again where she is (her answers, or a fresh group); a one-send change form that
    is answered draws one line instead of fields.
14. The form read is cached 30 seconds and cleared on every save or send (form_get is 120 an hour; tab changes remount Home),
    never in Rob's preview. A 404 or 409 draws nothing; a failed read draws ErrorState with Retry.
15. Main's Needs you form rows carry `blockId` and `tabId`; a tap opens /b/:biz/t/:tabId and the block scrolls into view and
    focuses its title. The save chip renders (idle) in Rob's preview too, for pixel parity.
16. blockColumn is unchanged (a form block is already main column); the 640px limit is on the questions and the foot.

### Tips (agent C)

17. `tip` is optional on the one block shape (140 characters, one line), kept only when Rob wrote one; `tipsOn` is stored only
    as false (on the look, or on portal.main), so on is the default with no migration and every old shape check holds.
18. The stock line comes from `tipKeyOf` in portalBlocks.js; the words are COPY.clientApp.tips, word for word from the spec.
    The team card and an ask draw their own tips because neither is a block.
19. The welcome tip stays until she taps X on that device (one key for the app), so her app and Rob's preview match; Rob's
    preview hides under its own prefix and never hides hers. Nothing reaches the server.
20. A tip whose block draws nothing is hidden with :has() rules; a live card with no data gets no tip.
21. Builder: Show tips and Reset tips (acts at once, Undo toast) in Business details and in the Main portal's Header text; a
    Tip field on every block but a divider, the stock text as its placeholder; all through the existing autosave.

### Portal tasks (agent F, tests by D and D3)

22. The page always opens on On their portal so its first time state can show; Show a task when a task waits under Not shown.
23. The CRM names the client as they: "Sharon sees n: a theirs, b yours"; her pill carries her first name, Rob's reads Mine.
24. A task she added is only under From them; Rob ticks only his own there.
25. The composer writes to the checklist with id `portal`, else the one named Portal the door already made (forms.js,
    portal-public.js), so there is never a second Portal list (agent E's fix, with a tasks-test check); it refuses with a
    message at ten lists or fifty tasks.
26. The mini preview on a computer is the client app's real TasksBlock with a read only context, inert.
27. A ticked or moved row stays in its view until reload; new portal tasks lead On their portal newest first.
28. Pick tasks passes the builder's business as ?biz= only when the account has more than one shown business (agent E).
29. portal-tasks-ui-test serves Rob's records and her app from the real handlers over fake-mongo, so what he turns on is what
    she reads; its guard cut is WHO_FLAGS.mine writing client true.

### Review and the lead

30. Agent E's fixes before the drop: the Portal list rule (25), the account form fixture FM41 in audit-forms-fixtures for
    portal-desk-test (the mock door lacked a form the fixture listed), an ask's kind on block data so its tip reads right,
    Pick tasks' ?biz=, and form-share-ui-test's two steps moved to the new spec: Collected has no Add one yourself button now
    (Add yours replaced it), and form_get is a read, not one of her writes.
31. Commits are split by file: a file shared by two milestones lands in the earliest. Milestone 1 therefore carries the block
    schema's tip field and the builder file; the inline form and the tips share blocks.jsx, so milestones 2 and 3 are one
    commit. Each snapshot was checked to lint, build and pass forms-test, portal-blocks-test, portal-test and tasks-test
    before the push.
32. Left as they are, for Rob to look at: the inline count says 1 of 12 before she types (the business name prefill counts)
    while Needs you says 0 of 12 (saved answers only); a Needs you tap lands on /t/home rather than /; on a computer the Portal
    tasks top bar shows the page's + beside the shell's own +.
