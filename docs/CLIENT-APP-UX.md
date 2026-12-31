# The client app: how every screen behaves

Read this before you change any screen in `src/clientapp/`, `src/components/planner/` or a page Rob builds. It comes from docs/portal-approved/SPEC.md, which wins if the two ever disagree. Where each part lives is docs/PORTAL-NEXT-DECISIONS.md, "The map".

The people who use it run small businesses. They open it on a phone, between jobs, for under a minute.

## From the spec, in full

**1c. One filled button per screen.** Everything else is secondary, a row or a text link.

**1d. Words.** One name per thing: **Needs you** (anything I need from them), **Your tasks** (their own list), **Latest from me** (updates), **From Rob** (a note I sign on one post), **Posts**, **Payments**, **Files**. Never: module, block, asset, pending, submit, simply, oops, please note. Rob writes as "I", never "we" and never "Rob needs". Buttons named Message Rob and Send to Rob keep those names. The reason comes first ("To finish your Services page, I need 5 or 6 photos"). Buttons say the result. Errors say what happened and what to do. No promised reply time.

**1e. Motion.** Opacity and transform, easing out, from the tokens, nothing with Reduce motion. A sheet rises once in 260ms. Things people do often barely move.

## The rules, each with one example

**Every screen says where am I, what can I do, where next.**
The Approve screen: the title says what it is and Back is top left (where), the bar at the bottom says Ask for a change and Approve (what), and the Done screen after it has one filled button to the next thing and Back to Home (where next). A screen that ends with only a tick has failed this rule.

**Home is status and the next thing.**
Home shows one card with one thing to do, up to three small cards with no buttons in them, and the newest update. A form, a review box, a list of quick buttons or a second thing to do never goes on Home. It goes in Needs you. A page Rob built is the one exception: under the next thing, his tasks, steps and forms stay in the order he put them, each form a closed row.

**One list, one order.**
Needs you is the only list of what I need, and the count on Home is its length. Late first, then the soonest due, then posts and approvals, then the rest, the review last. A call is never in it, and neither is a task they gave themselves. "2 things for you" on a business is the length of its list. The number on Posts counts posts only.

**A tap opens it over where they were.**
Tapping "Approve your business card" on All businesses opens that screen right there, and Back returns to All businesses. It never moves them to another business or another page of the menu first.

**Ask twice only when it cannot be taken back.**
Approving a design asks once more, because I go ahead with it. An order for prints asks too. Approving a post does not, and neither does sending a form or a message.

**A yes is a yes to every word.**
A post shows its whole caption under the picture (beside it on a laptop, where the answers would cover it), and over the two buttons of every approval one line says "Check every name, number and spelling before you say yes." Nothing else is added there.

**What nobody can answer any more goes away.**
A post still waiting for a yes more than a week after its day leaves Home, the count, the alerts and Review at the same time, never one of them alone. I still see it on my board.

**Ask for alerts once, at the right moment.**
After the first real approve, payment or send, the Done screen offers alerts. The walkthrough's last screen offers it too. Never when the app opens, and never a second time after that. You, Alerts always has the switch.

**Show a little, open the rest.**
Money shows what is owed, then five past payments and Show all. Files shows three files, then folders that start closed. If a list can grow, show the first few and one row that opens the rest, with the number on it: "4 more things".

**Keep what is known on screen while the rest loads.**
Going back to Posts shows the posts from last time at once and updates them quietly. If the payments do not load, that one card says so with Try again, and the rest of Home stays. Never clear a page to fetch it again, and never say "You're all caught up" before that is known.

**Teach by doing.**
The walkthrough does not describe the task list. It opens it, puts a ring on Add a task, and moves on when they have added one. A tip is one line above the thing it is about, one on a screen and at most one new one a day, and it never shows for something they have already done. Practice uses a sample and never leaves the browser.

## Waiting

| Wait | What they see |
|---|---|
| Under 500ms | Nothing new, the old screen stays |
| 500ms and up | Skeletons in that page's real shape, held 300ms so they never blink |
| 5 seconds | "Still loading. Your connection looks slow." |
| 15 seconds or an error | What didn't load, and Try again |

- One card that fails says so in its own place. The rest of the page stays.
- A working button keeps its width and ignores more taps. Uploads show a real percent.
- A tick shows at once, and undoes itself with a message if it fails.
- Approve, pay and send wait for the real answer before saying it is done.
- A failed send keeps every word they typed. A form says that it saves as they type.
- After they go out to pay, every place that shows that payment says "Already paid? You're done. It says paid here as soon as it lands." and its Pay button is a quiet one.
- Messages sit at the bottom, above the menu or the screen's own bar, never over Back.

## One name for each thing

| Say | It means | Do not say |
|---|---|---|
| Needs you | Anything I need from them: a payment, a form, a question, posts to review, a post to put up today, an approval, a task, the review | To do, Action items, Rob needs, Waiting on you |
| Your tasks | Their own list. Only they tick it | Your list, Checklist, To do |
| What I'm working on | My tasks that I chose to show them | What Rob is on |
| Latest from me | Updates, newest first | From Rob, Activity, Feed, News |
| From Rob | A note I sign on one thing, such as a post, as the approved pictures have it (decision 124) | From me, Rob says |
| Posts | Everything about their social posts | Planner, Content planner, Content |
| Payments | What they paid and what is owed. The page is called Money | Invoices, Billing, Balance |
| Files | Everything I made or hold for them | Assets, Deliverables, Documents as a page |
| Our call | The next call with me | Meeting, Appointment, Booking |
| Alerts | Pings on this phone | Notifications, Push |
| Ask for a change | They want something different | Reject, Request revision, Decline |
| Approve | They say yes and I go ahead | Accept, Confirm, Sign off |
| Message Rob, Send to Rob | These two buttons keep his name | Contact, Submit, Send message |

**Never, in anything a client reads:** module, block, asset, pending, submit, simply, oops, please note, "we", "our team", "Rob needs", a reply time ("same day", "within 24 hours"), and an em dash.

**Say it like this:**
- The reason first: "To finish your Services page, I need 5 or 6 photos." Not "Photos required."
- The result on the button: "Pay $200", "Send 2 changes to Rob". Not "Continue" or "OK".
- What happened, then what to do: "That didn't send. Your words are still here. Try again." Not "Something went wrong."
- A true fact or nothing. If the server does not send it, leave it out. Never guess a date, a count or a next step.

## Sizes and touch

- What they read or tap is 17px, supporting text 15, dates and small labels 13, a page title 30. The app follows the phone's own text size, up to 1.35 times.
- Every target is 44px. Text on its ground is 4.5:1 or better. The page holds at 320 wide with text at 1.35, with nothing cut and nothing scrolling sideways.
- Colors, sizes and times come from the tokens. A client's brand color is used only where white on it can be read (`brandPrimary`).

## Before you call a screen done

1. Cover the page and look for five seconds: can you say where you are, what to do and where it goes next?
2. There is one filled button, and its words say what will happen.
3. Every name on it is in the table above, and none of the never words are.
4. Back goes to where they came from. A tap never drops them on another page of the menu.
5. You looked at it loading (300ms, 900ms, 5 seconds), empty, with one card failed, and with everything failed.
6. You turned the network off in the middle of a send. The words they typed were still there.
7. It holds at 320, 390, 768 and 1280 wide, and at 320 with text at 1.35.
8. With Reduce motion on, nothing moves. With a screen reader, every button has a name and every change is said once.
9. Every fact on it comes from the server. Rob's preview shows the same screen and saves nothing.
10. Nothing was lost: the row in the map is still true, and the new state is in `scripts/audit-screens.mjs`.
