# Portal fixes: decisions

One line of reasoning per call, in the order they were made. The brief is "Portal fixes from Sharon's setup + forms you can
share by link"; the decision rules are less code that is easier to verify, the stricter privacy option when unsure, the spec
for new UI and existing patterns for shared parts, and no heal on a record that is not a linked business.

## M1: meetings

1. **One rule, `nextMeetingOf(db, lead)` in api/_lib/meetings.js.** It reads the record's own `meeting` and `email` with a
   projection of its own, so neither field joins any read's projection or leaves the server raw. The CRM meeting is read
   through `zoneMeetingMs` (New York wall clock); Calendly is asked only when the record has an email, as before (the trucking
   record has none, so it never is). When both exist the sooner wins.
2. **The card shows once the meeting is booked, invited or not.** The invite is Google's mail to the lead; the call is real the
   moment it is on the record, and hiding it until an invite would leave her with nothing for a call she was told about.
3. **The join link is the Meet link, then a location that is an https link** (both through safeUrl). A call with neither and
   type `call` is a phone call: the card says "Phone call. I will call you." with no Join. Another type with no link shows no
   Join and no phone line.
4. **The flag is `phoneCall`, not `phone`.** `phone` is one of the portal's forbidden keys (a phone number); a boolean named
   the same would have had to loosen that check. The card's exact key list gained `phoneCall` instead.
5. **A meeting hides one hour after it starts**, the card's existing rule, now also applied to a cached Calendly answer and
   to the CRM meeting in the rule itself (`MEETING_SHOW_AFTER_MS`), so all three readers agree. A meeting marked no show is none.
6. **The Main portal shows the soonest call across every shown business**, tagged with that business's badge, initials and
   short name (`soonestMeeting`); a business whose meetings card is Off is not asked. `meetings` is always among the Main
   portal's cards now, like contact, book and pay.
7. **Needs you carries a call that starts within a day** (`NEEDS_CALL_MS`), from the same rule: "Join" when it has a link,
   else "See the call", which opens that business. A call further out is only on the card, so Needs you stays a short list
   of what waits on her now.
8. **Add to calendar is the existing builder** (src/lib/portalIcs.js `buildIcs`), handed to the device as a file from her tap
   (a Blob URL), no new endpoint.
9. **"No PII in the ring" leaves the stamps out of its search.** It looked for "555" in the activity JSON, and a time that
   ends in .555Z failed it about one run in a thousand; the check still searches every other field.

## M2: linked businesses and the builder fixes

10. **A settled record keeps its stage on any booking.** "Settled" is stage client or won, or a record with `portal.homeId`.
    `keepStage` in api/_lib/meetings.js drops `stage` and `callStatus` from the write bookMeeting makes, and the lead PATCH drops
    them from a write that carries `meeting` before the pipeline guard, so booking a client is a 200 that writes the meeting
    rather than a 409. The screens agree (`bookingKeepsStage` in src/lib/callOutcome.js, MeetingGcal). Less code than a second
    guard, and one rule to test.
11. **A linked business under a lead home is never moved by a booking either.** The brief names clients; the stricter reading
    (any linked record) is the privacy-safe one and costs nothing.
12. **Add a business takes the home's stage.** Under a client or won home it is `client`, `clientSince` stamped and
    `clientStatus: 'active'`; under a lead home it is that stage, never a client.
13. **The cron heal needs all three:** `portal.homeId` set, the home a client or won, and the home listing it in
    `portal.businesses`. A record that only claims a home is left alone (decision rule: never touch a record that is not a
    linked business). Each heal is named in the drawer as "X is now a client", not as a wiped stage.
14. **Analytics leave a linked business out of the funnel, leads added and clients gained, and count its money, tasks and
    meetings.** The booking stays in the call log; nothing is deleted.
15. **Dial lists, Callbacks due and the score skip a linked record.** `putOnList` drops it before it lands; the cron does not
    score it. Triage and the Q4 list read stage, and a linked business under a client is never at a lead stage.
