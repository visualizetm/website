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
