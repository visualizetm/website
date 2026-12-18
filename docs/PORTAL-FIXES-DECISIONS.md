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

## M4: screens and the app layout

32. **The share page says "they", not "she":** "Sharon shared this with you. Enter the PIN they sent you." A team member may
    have the link from anyone on her team, and the standing rule is they/them where pronouns are not stated.
33. **Sharon's Text it to my team is a plain sms: link** (smsHref), not the admin's LinkSend: she is not Rob, nothing is stamped
    on her side, and the link only opens Messages on her tap. Copy link and PIN is the second way.
34. **Her card reads the PIN once when it mounts** (share_view_pin) and only while the link is on and a PIN is required; the
    digits stay behind Show. With Rob's PIN required off, the card has no PIN row, no New PIN and copies the link alone.
35. **The columns on a computer follow the block type, never a hand placement** (`blockColumn` in src/lib/portalApp.js): left
    is headings, text, tasks, projects, invoices, Collected, Needs you and Businesses; right is the next call, payment due,
    steps, buttons and files. No layout field was added, so no schema change and nothing for Rob to keep in order.
36. **A portal on the default four tabs stays one column on a computer** (the cards were designed as one read); only a built
    layout with blocks on both sides splits 8/4.
37. **You moves into the sidebar on a computer** with Settings and Sign out, so the head does not carry the name twice.
38. **A business portal's sidebar lists the account from the Main read** (the account endpoint with no biz), fetched only on a
    computer with two or more businesses; a phone never makes the extra read.
39. **The primary is the brand only when white text on it reaches 4.5:1** (`brandPrimary`, the WCAG luminance formula on the
    normalised hex); anything paler, junk or a colour name falls back to Red Deep (--v-red-hover). Message Rob is always red.
40. **The tab icon size is set through the token** (`--v-icon-md: 20px` under the portal's tab icon), since the kit's Icon puts
    its size inline and a width rule cannot win; the admin's tab bar keeps 18.
41. **The builder splits into three panes at 1100, not 1024:** 300 + 440 + a preview of 280 or more needs 1100 with the
    sidebar; between 1024 and 1099 it stays one column with Preview in the top bar (the spec's phone shape), which fits.
42. **The preview is a real iframe scaled to its pane** (390 x 844 for Phone, 1280 x 800 for Computer), so what Rob sees is the
    client's own app at that width, not a narrow copy.
43. **Rob's share email carries the link and never the PIN** ("I will text you the PIN to pass on."); only Text it carries
    both, and only on his tap.
44. **Copy as prompt holds consented answers only**, and a link answer names its sender as "from a shared link".
45. **The share page's draft is in localStorage per token** (`vz_share_<token>`), cleared on a send; nothing about a
    responder is kept on the server until the send.
46. **The Steps block's bar rules are scoped to `.pa-steps-bar`.** M2 had written them on `.pa-step` alone, which turned
    Project's Where we are rows into 8px bars and failed contrast there (the a11y audit caught it at M4).
47. **portal-builder-ui-test now expects the block editor inline on a computer** (three panes at 1280) and a sheet on a phone;
    it asserts the inline editor and that no sheet opened, so the check got stricter, not looser.
48. **The share page's closed and failed states carry a visually hidden h1** with the same words as their title, so the page
    has its one heading without a second visible title.

## M5: proof and docs

49. **The share page names the business by the short name Rob set** (`lookOf`, the badge's own name, "Thomas Trucking"), not
    the record's business field ("Sharon's trucking business"): the walk on Sharon's shape showed the long internal name on a
    page her team reads. form-share-test asserts the short name.
50. **The Sharon walk runs the real handlers in a browser** (scripts/sharon-walk.mjs over a copy of api/ and the fake
    database), in New York time, since the app shows a call in the viewer's own zone: her Dec 23 19:30 call reads "Wed, Dec 23
    at 7:30 PM" there and would read 12:30 AM in a UTC browser, which is right for a UTC viewer.
51. **The share page's card has no edge** (`.sh-root .sh-card`, border 0 and no shadow), the spec's "no borders on cards":
    the kit card's own edge won on specificity before. Only the share page's selector changed; the kit card is untouched.
52. **A builder row wraps on a phone** (`.ptb-row` flex-wrap, the title's basis 96px): the full layout audit found a business's
    rows 348 wide at 320 once M2's Fix button sat beside the moves. The row now wraps its buttons under the title, as the
    computer's middle pane already did; nothing moves at 390 and up.
53. **The New dot is `role="img"` with its label** (AdminFormBuilder.jsx): the full a11y audit flagged an aria-label on a bare
    span (aria-prohibited-attr) on Rob's answers at 1280; the dot keeps its title and its data-forms hook.
54. **Regression 26d finds Message Rob by width** (`.pa-fab` on a phone, `.pa-side-msg` on a computer): the computer has no Fab
    by the spec, so the check now asks for exactly one visible Message Rob of either kind and that it opens its sheet. It is
    as strict as before at every width; it failed only because it still looked for the phone's control at 1280.
55. **Preship did not finish inside the status check's 900 second limit** (Dec 18, 14:01): it was not hung, its layout audit was
    still moving at 398 of 739 views, none failing, and its scene audit had passed ("Every profile is clean."). Last lines:
    "running layout-audit and scene-audit at 390,1280 ... layout-audit still running". A full preship needs about 44 minutes;
    it passed whole on this job's code at 06:13 ("PRE-SHIP PASSED", 739 views clean), before M5's three small fixes, which
    were each rechecked on their own screens. Not rerun a second time, since the limit cannot hold it.