16. **Forms on every record:** `sectionsFor(mode, lead)` adds Forms second for a linked record of any stage; a client already
    has it.
17. **Move is a new `PATCH ?a=move` on the forms route**, admin only. Only a draft never sent with no response at all (a saved
    draft counts), only between the home and a business it lists, and it writes `leadId` and clears `projectId` (a project
    belongs to the old record). The menu shows it only when it can work (`canMoveForm`, `moveTargets`).
18. **Short name:** the existing `look.short` field, labelled Short name; with none, `shortNameOf` strips ", Inc.", ", LLC" and
    anything after " & ". Every card, tag and Main reads `lookOf`, so one change covers them.
19. **Unready blocks:** `blockHidden` names what a block waits for and the one fix. Fixes: Pick a form opens the block's sheet;
    Make the review link and Add a Drive folder open the record; Book a call opens the Calendar's New meeting. Her side is
    unchanged: a block with nothing behind it draws nothing.
20. **The Steps block is a "your" block** (Rob's words, no live data): 2 to 8 labels of 40 characters and `current`, kept
    inside the list by sanitizeBlock. The bar fills in `--pa-brand` once part C sets it, the status token until then.
21. **Preview fidelity in the kit:** Stagger gained `play` (false renders settled); the portal passes `play={!readOnly}`, so
    Rob's preview is never mid entrance whatever his motion setting, and `.pa-stack > .v-stagger-item:empty` takes the
    wrapper of a block that draws nothing out of the stack, so no empty gap shows.

## M3: share data and door

22. **Only a collect form with a consent question can be shared, never a change request form.** A change form makes tasks and
    uses rounds for a client who is signed in; a stranger with a link must not. The consent question (a required Checkboxes
    with one box) is the stricter privacy choice: words from people outside the account are only kept when they said yes.
23. **"Your name" is the response's `senderName`, asked by the share page, not a question added to the template.** The live
    Testimonials form stays exactly as it is, Sharon's own sends never ask it, and the door requires it (1 to 80 characters,
    tags stripped).
24. **The digits, never the seal:** Rob's admin read (GET ?id and the share op's answer) and Sharon's `share_view_pin` and
    `share_pin_new` carry the four digits; `pinEnc` is in no response at all, and the backup drops it (`SECRET_KEYS`). The
    forms list carries the share without the PIN.
25. **A PIN is minted, never a weak one; Rob may type one, refused when weak.** Sharon only asks for a new one.
26. **The lock is five wrong in fifteen minutes per link per address** (a rate document keyed on both, hashed), told as 423
    with the minutes; the address limiter is twenty share_pin an hour (rate:appfpin), 120 share_open an hour, 60 sends an hour.
    A right PIN clears that address's count.
27. **vz_form is Path=/api/app**, so the browser sends it to the app door only; its hmac payload starts `form:`, so it can never
    verify as vz_client, the admin's or the caller's. Off, a new link and a new PIN all shut every open cookie (off by the
    on check at every send, the other two by the version).
28. **A link response marks nothing on the form but `lastLinkAt`:** it does not send or answer the form, makes no Read task
    (the New dot and Mark all seen are how Rob sees them), and only link responses carry `seenAt` and the New dot.
29. **Sharon's push follows the planner's client rule:** her devices are the account's (the home lead's) and the client quiet
    hours (9 PM to 8 AM New York) hold; one tag per form so a run of answers replaces one notice. No name and no answer text in
    either push.
30. **Sharon's three actions need Rob's Let them manage it** and her own collect form on that business; anything else is the
    one 404. Her Collected and the share (link, no PIN) ride on the form block's read (`blockData`), the only place she sees
    the form in the builder's portal.
31. **The app door's body cap went from 2 KB to 24 KB** for a shared form's answers; each answer keeps its own cap in
    formFields.js.
