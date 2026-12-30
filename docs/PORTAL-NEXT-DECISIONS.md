# Client portal, next: decisions and the map

Milestone 0 of docs/PORTAL-NEXT-PROMPT.md. The design is docs/portal-approved/ and SPEC.md there is the authority. This file says where every part of today's portal and planner goes, so nothing is lost. Written by reading the code at commit 7cbdd7c and the approved pictures. No test or browser was run for it. A second pass by someone who did not write it read the code again, with `code/screens.mjs`, `code/logic.js` and 28 of the phone pictures (not the walkthrough or the computer ones).

Paths in the map: a bare file name is in `src/clientapp/portal/`. `Door`, `ClientApp`, `Settings` are in `src/clientapp/`, `forms/` in `src/clientapp/forms/`, `share/` in `src/clientapp/share/`, `planner/` in `src/components/planner/`.

## Decisions

### Made by SPEC.md

1. The look and the words follow the design. The behavior and the data rules stay (PORTAL-NEXT-PROMPT.md, Decision rules).
2. A part the design does not draw moves one tap deeper on the page it belongs to and has a row below (SPEC 0, 12).
3. Posts is a page of the portal, second in the menu, one shell, never a layout tab (SPEC 2).
4. The planner's own top bar, tab bar, toast, gear and round + never draw inside the portal (SPEC 2).
5. Posts are one item per business in Needs you, "Review 3 posts", never one row a post (SPEC 3).
6. One order everywhere: overdue, soonest due, posts and approvals, the rest, the review ask last (SPEC 3).
7. A call is never in the Needs you list. From ten minutes before it starts it is the next thing, with Join (SPEC 3).
8. Forms, asks, the review ask and the quick actions leave Home and live in Needs you (SPEC 4).
9. Home has at most three small cards, no buttons in them (SPEC 4).
10. An item opens over Home as its own screen, and Back goes to Home (SPEC 5).
11. An approval that is final confirms, a post does not (SPEC 5).
12. Forms already sent sit in a closed "Your answers" row on Project, with Send changes (SPEC 5).
13. The planner's three switches show on Alerts and nowhere else, and write where they write today (SPEC 6).
14. A form block starts as one closed row and opens in place. Start open is Rob's switch, off by default (SPEC 7).
15. One tip on a screen, at most one new tip a day (SPEC 7).
16. Book a call lives on the Our call screen and on You. Concepts and the showcase page live on Project (SPEC 12).
17. `/tasks` goes to `/needs`. Tasks Rob shares stay under theirs, read only (SPEC 3).
18. A planner with no portal keeps the old standalone page (SPEC 2).
19. No promised reply time, no "Rob needs", no "we" (SPEC 1d), so today's lines that say them get new words, not a new place. All of them, since a grep for one misses the rest:
    - reply times: `COPY.clientApp.portal.replies` and `sentIt`, the `message` answer "Sent. I usually reply the same day." (portal-public.js:401), and the pay card's `hint` (portalModules.js:304)
    - "Rob needs": `COPY.clientApp.asks.pill`, "Rob needs a few things" (FormsHomeCard.jsx:49), and the push titled "Rob needs something from you" (clientPush.js:42)
    - "we": "Message me and we will find one." (sheets.jsx:116) and "since we started" (`theirReviewsLine`, portalModules.js)

### Needed to fill the map

20. **Your tasks when little is waiting.** The design's way in is the "4 more things" row, which draws only with two or more. With one thing or none, the same row says "Your tasks" and "1 left" (or "Add one"), at the foot of the next thing card or the caught up card. A page whose blocks already hold a tasks list does not get it.
21. **Needs you on All businesses** is the list alone. Your tasks and Add a task belong to one business, so they are on that business's Needs you.
22. **A task from Rob that is for them** is in the list. Their own tasks are under Your tasks. A task they ticked stays ticked at the foot of Your tasks, so a wrong tick can be undone. `needs_you` sends both kinds with nothing to tell them apart. `view=tasks` does tell them (`addedBy`), so on one business split by that read. For All businesses see "Stored, not sent".
23. **A task's one button.** With a link it is "Open the link". Without one it is "Message Rob about this" (decision 145), the Message Rob sheet with today's start of the message. Nothing sent says which verb fits, so the sample's "Text me the photos" is not guessed.
24. **An ask** is one row in Needs you that opens its own screen: the question, one box that saves as they type, Send to Rob.
25. **One review form, not two.** The last row of Needs you and You, Leave a review open the same screen. Twenty characters at least and the consent stay as they are.
26. **Paste it on Google** sits on the Done screen after a review is sent.
27. **The delivered card** ("You're all set") becomes the caught up card. Its two buttons are Files in the menu and You, Leave a review.
28. **Our call holds everything about a call:** Join from ten minutes before, "The Join button shows up 10 minutes before." until then, Add to calendar, Need another time, Ask for a time with the open times, the line about a time they asked for, and the booking page link.
29. **You gets a row, Book a call,** which says Our call once one is booked (decision 131). Its second line is the call's day and time, or "You asked for ...", or nothing. It opens Our call. This is the way in when the call is more than seven days out.
30. **The call on All businesses** is the next thing from ten minutes before. Until then it is on that business's Home and on You there. A call card or a Book a call button stays on All businesses only when Rob saved it there; the page he never touched does not have them. The read does not say which it is, see "Stored, not sent".
31. **Ask for a change** (Home's quick action) is Project, Your website, Request a change. With no website card the same button is at the foot of What you get, else at the foot of Where we are.
32. **An approval that is not a picture** shows "Open the artwork" where the picture would be.
33. **An approval they sent back** and **site changes they asked for** are rows in Project, Your requests.
34. **The rounds line** ("A round is one batch of changes, sent together.") is in the panel under the Revisions stage. The last round's warning stays on the card, under the round.
35. **More than one open payment.** The first is the owed card. The rest are rows under it headed "Also due", each opening its own Pay sheet. The All, Paid and Due filter goes, because what is owed is on top and what is paid is below.
36. **"$X paid of $Y"** is one line at the top of the Paid card, then the server's own line (`invoices.line`): "$X left, due before launch.", "$X left." or "Paid in full. Thank you!" With nothing paid yet there is no Paid card, so both lines sit under the owed card.
37. **The plans after launch** are a closed row, After launch, last on Money. It opens the plans in place with Ask about this.
38. **Locked files.** While files are locked, that card is right under the first card on Files (what they can open now, their logo first), with its Pay. With nothing ready to open yet it is first. (It used to be first always, which pushed their logo under a scroll; SPEC 6 leads Files with Newest.)
39. **Newest.** Files carry no date. With no date to sort by, the first card is headed "Your files", the logo first, three rows at most. "Newest" is said only when the rows have real dates.
40. **The file filter** is replaced by the folders. Soon stays on a file that is paid for and has no link yet; a locked one says when it opens instead (decision 128). Logo, colors and fonts are in Brand kit. Links Rob added are in Documents.
41. **Your Google reviews** is a row on You, after Leave a review, only when there is a link.
42. **You draws only the rows this client has.** Order more prints, Refer someone, Leave a review and Book a call follow the card the server sends, as today.
43. **The order's note, its confirm and the 30 seconds to undo** stay on Order more prints. The order waiting out its 30 seconds has to be held above the screen: today the send on close (`pagehide`, You.jsx) stops listening when You closes, so an order made, then left, then the app shut would be lost.
44. **The bell** (computer only, as today) opens Alerts, not You. You on All businesses gets Alerts too.
45. **Alerts with two or more businesses that have Posts:** one set of three switches for each, headed by the business name, because they are stored per business.
46. **Add to your Home Screen** after setting a code moves to the end of the walkthrough, to Settings, and to Alerts on an iPhone, because the welcome comes right after the code.
47. **A page Rob built has no Project page.** Your requests with its answer box, Your answers and Things you approved are on its Needs you, under Your tasks. The push "Rob has a question" opens `/project`, which is his first tab there, so for such a page it has to open `/needs`. The same goes for the review ask and the open asks: today they lead his first tab (`LayoutAsks`, PortalApp.jsx:214); now they are the next thing or rows in Needs you, as on every Home.
48. **Latest from me on a page Rob built** is a row on You with that name, opening Latest from me. The frame adds nothing else to his page.
49. **His own Needs you card.** When Rob placed a Needs you block or card, that one draws as the next thing, in his place, and the frame leaves its own copy out.
50. **Cards of his that belong to You** (alerts, prints, refer, review) draw as one row that opens the one screen, so there is never a second copy of a form or a switch.
51. **Collected and the team link** are inside the form block once it is open.
52. **Open full screen** is a text link at the foot of an open form block, beside Close.
53. **Rob's planner welcome** is the last thing on Posts, headed From Rob (decision 124).
54. **The day of a post.** "Post it in 4 taps" still shows only on its day or later (`canPostIt`), because that is behavior. The chip is on all three rows as drawn. A later post's page shows the whole post and "You can post it on Sat, Jan 2."
55. **A waiting post in the calendar** opens its page with one button, Review this post, as drawn. Today it opens Review itself.
56. **A day with one post** opens that post. A day with more lists them under the month, as today. A day with none does nothing when tapped. Its label says "Nothing going out" in the week and "Nothing on this day" in the month.
57. **The calendar list** has no headings, as drawn. The rows say their day. Posts already behind today come last, under "Earlier this month".
58. **Ads.** What the ad says, who sees it, its results and its budget are on the ad's page, reached from the calendar card, Ads.
59. **First draft and New version** are a two way switch above the picture on the post's page. What they asked for is under the picture.
60. **Hashtags** are a second box with its own Copy under Caption in the approved state. On a post's page one Copy takes both, as drawn.
61. **Add photos** (three at most) is a secondary button in the Your idea sheet, under Post and Video.
62. **Asking for a change on a post** needs a reason or a written line, either one, as today.
63. **"About 1 minute"** is not said. The drawn line is "3 posts need your yes."
64. **Replaced by decision 78: the link opens nothing by itself.** What this one said: **a linked business's old planner link** opens that business's Posts, `/b/<its id>/posts`, after the account's one code (SPEC 2: it lands on the matching Posts screen). Signed in to that account it goes straight there. When the account has no code yet it says "This link expired.", so a link meant for one business can never set the code for all of them. This is a server change: today `tokenLead` (app-public.js:55) checks `portal.homeId` only for a portal token, so this link offers to set a second code on the linked business. Its portal link still says "This link expired.", as today.
65. **The Done screen after paying** opens on the read that first says the payment landed, when they paid from the Pay sheet this visit. Any other time it is today's message, "Paid, thank you.", at the bottom.
66. **The paths of the screens over Home** (an approval, a task, an ask, Our call, Latest from me) and of You's own screens are not named by SPEC.md. Milestone 4 and 5 name them and teach them to the back tree. This map uses their titles. The same paths, `/needs` and the Posts paths have to be added to `PREVIEW` in Preview.jsx and `TAB_PATH` in PreviewFrame.jsx, or Rob's preview opens on Home instead.
67. **Posts on an account with All businesses.** All businesses has no menu, so `/posts` and its forms with no business in front open the home business's: `/b/<home id>/posts`. The home business is first in `account.businesses` and the doors take its id as `biz`.
68. **Posts that are not there** (the planner off, no token, or its module off): `/posts`, its forms and `/planner` open Home, never a dead page.
69. **A form with no headings, or six questions or fewer,** is one open section with no section row, as the form block does today.

### Made while building milestones 1 and 2

70. **Four small cards are true at once:** the posts card is the one dropped, because the menu already counts posts.
71. **A plan payment** is on the list only from 7 days before its day. An unsent payment is never asked for, and an overdue one on another project is never hidden behind the plan.
72. **Text size:** the menu's labels stop growing at 1.15 so five fit at 320. Rob's previews stay at scale 1.
73. **A call leads Home** until an hour after its start, the same rule the CRM uses.
74. **A task's note never leaves the server.** SPEC 4 asks for "why, if the task carries a note", but a note Rob wrote for the client and one he wrote for himself are stored in the same field, and one test note read "slow to pay". The task shows its due day instead. A reason needs its own field with a label that says the client reads it: Rob's call.
75. **A business hidden from the client is quiet.** None of its pushes go out, and a push about a second business opens that business.
76. **Scheduled pushes about waiting things keep 9 PM to 8 AM New York quiet.** A push from Rob's own tap still goes at once.
77. **A push that failed to send is not sent again.** Each is claimed first, so two sweeps at once can never ring a phone twice.
78. **The old planner link of a linked business** opens nothing by itself. Its posts open through the account, after the code.
79. **Kinds on the one list:** pay, form, ask, posts, approval, task, review. A call is never on it (it leads Home instead), and neither is a task they added for themselves.
80. **Opening the app** follows docs/PORTAL-NEXT-PLAN-OPENING.md: the first reads start in the page's head, the welcome is one CSS animation with its limit built in, and no kept frame means no welcome.
81. **The walkthrough** follows docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md: an item is practice only by an id that starts with practice-, answered as the first line of the portal's and the planner's one way out.
82. **What the walkthrough reads to be shown again** is one more view on the portal's door, `?view=tour`, because a finished walkthrough has no key in the normal answer. It stores nothing.
83. **An open form always counts.** The pictures of All businesses say 3 things and 1 for Thomas Trucking; the app says 4 and 2, because questions still to send wait on them too (SPEC 3).
84. **Every approval asks once more before a yes.** The server does not say which ones are final, so the words fit them all.
85. **A tick never asks about pings.** Only an approve, a payment or a send uses up the one ask.
86. **A payment counts as landed** when the door says so, or when the row with the same name and day is now paid. Nothing else opens the thank you screen, and it never opens over something they are typing.
87. **An untouched All businesses is what needs them and their businesses**, no call card. A stored layout equal to the old four blocks reads as untouched; one change of Rob's makes it his and it stays whole. Decided on the server and in the builder, never on the screen.
88. **On a page Rob built** the next thing leads the first page, and "1 more thing" leaves out what his own blocks on that page already show. You carries a row to Needs you there, because nothing else leads to it when at most one thing waits. A question about a form opens Needs you there too, since that page has no Project.
89. **The day a form is due stays on the form**, though the picture leaves it out (the map, Q14).
90. **The logo leads Files, whatever has a newer date**: it is what they come for (the map, L9). It is the logo I uploaded, else the first finished file whose name says logo. The card is only called Newest when three rows have a real day.
91. **A row's name may take two lines and a button's words wrap** before anything is cut, so the largest text on the smallest phone still reads whole. The approved picture draws a form's row on two lines.
92. **Tell me when** shows only once pings are on for this phone or another of theirs.
93. **Prints** keep one order in its 30 seconds of Undo at a time; a second one sends the first.
94. **Alerts on All businesses** asks the posts door once for each business, which also moves that business's last opened stamp.
95. **The last included round** is warned about on the last round only; before that the count is under Revisions.
96. **Latest from me** is worded where it is drawn, from stamped facts only.
97. **Under 360px with five pages in the menu** the names stay 11px at any text size; every other size grows.
98. **Two things at once.** Every client door that changes a lead's lists writes over exactly the lists it read and reads again when they moved (`writeLists`, api/_lib/listWrite.js), eight turns, then "That did not save. Try again." with nothing stored. An approval is answered once, inside that write; a second answer is 409. Rob's own whole list saves are as they were.
99. **One payment, one invoice.** Stripe sends up to three events for one card payment. The payment's own id (`paymentIntentId` on the stored event) makes them one; without it, the same client and amount within half an hour is the same payment.
100. **The code's locks count before they compare**, so guesses sent together meet the same limits as guesses sent in a row. The numbers and the words are the same.
101. **Reset code forgets their phones' pings; Sign out turns this phone's off** before it leaves, and a print order still waiting goes first.
102. **A sent form they change and leave** keeps the changes on the phone and says they are not sent. A send holds the form for fifteen seconds at most (`forms.sendingAt`), so two at once are one answer and a send that dies leaves it theirs to send again.
103. **Files shows every project of theirs**, each open or locked by its own payment. A paused plan says it is paused and offers nothing.
104. **The end of a review is the Done screen** in the portal; the page a client without a portal keeps has its own.
105. **The folded menu's Message Rob** has its icon in the middle; in the drawing it sits 4px off, by the room of the words it hides.
106. **My preview's Welcome** is a control that plays, not a setting: it opens the app's own Home, plays the one I picked over it, and goes back to "Play one" so the same one can be played again. It is never in my page's address, so a reload plays nothing. First time is the first welcome, and Show me around from it runs the walkthrough from its start, sending nothing.
107. **Tips after Sign out.** What the phone knew of their tips goes with their names, because those keys say a business by its id. So a tip they hid can show once more after they sign in again. While they stay signed in, what they hid stays hidden.
108. **Sign out with no connection** keeps them in and says so. Only the server can end the session, so a page that said signed out would leave it open.
109. **A phone's push address** has to be at a public name. There is no list of push services, so a new browser's works by itself.
110. **The first welcome when its save fails** stays away for the rest of that visit and the save goes out again with the next read. If it never got through, the next open shows it once more.
111. **A session that ends keeps nothing they typed.** Keeping a form's words after a 401 needed a new key in the `me` answer to be sure the same person comes back. The plainer and more private way is to forget them with the rest; the form's own saved draft is on the server.
112. **A walkthrough step that did not save goes out again** with the next page they open or when the connection is back, and with the next open. They are never told.
113. **The page takes no tap for 400 ms after each step**, so the second half of a double tap never answers the next screen. The keyboard always works.
114. **While Next step shows, the page's own filled button is quiet**, so the screen still has one.
115. **Practice leaves out Text me and Email me** in the message sheet, because a tap there would leave the app.
116. **No kept frame, no welcome.** With no name on this phone there is nothing to say, so the first open goes straight in. The welcome also plays after Sign in lands on Home.
117. **The first welcome is a page of its own**, not a box over Home. Home under it is not drawn to a screen reader or the keyboard until they choose. Both buttons count as the first step, so no phone of theirs shows it twice.
118. **Project waits for the portal and the forms together**, so a request never pushes the page down. A forms read that fails does not hold it.
119. **What this phone keeps for the next open** (beside which payment they went to make, decision 123) is their first name, the place's name, initials and color, the brand color, and the menu's words. The list of businesses is not in it, because a tap there needs an id.
120. **A business I hid while it is open** says it is not showing right now, with Back to Home. A link that never was theirs still says it expired.
121. **The app is read again on another tab's Sign out**, so a second tab never goes on with the last person's page.
122. **My own line on All businesses** shows under the greeting when I typed one, in place of the count. The count of things is still on the first card and on each business.

### What two people taking it for the first time changed

Two people who had never seen the app were given a phone, the sample clients, and things to do. These are the words and the order that stopped them, and what they are now. Rob's approved pictures win everywhere else.

123. **A payment they just went to make says so.** Both came back from Venmo to the same Pay button and did not know if they had paid. Once they open a way to pay, copy the Zelle address or copy the amount, that payment says "Already paid? You're done. It says paid here as soon as it lands." on the sheet, on Money, and where it is the next thing. That phone keeps it for three days, because coming back from Venmo can open the app from nothing, and Sign out clears it. It is that one payment and no other, and nothing is written to the database: there is still no "I paid" button and no promised time.
124. **A note I sign says From Rob,** on a post, on Review and on Posts, as the approved pictures have it. "From me" over a note read as the client's own. Latest from me keeps its name.
125. **Who posts it is said every time.** One of them thought I would post it, and nearly missed one due that day. After a yes: "You post it on its day. I'll remind you." only while a ping would come, else "You post it on its day, in 4 taps." The list is headed Approved, ready for you to post. The line at the foot says "You post it Wed, Dec 30." or "You post it today." The end of a review says the same.
126. **Posts says when one is due today.** With nothing waiting for a yes and an approved post dated today, the line under the title is "Nothing needs your yes. You have a post to put up today."
127. **Two lines of the walkthrough.** (Decisions 142 to 144 word three of these again.) "Your list is at the end of Needs you. Pick Rob and it goes to me." because one looked for the list, and "Tap the round red button" because the page behind it has another red one. The last card says where You is: "You, the circle at the top." In Add a task, "Pick Rob and it goes on my list." replaces a line where both read "me" as themselves.
128. **A locked file says when it opens.** It had a dimmed Soon, which one of them kept tapping. Now its row says "Opens when the project is paid in full" and has no button.
129. **Photos for a task.** Message me, opened from a task, says "Photos or files? Text or email them to me." over those two buttons, because one of them looked for a way to attach. What I hear back says how to finish: "Sent. When it is all done, tap I did this."
130. **How to turn alerts back on, and how to add the app, are written out,** with the menus named, because one of them stopped at each.
131. **You says Our call when one is booked,** Book a call when not. It opens the same page.
132. **The proof opens full size with a tap.** One of them tapped the picture to read the small words and nothing happened.
133. **Saved for later is said on All businesses too.** Done for now on a form opened from there went back to All businesses without the words that it had saved, because that page has messages of its own. A real bug, fixed.
134. **Late and "due before launch" are never said together** on Money. With something late the line is only what is left.
135. **The code page's box is lit white, not red,** before anything is typed. Red read as a mistake. A wrong code is still red.
136. **Your own list on Home** reads "1 on your own list", because "1 left" beside "You're all caught up" said two things. "Add one" opens Add a task at once.
137. **A step done in the same moment as an empty look** at what is still to be saved was not sent until the next page (seen on a computer, on Files): someone who closed the app there was asked to do it again. It goes out at once now. portal-tour-ui-test's back part holds it.
138. **The line that closes Files** (Everything is yours. Keep a copy somewhere safe.) is 13px and one line, like the design's other closing line, Made by Visualize. No picture draws it.
139. **A client's filled button goes darker under the pointer.** White on the kit's lighter hover red is 4.27:1, under the 4.5:1 every client word has. The CRM keeps the kit's hover.

Decisions 140 to 152 are from the second round: twenty screens shown for five seconds, and two new people in the app from their text message.

140. **A payment they went to make says so everywhere it shows** (it was the sheet, Home and Money): Needs you and Files too, first in the sheet and not last, and the Pay button beside the words is the quiet one. Both had paid, then saw a big red Pay under "You're done". Past due stays in red until it lands, because it is still true.
141. **A code that is too easy to guess empties the box** and puts the cursor back in it, as the approved code page does. The four dots stayed, so one of them tapped Next on the same code again. A real bug, fixed; client-app-ui-test holds it.
142. **"Pick Rob to send it to Rob."** under Me and Rob, and "Sent. I have it." after. "It goes on my list" was read as their own list by both.
143. **Where the walkthrough's list is.** "This page opens from the top card on Home. Your list is at the end." Both knew the page and not the way to it (156 has the words now). On All businesses, Needs you ends with "Your own task list is inside each business.", because it has none and the walkthrough had said it did.
144. **The last card says "or later: tap your initials at the top."** Neither knew what "You, the circle at the top" was.
145. **A task with no link** has the button Message Rob about this (it said Message me, and one of them asked who messages whom), over "Photos or files? Tap Message Rob.", because one of them had photos to send and saw no place for them. Once they have written, the line is "Sent. When it is all done, tap I did this." and I did this is the filled button.
146. **A form says "It saves as you type."** under Done for now. Both stopped there, not sure it kept their words.
147. **Latest from me on You** has a second line, "What I sent and did, newest first". One of them opened it to look for a post. (155 has the words now.)
148. **"I started your website."** The line said "I started Website." The approved picture has it this way.
149. **Work they sent back carries "I have it"** beside their other requests, for the two weeks it stands there. It was the one row with no word on it.
150. **Files says what is left in all** over the Pay button: "$800 left, due before launch." The card says the files open when the project is paid in full, and the button said only $200.
151. **The welcome with two businesses** names what is inside, as with one: "Your payments, files and anything I need from you are all here." All businesses has only Home in its menu, so it said less.
152. **What stays, for Rob to say if he wants it changed.** A post due today and a question of mine are not counted in Needs you (SPEC section 3 has the list; Posts and Project say them). "This starts round 2 of 2" is the approved line (157 says what a round is after it), and rounds are counted only when Rob logs one. Review shows the post alone, with no day or words. A request's name and the picture of the design are the sample's.

Decisions 153 to 160 are from the last round before it goes live: the pictures side by side once more, twenty screens shown for five seconds, and two new people in the app from their text message. A place where someone only paused is not in here, it is not a reason to change anything.

153. **An answer that saved itself counts as soon as they are back.** The questions save while they type, and Back left "5 of 12 answered" on Home and in Needs you after the sixth; he opened them again to look for the one that was missing. The portal is read again when the screen closes and something was saved on it. Done for now, Send and the questions on a page I built did that already. A real bug, fixed; portal-less-ui-test's back part holds it.
154. **The number beside a business in the menu** stayed 2 after she had approved one of the two inside it. A business the app has read since the account counts from its own list now. A real bug, fixed; portal-app-test and portal-less-ui-test's back part hold it.
155. **Latest from me says who "me" is:** "What's new, from Rob", as the second line of its row on You and over the list on its own page. In place of the line in 147: one of them still took it for a list of what she had sent, and someone shown the page for five seconds asked who "me" is, because my name was nowhere on it. The name of the page stays.
156. **The way back to their own list is the row they will see:** "To come back, tap "4 more things" on Home. Your list is at the end." It is the row's own number that day, "Your tasks" with nothing else waiting, and "your initials and Needs you" on a page I built. In place of 143: the top card was a bill, so she wondered whether to tap Pay, and later she could not find her list, because "1 more thing" read as mine. He read the line twice and said the same: name the row.
157. **Ask for a change says what a round is** where one starts: after the approved "This starts round 2 of 2." come the two lines Project already has, "A round is one batch of changes, sent together." and, on the last one, "This is your last included round." He closed the sheet without sending, because he could not tell what it would use up. This settles that part of 152.
158. **How to allow blocked alerts stays on the page,** under the row on You're all set and in the card on a Done screen, as it does on Alerts. It is four steps in another app, and it was a message at the bottom that left after four seconds. portal-tour-ui-test's blocked part holds it.
159. **The buttons on the code page have the 14px corners** of every other button the client has, as the picture does. They had the CRM's 16.
160. **What stays, for Rob to say if he wants it changed.** He looked for the caption on Review, and for the post due today on Home (152). Text me and Email me open the phone's own apps, and a test phone has none. A task on their own list only gets a tick, so "Pick a photo for the About page" opens nothing. A step of the project can be ticked before its page is approved, because I tick the steps by hand.
161. **The first open carries 14 KB less.** Sharon's Home on the slow phone missed its half by 30 ms, so the build was cut, not the number. The stylesheets are text in the code, and a minifier leaves text alone: every comment and indent in them went to every phone, on every host. The build takes them out now (src/shell/trimStyles.js) and client-styles-test holds that no rule changes. The look and the helpers only Project, Money, Files and You use come with those pages (`PagesLook.jsx`, src/lib/portalPages.js, which portalApp.js hands on by the same names), and the CSS of the CRM's loading frame, which index.html already has, is no longer in every first file as well (src/shell/bootCss.js). The kit's stylesheet was put on the page twice, by the app and by the portal inside it; once is enough. Two tries that gained nothing were taken out again: a smaller script in the page's head, and fewer, bigger files.
162. **The last two people, on the final build.** Damian did all ten things he wanted and Sharon all but the posts I do not make her. What was wrong and is fixed: a change asked for on the website was listed twice in Your requests, once as the line on the record and once as my request. It is one row now, with my request's state and my question on it, in the words Your website. A sentence that ends in their own question mark has no comma after it. The Text me and Email me he says did nothing do open Messages and Mail: my test phone did not notice. Both looked for their own list on Home first and then found it where the walkthrough told them; both tapped a line of Latest from me, which opens nothing, as drawn. Those two are Rob's to change.
163. **What the gate on the final version found.** The count beside Ads on the calendar was 3.61:1 as drawn; it is at full strength now (the one beside Posts is on lighter ground and stays as drawn), and Earlier this month is a second level heading. Regression 26d looked for a Home with no next thing at all; with nothing waiting there is the caught up card (SPEC section 4), so it asks for that one card and no filled button. One cut of the preview proof names the line as it is now. The layout audit said yes to a sample post at its first width, and the posts are one list for all five, so the later widths measured Home in place of the review: that yes is answered beside the list now, and not reaching the screen fails. preship runs the layout audit one process a width, side by side, because the five in a row took over ninety minutes: the same views at the same widths.
164. **The Call Room blinked between its sections, on the live version too.** Every switch read home again loudly, so a blank page stood between two screens for as long as the read took (11 of 150 switches caught it on the live build, 0 of 150 now). Its browser test only passed when it missed the gap. Home is still read on every move, quietly now, and room-ui-test asks that no blank comes between two sections. Only the newest read may replace what is on screen, because a slow one asked for before a save put the old name back until the next answer; room-ui-test holds that too, with home answering late. The only file of the build that changed is the Call Room's own.
165. **One CRM check depends on the day.** planner-board-ui-test looks for a waiting post on this month's calendar, and its sample posts are dated from today, so on the last two days of a month they fall in the next one. The test is as it was: run with the clock nine days back, on the same build, all 51 of its checks pass.
166. **The home proof looks where the row is.** home-guard-proof ran its test at 390, where Home has been the brief since the Less Clutter job and has no callback row, so its cut could not be caught, on main as well. It runs at 1280 now and the cut is caught.
167. **The scoreboard on the build that ships (docs/perf/portal-score-new.json beside portal-score-today.json).** Every target is met. Home with everything on is 1.1 screens, 13 controls and 68 words (4.4, 35 and 328 before; the audit fixture 4.2, 34 and 347). The closest one is Sharon's Home on the slow phone: 1616 ms where half of the 3280 measured at the start is 1640, and turn about with the old build in one sitting 1600, 1593 and 1613 against halves of 1626, 1618 and 1632. Earlier builds were over by 10 to 80 ms, so it is met with about 25 ms to spare and is the first to watch.
168. **The red dot after a headline never sits on a line by itself.** The live check found it: with Inter's real letters "local businesses." fits one line on a phone 365 to 407 wide, and the dot on the public Home and Projects fell under it alone. The headline keeps a place for the dot at the end of every line, so it always stays beside the last word (the two review and unsubscribe pages draw the same dot and got the same). scene-audit fails on a dot by itself.

## The map

Taps are counted from the app open and signed in, on Home, on a phone, and include the tap that finishes or shows the thing. 0 means it is on screen with no tap. "1 or 2" means one tap when it is the next thing on Home, two through the list. Every row starts with a letter and a number, so a builder or a test can name it.

A pick the screen needs counts as a tap (a star, a reason, a time, one plus). Typing and anything optional do not. A count is for one business's Home. From All businesses it is one more, that business's card, except for what is in its own list (rows W1 to W15).

The scoreboard, and the rows that hold it. Nothing below may take more:

| Goal | Taps | Rows |
|---|---|---|
| The pay sheet, when a payment is first in the list | 1 | H7, W4, X14 |
| A message to me | 1 | F8, S12, X1, A5 |
| The first post to review | 2, or 1 when posts are first | N7, J1 |
| The logo file | 2 | L9 |

Rob's previews draw the same screens and save nothing, so they have no rows. Their links are under Old links. The frame around the preview (Device, Portal, Tab, Reload, Change what they see, Open it in a new tab, Retry, Open the CRM) stays as it is, plus the one control SPEC 11 adds.

### Getting in (D)

Taps here count from the link or the icon.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| D1 The wait before the app is known | Door:34, "Opening your panel" | The kept frame at once, then that page's own skeleton from 500ms | 0 | 0 |
| D2 "That did not load." and Try again | Door:55 | The same screen before sign in. Inside the app it is "I couldn't load this page" (2f) | 1 | 1 |
| D3 "This link expired." | Door:47 | The same screen and words | 0 | 0 |
| D4 Set your code: four digits, the same four again, Next, Save my code | Door:66 | The same steps (1b), then the welcome with nothing in between | 2 | 2 |
| D5 Start again | Door:104 | The same, on the second step | 1 | 1 |
| D6 What is wrong with a code (too easy, did not match, not four digits) | Door:63 | The same words under the box | 0 | 0 |
| D7 Sign in: phone or email, code, Sign in | Door:110 | The same screen, then the greeting and Home, or the page they were opening | 1 | 1 |
| D8 "Signing in as ..." and Use a different phone or email | Door:140 | The same, on Sign in | 1 | 1 |
| D9 "Forgot it? Text me and I'll reset it." | Door:130 | The same on Sign in, and Settings, Your code | 1 | 1 |
| D10 Did not match, locked, too many tries | Door:125 | The same words on Sign in | 0 | 0 |
| D11 "Keep me on your Home Screen." with Install, Not now, Done, right after the code | Door:153 | The end of the walkthrough, You's Settings row Add to your Home Screen, and Alerts on an iPhone | 3 | 1 |

### The frame (F)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| F1 The page's title, and Home's "Hi" and their first name | PortalApp:202 | Top of the page. Home says "Good evening," and their first name, or what Rob typed for All businesses | 0 | 0 |
| F2 Home's line, "Here's what needs you." | PortalApp:203 | Under the greeting: "5 things need you.", "1 thing needs you." or "Here's where things stand." | 0 | 0 |
| F3 The line under Project, Money and Files | PortalApp:203 | Under that page's title | 1 | 1 |
| F4 The round button with their initials | parts:148 | Top right on every page, opens You | 1 | 1 |
| F5 The bell, computer only | PortalApp:242, opens You | Computer top bar, opens Alerts | 1 | 1 |
| F6 "Business / Page" on a computer | PortalApp:234 | Computer top bar, the same | 0 | 0 |
| F7 The menu: Home, Project, Money, Files, or Rob's own tabs | PortalApp:271 | The menu: Home, Posts with its count, Project, Money, Files, or Rob's tabs with Posts second | 1 | 1 |
| F8 Message Rob, the round red button | PortalApp:272 | Beside the menu, and alone at the bottom right on a page with one tab (6a), as today | 1 | 1 |
| F9 Back and the title on a screen that opened | PortalApp:253 | Top left on every screen that opens over a page | 1 | 1 |
| F10 The swipe from the left edge | PortalApp:115, does nothing today: `useEdgeBack` looks for `.sh-col` and `.sh-content`, which the portal never draws | Every screen with a Back. It has to be built, not only kept | 1 | no way today |
| F11 Escape on a computer | PortalApp:117 | The same: closes the sheet, else goes back | 1 | 1 |
| F12 Pull down to read again | PortalApp:231 | The same, on every page of the menu | 1 | 1 |
| F13 "You're offline. Showing what was saved at 3:40 PM." | PortalApp:260 | The same line at the top of the page | 0 | 0 |
| F14 "Paid, thank you." | PortalApp:108 | The Done screen, or the message at the bottom (decision 65) | 0 | 0 |
| F15 "This link expired." in the app | PortalApp:208 | The same card in place of the page | 0 | 0 |
| F16 "That did not load" and Try again | PortalApp:209 | "I couldn't load this page" with Try again (2f). One card that fails says so in its own place | 1 | 1 |
| F17 The one grey shape for every page | parts:106 | A shape for each page (2e) | 0 | 0 |
| F18 The thin bar in a business's color | PortalApp:230 | Above the top bar inside a business, as drawn (6c) | 0 | 0 |
| F19 Short messages, with Undo | PortalCtx.toast | At the bottom, above the menu or a screen's own bar | 0 | 0 |

### The business switcher and the side menu (S)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| S1 The business name as plain text, with one business | Switcher:117 | Top left, the same | 0 | 0 |
| S2 The switcher button, with two or more | Switcher:127 | Top left, the same | 1 | 1 |
| S3 "Your businesses", the sheet on a phone and the menu on a computer | Switcher:133 | The same (6b) | 1 | 1 |
| S4 All businesses | Switcher:21 | First in the switcher | 2 | 2 |
| S5 A business and its count | Switcher:62 | In the switcher, the count from the one Needs you list | 2 | 2 |
| S6 Close the menu, Open the menu | Side:35 | Top of the side menu, the same | 1 | 1 |
| S7 The pages in the side menu | Side:38 | The same, with Posts second and its count | 1 | 1 |
| S8 A count beside a page in the side menu | Not there: Side:38 draws the icon and the word | On Posts, how many wait for their yes. Home has none, its line says "5 things need you." | 0 | no way today |
| S9 Needs you, a row for each business | Side:52 | The same rows, each opens that business's Home | 1 | 1 |
| S10 From Rob, the newest line | Side:74 | Latest from me on Home. On a page Rob built, You, Latest from me | 0, or 2 on a built page | 0 |
| S11 You in the side menu | Side:81 | The same place | 1 | 1 |
| S12 Message Rob in the side menu | Side:84 | The same place | 1 | 1 |

### Home (H)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| H1 The review ask on top | Home:254, and on top of a page Rob built (PortalApp:214) | Last in Needs you, rows R1 to R6 | 1 or 2 | 0 |
| H2 Each ask as a card | Home:71, and on top of a page Rob built (PortalApp:214) | One row each in Needs you, rows Q1 to Q3 | 1 or 2 | 0 |
| H3 The card of forms | Home:71 | One row each in Needs you, rows Q4 to Q9 | 1 or 2 | 0 |
| H4 "3 things need you" with the first one large | Home:149 | The next thing card: Next for you or Past due, one filled button | 0 | 0 |
| H5 The other things as rows | Home:160 | "4 more things" on that card, opens Needs you | 1 | 0 |
| H6 Review, on an approval | Home:137, jumps to Project | The Approve screen over Home | 1 or 2 | 1 |
| H7 Pay $X, on the first card | Home:138 | The same button on the next thing card, opens the Pay sheet | 1 or 2 | 1 |
| H8 Open, on a task with a link | Home:139 | The task's screen, Open the link | 2 or 3 | 1 |
| H9 Reply, on a task with no link | Home:140 | The task's screen, Message Rob about this | 2 or 3 | 1 |
| H10 "You're all set" when the work is delivered | Home:175 | The caught up card | 0 | 0 |
| H11 Open your files | Home:179 | Files in the menu | 1 | 1 |
| H12 Leave a review, on that card | Home:180, goes to You's own form | You, Leave a review | 2 | 1 |
| H13 Your next call: day, time, how | Home:185 | The small card Our call, within seven days. Further out, You, Book a call | 0, or 1 further out | 0 |
| H14 Join | Home:193 | The next thing card from ten minutes before, and Our call | 1 | 1 |
| H15 Join greyed, "Opens 10 min before" | Home:195 | Our call, the line "The Join button shows up 10 minutes before." | 1 | 0 |
| H16 Add to calendar | Home:194 | Our call, under the time | 2 | 1 |
| H17 Need another time? Message me | Home:197 | Our call, under Add to calendar | 2 | 1 |
| H18 "You asked for ..." | Home:190 | You, Book a call, its second line, and Our call | 1 | 0 |
| H19 Ask for a time | Home:200 | You, Book a call, then Ask for a time on Our call | 3 | 1 |
| H20 Your list, "2 left" | Home:52 | Needs you, the card Your tasks | 1 | 0 |
| H21 Ticking one of their own tasks | Home:57 | Needs you, Your tasks, the box | 2 | 1 |
| H22 The arrow Open your list | Home:46, lands on Home because `/tasks` has no route | "4 more things" or "Your tasks" (decision 20) | 1 | no way today |
| H23 Money, "$X of $Y" | Home:205 | Money, the first line of the Paid card | 1 | 0 |
| H24 Money, "$X due" | Home:205 | The next thing, else the small card Payments, else Money's first card | 0 | 0 |
| H25 The arrow Open Money | Home:206 | Money in the menu, or the small card | 1 | 1 |
| H26 Pay on the Money card | Home:212 | The next thing's button, else Money's Pay | 1 or 2 | 1 |
| H27 Your project, "Step 3 of 6 · Website" | Home:217 | The small card Project | 0 | 0 |
| H28 The arrow Open Project | Home:218 | The small card, or the menu | 1 | 1 |
| H29 Content planner, "2 posts waiting for your OK" | Home:227, this week only | The count on Posts in the menu, "Review 3 posts" in Needs you, and the small card Posts for what goes out this week | 0 | 0 |
| H30 Open, on the planner card | Home:230, a full page load | Posts in the menu, or the small card | 1 | 1 |
| H31 Quick action Pay | Home:236 | The next thing's button, else Money's Pay | 1 or 2 | 1 |
| H32 Quick action Ask for a change | Home:237 | Project, Your website, Request a change (decision 31) | 2 | 1 |
| H33 From Rob, the newest line | Home:241 | Latest from me, on Home | 0 | 0 |
| H34 From Rob, the four before it | Home:241 | Latest from me, See all | 1 | 0 |
| H35 "Nothing new from me yet." | Home:247 | Not drawn: no empty cards (SPEC 4). The card comes with the first update | 0 | 0 |

### Project (P)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| P1 "No project on the go" | Project:129 | The same, on Project | 1 | 1 |
| P2 Your requests | Project:132 | Project, second card, rows Q10 to Q12 | 1 | 1 |
| P3 Needs your OK: the name and the picture | Project:133 | The Approve screen over Home, from the next thing or Needs you | 1 or 2 | 1 |
| P4 Front and Back | Project:93 | The Approve screen, under the picture | 2 or 3 | 2 |
| P5 Open the artwork, when it is not a picture | Project:92 | The Approve screen, in the picture's place | 2 or 3 | 2 |
| P6 Approve, then Yes, approve it or Not yet | Project:95 | The Approve screen's bottom bar, then one confirm, then Done | 3 or 4 | 3 |
| P7 Ask for a change, on an approval | Project:96 | The Approve screen's bottom bar, opens the sheet with that item picked | 2 or 3 | 2 |
| P8 Where we are: the name, the bar, "Now: Revisions", "2 of 6 done" | Project:138 | Project, first card, the same four | 1 | 1 |
| P21 The project's own line, "I'm building it out" (`progress.line`) | Project:39 | The same card, under the name. In the revisions stage the round is said there instead. Also the caught up card's line | 1 | 1 |
| P9 A stage, each one a button | Project:52 | The same card, tap a stage | 2 | 2 |
| P10 A stage's line and its date | Project:61 | The panel under the stages | 2 | 2 |
| P11 "1 of 2 rounds used" and its bar | Project:143 | "Round 1 of 2" beside the project's name, only in the revisions stage. With none used yet, "2 rounds of changes" | 1 | 1 |
| P12 "A round is one batch of changes, sent together." | Project:146 | The panel under the Revisions stage | 2 | 1 |
| P13 The last round's warning | Project:147 | Where we are, under the round | 1 | 1 |
| P14 What you get, "3 of 6 done" | Project:150 | Project, third card | 1 | 1 |
| P15 Your website: the address and Visit site | Project:155 | Project, Your website | 2 | 2 |
| P16 Request a change | Project:160 | Project, Your website | 2 | 2 |
| P17 Site changes they asked for, Open or Done | Project:162 | Project, Your requests, one row each | 1 | 1 |
| P18 Concepts: the set and where it stands | Project:175 | Project, a row after Your website | 2 | 2 |
| P19 Answered: "You approved this" | Project:180 | Project, Things you approved, closed | 2 | 1 |
| P20 Answered: "You asked for changes: ..." | Project:180 | Project, Your requests, one row | 1 | 1 |

### Money (M)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| M1 "Nothing to pay" | Money:32 | Money, "Nothing owed right now" | 1 | 1 |
| M2 Paid: the figure, of the total, and what is left ("$X left, due before launch.") | Money:49 | Money, the first two lines of the Paid card, or under the owed card with nothing paid yet (decision 36) | 1 | 1 |
| M3 Due now: the amount, what it is, its day | Money:55 | Money, first card | 1 | 1 |
| M4 Pay $X | Money:61 | Money, first card, the page's one filled button | 2 | 2 |
| M5 "Nothing due right now" | Money:63 | Money, "Nothing owed right now" and the next date when it is known | 1 | 1 |
| M6 The filter All, Paid, Due | Money:70 | Gone: owed is on top, Paid is its own card with Show all | 1 | 2 |
| M7 A payment they made | Money:80 | Money, Paid, the newest five, then Show all | 1, or 2 for older | 1 |
| M8 Another payment that is open | Money:80 | Money, Also due, a row under the first card | 1 | 1 |
| M9 Pay on that row | Money:85 | The same row, opens its own Pay sheet | 2 | 2 |
| M10 Payment 3 of 6, its bar, the next amount and day | Money:92 | Money, Your payment plan | 1 | 1 |
| M11 The plan's own line (when files unlock) | Money:96 | Money, Your payment plan, last line | 1 | 1 |
| M12 Your plan: name, price, when it renews, how to cancel | Money:99 | Money, Every month | 1 | 1 |
| M13 After launch: each plan, its price, what is in it | Money:105 | Money, last, the closed row After launch | 2 | 1 |
| M14 Ask about this | Money:112 | After launch, open, on each plan | 3 | 2 |

### Files (L)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| L1 "No files yet" | Files:44 | Files, the same | 1 | 1 |
| L2 "Your files unlock when you're paid in full" | Files:87 | "Your files open when the project is paid in full", or "The rest of your files open" when one can be opened already. Files, right under the first card while locked. First when nothing is ready to open | 1 | 1 |
| L3 Pay on that card | Files:91 | The same card | 2 | 2 |
| L4 "Everything is yours. Keep a copy somewhere safe." | Files:94 | Files, the last line on the page | 1 | 1 |
| L5 The filter by kind | Files:95 | The folders, closed, each with its count | 2 | 2 |
| L6 Everything, in one folder (Drive) | Files:100 | Files, last card | 2 | 2 |
| L7 A file, View or Open | Files:61 | Files, first card for three of them, else inside its folder | 2 or 3 | 2 |
| L8 Soon, on a file not ready | Files:66 | Inside its folder, on the file's row. A locked one says "Opens when the project is paid in full" and has no button | 2 | 1 |
| L9 The logo, Save | Files:70 | Files, first card, first row. Also in Brand kit | 2 | 2 |
| L10 A color, Copy | Files:71 | Files, Brand kit, the color's row | 3 | 2 |
| L11 A font's name | Files:72 | Files, Brand kit, the font's row | 2 | 1 |
| L12 A document or link Rob added, Open | Files:74 | Files, Documents. In the first card when it is one of the newest | 2 or 3 | 2 |

### You (Y)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| Y1 How did I do?: stars, words, consent, Send my review | You:20 | You, Leave a review, its own screen | 2 | 1 |
| Y2 Alerts on this phone, the switch Pings from Rob | You:52 | You, Alerts, Pings on this phone | 3 | 2 |
| Y3 "Add me to your Home Screen to get pings." on an iPhone | You:64 | Alerts, in place of the switch, with how to add it | 2 | 1 |
| Y4 Need more cards printed?: each item and how many | You:92 | You, Order more prints, minus and plus on each | 2 | 1 |
| Y5 Anything I should know? on an order | You:134 | Order more prints, under the list | 2 | 1 |
| Y6 Order, then Yes, send it or Not yet | You:135 | Order more prints, one plus, the button at the bottom, then the confirm | 5 | 3, the number is typed |
| Y7 Undo for 30 seconds after an order | You:112 | The message at the bottom, on any page (decision 43) | 6 | 4 |
| Y8 Know someone who needs this?: their link, Copy my link | You:151 | You, Refer someone | 3 | 2 |
| Y9 Share, on their link | You:166 | You, Refer someone | 3 | 2 |
| Y10 Your Google reviews | You:207 | You, a row after Leave a review | 2 | 2 |
| Y11 Your showcase | You:208 | Project, a row after Concepts | 2 | 2 |
| Y12 Keep me on your Home Screen, Install | You:172 | You, Settings, Add to your Home Screen | 3 | 2 |
| Y13 Settings | You:212 | You, last row | 2 | 2 |
| Y14 Sign out | You:213 | You, under the card | 2 | 2 |
| Y15 Why alerts did not turn on or off: blocked in the browser, no permission, not set up on my end, too many changes, did not go through | You:66 | Alerts, one line under the switch it is about. The switch goes back | 3 | 2 |

### Settings (T)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| T1 Back | Settings:28 | The same, to You | 3 | 3 |
| T2 "Signed in as ..." | Settings:34 | The same, first line | 2 | 2 |
| T3 Pings: where to turn them on | Settings:35, names a bell and a card that are not on a phone | You, Alerts, which has the switch itself and says when this browser cannot get them | 2 | 2 |
| T4 Your code: "Forgot it? Text me and I will reset it." | Settings:39, words only | Settings, the row Your code, opens a text to Rob | 3 | 2, words only |
| T5 Sign out | Settings:43 | The same, under the card | 3 | 3 |
| T6 "Made by Visualize." | Settings:44 | The same, last line | 2 | 2 |

### The review ask (R)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| R1 "Your site is live" or "Your project is done", How did I do?, the stars | ReviewAsk:52, on top of every Home | Needs you, last row, opens the Leave a review screen | 1 or 2 | 0 |
| R2 In your words, twenty characters or more | ReviewAsk:75 | The same screen, which says "A line or two" before the button works | 1 or 2 | 0 |
| R3 "Rob can share this on visualizestudio.org" | ReviewAsk:76 | The same screen, the box under the words | 2 or 3 | 1 |
| R4 Send review, then the thank you | ReviewAsk:77 | The same screen, the one filled button, then Done | 3 or 4 | 2 |
| R5 Paste it on Google | ReviewAsk:58 | The Done screen after it is sent | 4 or 5 | 3 |
| R6 The ask on All businesses, for the first one delivered | blocks:47 | All businesses, Needs you, last row, with that business's badge, sent for that business | 1 or 2 | 0 |

### Forms, asks and requests (Q)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| Q1 An ask: the question and the box that saves | AskCard:61 | Its own screen over Home, from its row in Needs you | 1 or 2 | 0 |
| Q2 Send to Rob, on an ask | AskCard:74 | That screen's one filled button, then Done | 2 or 3 | 1 |
| Q3 "Saving", "Saved" or not saved yet, on an ask | AskCard:65 | Its own screen, beside the title | 1 or 2 | 0 |
| Q37 When an ask is due. Rob's one tap ask has no day, so mostly there is none | blocks:439, on All businesses only | The second line of its row in Needs you, only when it has a day | 0 or 1 | 0 |
| Q4 "Rob needs a few things" | forms/FormsHomeCard:49 | Needs you, the page itself. The words go (SPEC 1d) | 1 | 0 |
| Q5 A form's name, intro, how far, when due | forms/FormsHomeCard:60 | Its row in Needs you: the name, "5 of 12 answered · Due Wed". The intro is on the form | 1 | 0 |
| Q6 Start, Keep going | forms/FormsHomeCard:69 | The row itself, or the next thing's button | 1 or 2 | 1 |
| Q7 Send more, on a form that takes another | forms/FormsHomeCard:69 | Project, Your answers, open, the form's row | 3 | 1 |
| Q8 Look over your answers | forms/FormsHomeCard:69 | Project, Your answers, open, the form's row. Opens with Send changes | 3 | 1 |
| Q9 "I could not check for forms." and Try again | forms/FormsHomeCard:28 | Needs you, a card in its own place. The rest of the page stays | 2 | 1 |
| Q10 A request and where it stands | forms/YourRequests:36 | Project, Your requests | 1 | 1 |
| Q11 "Rob asked: ...", Your answer, Send my answer | forms/YourRequests:49 | Project, Your requests: "I asked:", the box, Send my answer | 2 | 2 |
| Q12 Show 3 more done | forms/YourRequests:86 | Project, Your requests, the last row | 2 | 2 |
| Q13 A form full screen: title, "Saving", "Saved" or not saved yet, how far | forms/FormScreen:68 | The Questions screen over Home (3e), the same | 1 or 2 | 1 |
| Q14 Its intro, due day, round line and what is required | forms/FormScreen:72 | The same screen, first card, under the title | 1 or 2 | 1 |
| Q15 Its questions, split by headings | forms/InlineForm:154 for sections, forms/FormScreen:82 as one long page | The same screen, sections, one open at a time. Short forms are one open section (decision 69) | 1 or 2 | 1 |
| Q16 Add another, Remove, with Undo | forms/FormScreen:82 | Inside its section, the same | 2 or 3 | 2 |
| Q17 Send to Rob, Send changes, "Send 2 changes to Rob" | forms/FormScreen:101 | The same screen, the bottom bar, then Done | 2 or 3 | 2 |
| Q36 "You sent this already. Change anything, then tap Send changes.", "2 changes ready.", and the line at twenty, the most one form takes | forms/FormScreen:71, 97, 105 | The same screen, the same spots | 1 or 2 | 1 |
| Q18 Done for now | forms/FormScreen:103 | The bottom bar, beside Send to Rob | 2 or 3 | 2 |
| Q19 "This form is closed." and Back to Home | forms/FormScreen:52 | The same screen | 1 | 1 |
| Q20 "This form is not on this account.", Back to Home, Not you? Sign out | forms/FormScreen:53 | The same screen | 1 | 1 |
| Q21 "I could not load this form." and Try again | forms/FormScreen:50 | The same, in the screen's place | 1 | 1 |
| Q22 Every kind of question: short, page, long, date, link, one choice, many, chips, color | forms/fields:79 | The same fields inside a section | 1 or 2 | 1 |
| Q23 Photos: Add a photo, "2 of 6", Remove | forms/fields:28 | The same field, with a real percent while it goes up | 2 or 3 | 2 |
| Q24 A form on a page Rob built | forms/InlineForm:179 | One closed row, "6 of 12 answered", Continue, opens in place | 1 | 0 |
| Q25 Send to Rob, on that form | forms/InlineForm:206 | At the foot of the open form. After it the row closes and says "Sent. I have your answers." | 2 | 1 |
| Q26 Open full screen | forms/InlineForm:209 | A text link at the foot of the open form, beside Close | 2 | 1 |
| Q27 That form failed, Try again | forms/InlineForm:129 | In the open form's place | 2 | 1 |
| Q28 Collected: how many, the newest five, or none yet | blocks:246 | Inside the open form block, under Add yours | 1 | 0 |
| Q29 Add yours | blocks:243 | Inside the open form block, first | 1 | 0 |
| Q30 Let your team add some, the switch Team link on | blocks:311 | Inside the open form block, last card | 2 | 1 |
| Q31 Team link, Copy | blocks:315 | The same card | 2 | 1 |
| Q32 PIN, Show and Hide | blocks:319 | The same card | 2 | 1 |
| Q33 Text it to my team | blocks:322 | The same card | 2 | 1 |
| Q34 Copy link and PIN | blocks:323 | The same card | 2 | 1 |
| Q35 New PIN, then the confirm | blocks:324 | The same card | 3 | 2 |

### Their tasks (K)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| K1 The Your tasks screen | Tasks:85, only at `/b/:biz/tasks` | Needs you, the card Your tasks | 1 | no way with one business |
| K2 Their list and "2 left" | Tasks:104 | The same card, "Your own list. Only you tick these." | 1 | 0, five of them on Home |
| K3 A tick, with Undo | Tasks:35 | The same card, the box, Undo in the message | 2 | 1 |
| K4 Add a task | Tasks:91 | The same card, last | 2 | no way with one business |
| K5 What Rob is on, read only | Tasks:67 | Needs you, under Your tasks, headed "What I'm working on" | 1 | no way with one business |
| K6 "You added this", on one they gave Rob | Tasks:67 | The same row, second line | 1 | no way with one business |
| K7 "No tasks yet" | Tasks:97 | Your tasks with "Nothing on your list." and Add a task | 1 | no way with one business |
| K8 "I could not load your tasks." and Try again | Tasks:95 | In the card's place, the list above stays | 2 | no way with one business |
| K9 A task Rob marked for them, ticked done | Home:57, in Your list | Its own screen over Home, I did this | 2 or 3 | 1 |

### The sheets (X)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| X1 Message Rob: the box and Send | sheets:30 | The same sheet (5f) | 1 to type, 2 to send | 1 to type, 2 to send |
| X2 "Usually replies the same day" | sheets:44 | The same spot says "I read every one myself" | 1 | 1 |
| X3 Text me | sheets:48 | The same sheet | 2 | 2 |
| X4 Email me | sheets:49 | The same sheet | 2 | 2 |
| X5 Ask for a change: what it is about, as chips | sheets:77 | The same sheet, from the Approve screen or Project | 2 | 1 |
| X6 Your changes, "Put every change in this one message.", the round line | sheets:80 | The same sheet | 2 | 1 |
| X7 Send changes | sheets:76 | The same sheet. From the Approve screen, then Done. From Project, a message at the bottom and a row in Your requests | 3 | 2 |
| X8 Book a call: the open times by day | sheets:119 | Our call, Ask for a time, the times in place | 3 | 1 |
| X9 Ask for this time | sheets:124 | Our call, under the times | 5 | 3 |
| X10 "That time just went. Pick another." | sheets:110 | Our call, above the times | 5 | 3 |
| X11 "No open times this week." | sheets:116 | Our call, "No open times this week. Message me and I'll find one." | 3 | 1 |
| X12 Open my booking page | sheets:124 | Our call, last link | 3 | 2 |
| X13 The times did not load, Try again | sheets:115 | Our call, in the times' place | 4 | 2 |
| X14 Pay: the amount, what it is, its day | sheets:194 | The same sheet (3c) | 1 or 2 | 1 |
| X15 Pay with card or Apple Pay | sheets:199 | The same sheet, the filled button | 2 or 3 | 2 |
| X16 Zelle, Cash App, Venmo: Open, Copy | sheets:202 | The same sheet, three rows | 2 or 3 | 2 |
| X17 What to put in the Zelle note, Copy amount | sheets:213 | The same sheet, under Zelle | 2 or 3 | 2 |
| X18 "No way to pay here yet." | sheets:197 | The same sheet, with "Message me and I'll send you a link." | 1 or 2 | 1 |
| X19 "For Zelle, Cash App or Venmo, I mark it paid as soon as it lands." | sheets:222 | The same sheet, last line | 1 or 2 | 1 |
| X20 Add a task: what, Me or Rob, Add task | sheets:131 | The same sheet, from Needs you or a tasks block | 3 | 2 on a built page, no way with one business |
| X21 "Rob sees the ones for him on his list." | sheets:164 | The same sheet, "Pick Rob to send it to Rob." | 2 | 1 |
| X22 Close, drag down, Escape | the kit's Sheet | The same. What they typed is kept until it is sent | 2 | 2 |

### What Rob can put on a page he built: the 12 block types (B)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| B1 Heading | blocks:120 | In his order, under the greeting and the next thing | 0 | 0 |
| B2 Text | blocks:121 | In his order | 0 | 0 |
| B3 Button | blocks:194 | In his order, secondary while the next thing has the filled one. Rows A1 to A12 | 1 | 1 |
| B4 Picture and its line | blocks:123 | In his order | 0 | 0 |
| B5 Divider | blocks:122 | In his order | 0 | 0 |
| B6 Steps, each one opens its line | blocks:139 | In his order, tap a step | 1 | 1 |
| B7 Card | blocks:218 | In his order, drawn as on its new page. Rows C1 to C24 | 0 | 0 |
| B8 Form | blocks:229 | One closed row, opens in place, or open when Rob sets Start open | 1 | 0 |
| B9 Tasks | blocks:336 | In his order, Your tasks with Add a task, then what I'm working on | 0 | 0 |
| B10 Projects, each opens its stages | blocks:370 | In his order, the same | 1 | 1 |
| B11 Needs you, on All businesses | blocks:410 | The next thing card, in his place (decision 49). The rest is "2 more things" | 0 | 0 |
| B12 Businesses, on All businesses | blocks:468 | Your businesses, a card each | 0 | 0 |

### What a button on his page does: the 12 actions (A)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| A1 Book a call on my calendar (`calendly`) | blocks:201 | The same: his booking page, else Our call with the open times | 1 | 1 |
| A2 Open a link (`link`) | blocks:202 | The same, a new tab | 1 | 1 |
| A3 Open a form (`form`) | blocks:203 | The form over the page | 1 | 1 |
| A4 Pay (`pay`) | blocks:204 | The Pay sheet | 1 | 1 |
| A5 Message me (`message`) | blocks:205 | The Message Rob sheet | 1 | 1 |
| A6 Call me (`call`) | blocks:206 | The same, the phone's dialer | 1 | 1 |
| A7 Text me (`text`) | blocks:207 | The same, a text | 1 | 1 |
| A8 Ask for a call time (`request`) | blocks:208 | Our call, open at Ask for a time | 1 | 1 |
| A9 Send me a file (`upload`) | blocks:209 | The same: Message Rob, starting "I have a file for you: " | 1 | 1 |
| A10 Leave a review (`review`) | blocks:210, goes to You | The Leave a review screen | 1 | 1 |
| A11 Open approvals (`approve`) | blocks:211, goes nowhere on a built page | The first waiting approval, over the page | 1 | no way today |
| A12 Open a business (`business`) | blocks:212 | The same, that business's Home | 1 | 1 |

### The 24 modules (C)

What the server sends, the page it is on, and what a card block of it draws on a page Rob built.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| C1 `home`: the updates, delivered or not, the status | Home, From Rob | Home: the caught up card's line and Latest from me. Never a block | 0 | 0 |
| C2 `contact`: Rob's number and email | No page, the Message Rob sheet | The Message Rob sheet and Settings, Your code | 2 | 2 |
| C3 `book`: the booking page and open times | Home, the call card | You, Book a call, and Our call. A block draws the call card with Ask for a time | 2 | 0 |
| C4 `documents` | Files, Documents | Files, Documents, closed. A block draws that folder | 2 | 1 |
| C5 `showcase` | You, Your pages | Project, a row after Concepts. A block draws that row | 1 | 1 |
| C6 `pay` | Home, Money, Files | The next thing, Money's first card, the locked card on Files. A block draws the owed card | 0 | 0 |
| C7 `plan` | Money | Money, Your payment plan. A block draws that card | 1 | 1 |
| C8 `invoices` | Home and Money | Money, Also due and Paid. A block draws both | 1 | 0 |
| C9 `retainer` | Money | Money, Every month, or After launch. A block draws whichever fits | 1 | 1 |
| C10 `progress` | Home and Project | The small card Project, and Where we are, What you get. A block draws those two | 0 | 0 |
| C11 `revisions` | Project | Where we are, the round and the Revisions panel. A block draws the round and its line | 1 | 1 |
| C12 `needs_you`: tasks for them | Home | The next thing and Needs you. A block draws the next thing card | 0 | 0 |
| C13 `files` | Files | Files, the first card and the folders. A block draws the folders | 1 | 1 |
| C14 `brand_kit` | Files | Files, Brand kit, and the logo in the first card. A block draws that folder | 1 | 1 |
| C15 `planner` | Home, Content planner | Posts in the menu, and the small card Posts. A block draws one row that opens that business's Posts | 0 | 0 |
| C16 `concepts` | Project | Project, a row after Your website. A block draws that row | 1 | 1 |
| C17 `review` | Home and You | Needs you, last, and You, Leave a review. A block draws one row that opens it | 1 | 0 |
| C18 `their_reviews` | You, Your pages | You, Your Google reviews. A block draws that row | 1 | 1 |
| C19 `meetings` | Home | The small card Our call, and Our call. A block draws the call card, as in 6c | 0 | 0 |
| C20 `approvals` | Home and Project | The next thing, Needs you and the Approve screen. Things you approved on Project. A block draws a row for each one waiting | 0 | 0 |
| C21 `notifications` | You | You, Alerts. A block draws one row that opens it | 2 | 1 |
| C22 `referral` | You | You, Refer someone. A block draws one row that opens it | 2 | 1 |
| C23 `site_changes` | Project | Project, Your website and Your requests. A block draws Your website | 1 | 1 |
| C24 `reorder` | You | You, Order more prints. A block draws one row that opens it | 2 | 1 |

### All businesses (W)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| W1 The greeting, or the one Rob typed, and its line | PortalApp:202 | The same place. What Rob typed still wins | 0 | 0 |
| W2 "3 things need you", the first one large | blocks:446 | The next thing, with that business's badge and color | 0 | 0 |
| W3 The rest as rows | blocks:451 | "2 more things", opens Needs you across every business | 1 | 0 |
| W4 Pay, for a business | blocks:424 | The Pay sheet for that business | 1 or 2 | 1 |
| W5 A form or ask, for a business | blocks:426 | Its screen over All businesses, and Back returns there | 1 or 2 | 1 |
| W6 An approval, for a business | blocks:428, lands on the wrong page when that page is built | The Approve screen over All businesses | 1 or 2 | 1 |
| W7 Done, on a task in the top card | blocks:447 | The task's screen, I did this | 2 or 3 | 1 |
| W8 A task's row, which opens the business | blocks:430 | The task's own screen, the same as the top card | 1 or 2 | 1 |
| W9 A call in the list, within a day | blocks:429 | Out of the list. The next thing from ten minutes before, with Join | 1 | 1 |
| W10 "You're all caught up." | blocks:432 | The caught up card, only when posts and the review ask are done too | 0 | 0 |
| W11 A business and "2 things for you" | blocks:483 | Your businesses, the same card | 1 | 1 |
| W12 "All set", on a business with nothing waiting | blocks:487 | The same card, "All caught up" | 0 | 0 |
| W13 Your next call, the soonest, with its badge | Home:185 | The business's own Home, and its own You, Book a call. On All businesses only the next thing, from ten minutes before, or a call card Rob saved there (decisions 30 and 87) | 1 | 0 |
| W14 Book a call | blocks:201 | The business's own You, Book a call, unless Rob saved the button or a call card on this page | 3 | 1 |
| W15 The call moving up when it is within a week | blocks:92 | Gone: the next thing rule does it from ten minutes before | 0 | 0 |

### The page a client's team opens, `/f/:token` (E)

SPEC.md does not change this page. It is not in the signed in app. Taps count from the link.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| E1 "This link isn't open" | share/SharePage:55 | The same | 0 | 0 |
| E2 "This form is full." | share/SharePage:57 | The same | 0 | 0 |
| E3 "That did not load." and Try again | share/SharePage:56 | The same | 1 | 1 |
| E4 The PIN, tries left, the lock, who to ask | share/SharePage:109 | The same | 0 | 0 |
| E5 Your name, the questions, the consent | share/SharePage:148 | The same | 0 | 0 |
| E6 Send to (the client's first name) | share/SharePage:182 | The same | 1 | 1 |
| E7 "Sent. Thank you.", Add another, I'm done | share/SharePage:60 | The same | 2 | 2 |
| E8 Who collects this and why, "Your answers stay on this device until you send them.", the PIN asked for again after a while, and what did not send | share/SharePage:59, 102, 174, 183 | The same | 0 | 0 |

### The planner's Home (N)

Today's taps start on the portal's Home and include Open on the Content planner card, which is a full page load.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| N1 Back to your portal | planner/parts:263 | Gone: the menu is always there | 1 | 2 |
| N2 The gear, Settings | pages/Planner.jsx:208 | You, Alerts | 2 | 2 |
| N3 The tabs Home, Review and Calendar | planner/parts:283 | One page, Posts. Review is its first button, the calendar is its last card | 1 | 2 |
| N4 The round +, Suggest an idea | planner/parts:299 | Posts, the button Suggest an idea | 2 | 2 |
| N5 "3 posts need your yes. About 1 minute." | planner/Home:24 | Posts, under the title, "3 posts need your yes." | 1 | 1 |
| N6 "You're all set for this week." | planner/Home:24 | Posts, "Nothing needs your yes right now." | 1 | 1 |
| N7 Review 3 posts | planner/Home:27 | Posts, first button. Also "Review 3 posts" on Home or in Needs you | 1 or 2 | 2 |
| N8 "Your month is on the way" | planner/Home:29 | Posts, under the title, when nothing is made yet | 1 | 1 |
| N9 Ready to post, three at most | planner/Home:31 | Posts, under the button, headed Approved, ready for you to post | 1 | 1 |
| N10 Post it | planner/Home:43 | The same row, opens the post | 2 | 2 |
| N11 This week, a day | planner/Home:52, goes to the calendar | Posts, This week, opens that day's post (decision 56) | 2 | 2 |
| N12 "Nothing on Oct 6 to Oct 12." | planner/Home:66 | Posts, under the week | 1 | 1 |
| N13 From Rob, his welcome | planner/Home:70 | Posts, last on the page, From Rob | 1 | 1 |

### The planner's calendar (O)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| O1 The month, Previous and Next | planner/Plan:23 | Posts, the calendar card, its arrows | 2 | 3 |
| O2 Other views: List, Month, Feed | planner/Calendar:62 | The calendar card, the three dots | 3 | 4 |
| O3 "3 need your yes", "3 approved" | planner/Calendar:64 | The calendar card, under Posts and Ads | 1 | 2 |
| O4 Posts and Ads, with counts | planner/Calendar:70 | The calendar card | 2 | 3 |
| O5 The list of posts | planner/Calendar:74 | The calendar card, List | 1 | 2 |
| O6 A post in the list | planner/Calendar:50 | The same row, opens the post's page | 2 | 3 |
| O7 A waiting post in the list, opens Review there | planner/Calendar:50 | The same row, then Review this post | 3 | 3 |
| O8 "This week", "Coming up", "Earlier this month" | planner/Calendar:74 | The rows say their day. Only Earlier this month stays, last (decision 57) | 1 | 2 |
| O9 The month grid and a day's dots | planner/Plan:34 | The calendar card, Month | 3 | 4 |
| O10 A day with two or more posts, its rows | planner/Plan:60 | The same, under the month | 4 | 5 |
| O11 Feed, "How your profile will look." | planner/Plan:70 | The calendar card, Feed, the line above it | 3 | 4 |
| O12 "Nothing planned yet this month" | planner/Calendar:71 | The calendar card, Posts | 1 | 2 |
| O13 "No ads this month" | planner/Calendar:71 | The calendar card, Ads | 2 | 3 |

### A post's page (G)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| G1 The small picture, the title, the day and time | planner/PostPage:175 | The same, top of the page (4d) | 2 | 2 |
| G2 See the whole post, the eye | planner/PostPage:182, a sheet | The same button, opens the post in place, and closes it | 3 | 3 |
| G3 First draft and New version, What changed | planner/PostPage:187 | A two way switch above the picture | 3 | 3 |
| G4 The picture, or many with arrows and swipe | planner/parts:117 | The same, with 44px arrows on a phone too | 2 | 2 |
| G5 Caption and hashtags, Copy | planner/PostPage:194 | The same card, one Copy for both | 3 | 3 |
| G6 From Rob, his note | planner/PostPage:204 | Above the picture, From Rob | 2 | 2 |
| G7 What you asked for | planner/PostPage:205 | Under the picture | 2 | 2 |
| G8 "I am working on this one." and the other settled lines | planner/PostPage:207 | The line at the foot, in the drawn words | 2 | 2 |
| G9 Post it in 4 taps, 1: Save the picture, or "Save the 4 pictures" one by one with Try again on one that failed | planner/PostPage:64 | The same card, first step | 3 | 3 |
| G10 Press and hold to save, Open the file instead | planner/PostPage:37 | The same small sheet, when the phone cannot save by itself | 4 | 4 |
| G11 "Saving is off for this one. Ask me for the file." | planner/PostPage:107 | The first step's own line | 2 | 2 |
| G12 2: Copy the caption | planner/PostPage:87 | The same card, second step | 4 | 4 |
| G13 3: Open Instagram | planner/PostPage:114 | The same card, third step | 5 | 5 |
| G14 4: Tell Rob it's up | planner/PostPage:88 | The same card, "Tell me it's up" | 6 | 6 |
| G15 "Rob made it · You approved it · Goes up Oct 6" | planner/PostPage:129 | The line at the foot, "I made it. You said yes. You post it Wed, Dec 30." | 2 | 2 |
| G16 Approve and Ask for a change on a waiting post's page | planner/PostPage:214 | Review this post, then the same two in Review | 4 | 3 |
| G17 "That one is not waiting on you any more." | pages/Planner.jsx:213 | Only when the post is gone. A post in another month now opens | 1 | 1 |
| G18 An ad: its name, where it stands, the picture, what it says, who sees it | planner/Ads:16 | The ad's page, from the calendar card, Ads | 3 | 4 |
| G19 An ad's results, or "Results show here once it has run a few days." | planner/Ads:34 | The ad's page, under what it says | 3 | 4 |
| G20 An ad's budget, when Rob shows it | planner/Ads:36 | The ad's page, last | 3 | 4 |

### Reviewing posts (J)

"2" in the new column is Posts then Review, or Home's list then Review 3 posts. It is one less when posts are the next thing.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| J1 "1 of 3", the segments, close | planner/Review:203 | The title and the segments (4b). Back in place of the X | 2 | 2 |
| J2 From Rob, his note on this post | planner/Review:258 | Above the post, From Rob | 2 | 2 |
| J3 The post as it will look | planner/Review:76 | The same, with the business name where the sample has a handle | 2 | 2 |
| J4 Approve | planner/Review:266 | The bottom bar, filled | 3 | 3 |
| J5 Ask for a change: four reasons, a line, Send to Rob | planner/Review:29 | The bottom bar, then What should change? (4c) | 5 | 5 |
| J6 "Pick a reason or write a line and I will redo it." | planner/Review:36 | The button waits for a reason or a line, so the words are its hint | 3 | 4 |
| J7 What did not go through, Try again | planner/Review:260 | The same, above the bar. What they typed stays | 4 | 4 |
| J8 Approved: how it goes out, and when | planner/Review:127 | The approved state, in place (`state-post-approved`) | 3 | 3 |
| J9 "I'll remind you when it's time" | planner/Review:135 | The approved state, "You post it on its day. I'll remind you.", the reminder only when alerts are on (decision 125) | 3 | 3 |
| J10 Caption, Copy | planner/Review:138 | The approved state | 4 | 4 |
| J11 Hashtags, Copy | planner/Review:144 | The approved state, a box under Caption | 4 | 4 |
| J12 Save, or Save 5 | planner/Review:150 | The approved state's bottom bar | 4 | 4 |
| J13 Next post, 2 left, or Done | planner/Review:153 | The same bar, filled | 4 | 4 |
| J14 "Sent. I will redo it." and straight on | planner/Review:198 | The sent back state, with what they asked for and Next post (`state-post-sent-back`) | 5 | 5 |
| J15 "Nothing to review", See the calendar | planner/Review:210 | Back on Posts, "Nothing needs your yes right now.", the calendar on the same page | 1 | 2 |
| J16 "All caught up", "2 approved, 1 change asked." | planner/Review:220 | The Done screen, "That's all of them." and what happens to each | 5 | 5 |
| J17 Going out this week, after the last one | planner/Review:236 | Posts, This week | 1 | 5 |
| J18 Back to home | planner/Review:240 | The Done screen, Back to Home | 6 | 6 |

### Ideas and the planner's settings (U)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| U1 Your ideas: each one, its four steps, my answer | planner/Ideas:92 | Posts, the row Your ideas (`state-your-ideas`) | 2 | 3 |
| U2 "No ideas yet" | planner/Ideas:116 | The same screen, with the button Suggest an idea. It no longer says to tap the + | 2 | 3 |
| U3 Your idea: the box | planner/Ideas:61 | The same sheet (4e), from Posts | 2 | 2 |
| U4 Post or Video | planner/Ideas:78 | The same sheet | 3 | 3 |
| U5 Add photos, three at most | planner/Ideas:73 | The same sheet, under Post and Video | 3 | 3 |
| U6 Send your idea to Rob, an icon | planner/Ideas:59 | The same sheet, the button Send to Rob | 3 | 3 |
| U7 Turn on alerts, Turn off on this device | planner/Alerts:86 | You, Alerts, Pings on this phone | 3 | 3 |
| U8 New posts to review | planner/Alerts:91 | You, Alerts, "There are posts to review" | 3 | 3 |
| U9 A post is due today, 9:00 AM | planner/Alerts:92 | You, Alerts, "A post goes up today" | 3 | 3 |
| U10 I answer one of your ideas | planner/Alerts:93 | You, Alerts, the same words | 3 | 3 |
| U11 Add to Home Screen, in that sheet | planner/Alerts:100 | You, Settings, Add to your Home Screen | 3 | 2, words only |
| U12 Your ideas, in that sheet | planner/Alerts:101 | Posts, Your ideas | 2 | 3 |
| U13 Text Rob | planner/Alerts:102 | Message Rob, Text me | 2 | 3 |
| U14 Settings, in that sheet | planner/Alerts:104 | You, Settings | 2 | 3 |
| U15 The planner's loading shape | planner/parts:312 | Posts' own shape inside the frame | 1 | 1 |
| U16 "The planner did not load", Try again | planner/parts:333 | "I couldn't load this page", Try again, the menu still there | 2 | 2 |
| U17 "The picture did not load", "Video coming soon", "Picture coming" | planner/parts:71 | The same, in the picture's place | 2 | 2 |
| U18 "This link is not active" and Rob's email | pages/Planner.jsx:187 | Only on the old page of a planner with no portal. In the portal, Posts is not in the menu | 0 | 1 |

### Tips (I)

Today every block can show its own. In the new design one shows, and hiding it writes to this device only, as today.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| I1 Hide this tip, the X | Tip:47 | The same, on the one tip | 1 | 1 |
| I2 The welcome tip | Tip:53 | Hidden while the walkthrough is on Home, then first in line until they have finished it or hidden it | 0 | 0 |
| I3 The tip above a form | blocks:104 | Above the closed form row, never once they have sent it | 0 | 0 |
| I4 The tip above the team link | blocks:308 | Inside the open form block, never once the link was copied or texted | 1 | 0 |
| I5 The tip above an ask | AskCard:61 | On the ask's screen | 1 or 2 | 0 |
| I6 The tip above tasks | blocks:104 | Above the tasks block, or above Your tasks in Needs you, never once they ticked one | 0 or 1 | 0 |
| I7 The tip above steps | blocks:104 | Above the steps, as in 6c, never once they opened one | 0 | 0 |
| I8 The tip about calls | blocks:104 | On Our call, or above the call card on a built page | 0 or 1 | 0 |
| I9 The tip about paying | blocks:104 | On Money, or above the owed card on a built page, never once they paid | 0 or 1 | 0 |
| I10 The tip about files | blocks:104 | On Files, or above the folders on a built page | 0 or 1 | 0 |
| I11 A tip in Rob's own words, on any block | portalBlocks.js, `tip` | Above that block, in the same line of one | 0 | 0 |

### What the app can send: the portal door (V)

Every action the server takes from the app, and the control that sends it.

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| V1 `approve`, approved | Project, Approve | The Approve screen, Approve, Yes | 3 or 4 | 3 |
| V2 `approve`, changes | The change sheet | The Approve screen, Ask for a change, Send changes | 3 or 4 | 3 |
| V3 `site_change` | The change sheet, Website | Project, Your website, Request a change, Send changes | 3 | 2 |
| V4 `message` | The Message Rob sheet, Send | The same | 2 | 2 |
| V5 `call_request` | The book sheet, Ask for this time | Our call, Ask for this time | 5 | 3 |
| V6 `review` | The review ask, and You's own form | The one Leave a review screen, Send my review | 3 or 4 | 2 |
| V7 `reorder` | You, Order, Yes, send it | You, Order more prints, one plus, the button, Yes, send it | 5 | 3 |
| V8 `push_on` | You, Pings from Rob | You, Alerts, Pings on this phone, and the one ask on the first Done screen | 3 | 2 |
| V9 `push_off` | You, Pings from Rob | You, Alerts, Pings on this phone | 3 | 2 |
| V10 `task_done` | Home's list, a tasks block, All businesses | A task's screen, I did this, and the box in Your tasks | 2 or 3 | 1 |
| V11 `task_add` | The Add a task sheet | The same sheet, Add task | 3 | 2 on a built page, no way with one business |
| V12 `form_get` | Reads when Home, Project or a form opens | The same reads, asked for once a visit and shared | 0 | 0 |
| V13 `form_save` | Every form and ask, as they type | The same | 1 or 2 | 0 |
| V14 `form_submit` | Send to Rob, Send changes | The same buttons | 2 or 3 | 1 |
| V15 `form_reply` | Project, Send my answer | The same, Project, Your requests | 2 | 2 |
| V16 `share_toggle` | A form block, Team link on | Inside the open form block | 2 | 1 |
| V17 `share_pin_new` | A form block, New PIN, Make a new PIN | Inside the open form block | 3 | 2 |
| V18 `share_view_pin` | Read when a form block with a team link draws | Read when that form block is opened | 1 | 0 |
| V19 `tap` | No control sends it. The CRM still reads old ones | No control. The door keeps it | 0, no control | 0, no control |
| V20 `pin` | No control sends it | No control. The door keeps it | 0, no control | 0, no control |
| V21 the read `view=times` | The book sheet, when it opens | Our call, when Ask for a time opens | 3 | 1 |
| V22 the read `view=tasks` | Home, when it opens | The same read, for Needs you | 0 | 0 |
| V23 the read `GET /api/portal`, and the same with `?biz=` | Every screen, up to seven times on a page Rob built | The same read, asked for once a visit and shared (SPEC 8) | 0 | 0 |

### What the app can send: the code door and the planner's door (Z)

| What it is | Where it lives now | Where it lives in the new design | Taps, new | Taps, today |
|---|---|---|---|---|
| Z1 `me` | Asked on every open, alone, first | Asked on every open, beside the portal's read. Nothing private draws before it answers | 0 | 0 |
| Z2 `token` | A setup link, before the code | The same | 0 | 0 |
| Z3 `set` | Set your code, Save my code | The same | 2 | 2 |
| Z4 `signin` | Sign in | The same | 1 | 1 |
| Z5 `signout` | You, Settings, and a form not on this account | The same three places | 2 | 2 |
| Z6 `share_open` | The team page, when it opens | The same | 0 | 0 |
| Z7 `share_pin` | The team page, at the fourth digit | The same | 0 | 0 |
| Z8 `share_submit` | The team page, its Send button | The same | 1 | 1 |
| Z9 planner `approve` | Review and a post's page, Approve | Review only, Approve | 2 or 3 | 3 |
| Z10 planner `request-change` | Review and a post's page | Review only, What should change?, Send to Rob | 4 or 5 | 5 |
| Z11 planner `posted` | A post's page, Tell Rob it's up | The same card, Tell me it's up | 3, or 6 after the other three steps | 3, or 6 after the other three steps |
| Z12 planner `suggest` | The idea sheet, its icon | The idea sheet, Send to Rob | 3 | 3 |
| Z13 planner `push_on` | The gear's sheet | You, Alerts, through the portal door, so the device stays on the account | 3 | 3 |
| Z14 planner `push_off` | The gear's sheet | You, Alerts, through the portal door | 3 | 3 |
| Z15 planner `alerts` | The gear's sheet, three switches | You, Alerts, three switches, to the planner door with that business | 3 | 3 |
| Z16 the read `GET /api/planner?month=` | The planner, one month at a time | Posts, with that business (`biz`). Two months when the week crosses into the next one | 1 | 1 |
| Z17 the read `GET /api/push-key` | You and the gear's sheet, when alerts are turned on | You, Alerts, and the one ask on the first Done screen | 3 | 2 |

## Facts the design shows that the server does not send

Nothing here is invented. Each says what is drawn instead.

### Not stored anywhere: left out

| The design shows | Drawn instead |
|---|---|
| Why an approval matters, what follows it, whether it is final ("Check the name and number. Once you say yes, I print them.", "Then I print it", "Approved. I print it next.") | No reason line. Every approval confirms, as today. After it: "Approved. I'll take it from here." |
| The day a file was added, and its type ("Added Dec 22", "PNG and SVG") | The file's name and its folder. The card is "Your files", not Newest (decision 39) |
| A folder named Social posts | The folders that exist: Brand, Web, Print, Source Files, then Brand kit and Documents |
| The client's Instagram name on a post | The business name |
| A stored note for Zelle, "(short name) invoice" | Today's: the short business name and "invoice" or "deposit" |
| The day a planned idea goes out, and my answer to it ("Yes. It's in the plan for Sat, Jan 9.") | "It's in the plan." An answer shows only when I said no, as today |
| Site Care in the paid list ("Site Care, December") | Left out. The Paid card holds project payments only |
| "I finished your logo files." in Latest from me | Left out. A file has no finished day. The other lines come from real dates |
| The sent day behind "ties by the order they were sent", for tasks and approvals without one | A tie keeps the order the record has. Forms, invoices and approvals use their sent day |
| Typed words under What happens next | The next stage's own line: Rob's, else the plain default |
| What is going on in each business, "Website: Build", on its card | What Rob typed as that business's status. With none, the line is left out |
| A due day on a task they added themselves | Left out unless Rob set one |
| Which verb fits a task ("Text me the photos") | "Open the link" or "Message Rob about this" (decisions 23 and 145) |
| "I got round 1 of your changes" as a round number before any round was used | The status line without a number |
| Latest from me on All businesses | Not drawn there. The design does not draw it either |
| That a card payment went through, while the Pay sheet is open | Stripe opens outside the app and the payment is known only on a later read (decision 65) |

### Stored, not sent: one field each would fix it

| The design shows | Field on the server | Until it is sent |
|---|---|---|
| Which tasks on All businesses they gave themselves, so the count leaves them out (decision 22) | `addedBy` on the task, in `needsOf` (portalAccount.js:75). `view=tasks` already sends it | Their own task counts as one thing there |
| Whether Rob ever saved the All businesses page (decision 30) | One flag beside `main` in `accountRead`. Today a page he never saved comes as `defaultMain()` with nothing to say so | A layout equal to `defaultMain()` counts as never saved |
| The day a payment was made ("Dec 15"), newest first | `paidAt` on the invoice line | The name and the amount, in due order |
| The day a document was added | `addedAt` on the document | The name alone |
| "I put 3 new posts up for you to look at. Dec 27" | `reviewAt` on the post | Left out of Latest from me |
| Why, on a task ("To finish your Services page") | Not sent. `note` on the task is Rob's own ("they are slow to pay"): the box never says they can read it, and Portal tasks hands them a task that already has one. A reason needs words Rob knows they read, which nothing stored can tell apart today | The due day, else nothing |
| Things you approved from longer ago, and when | The approval's answer day. Today they go after seven days, and all of them go once nothing is waiting | What is sent, with its day |
| "6 of 12 answered" on a closed form row of a built page | The count is worked out for the form's own read | The form's own read, never the flat 50 percent the built read sends |

### True only sometimes: said only then

| The design shows | When it can be said |
|---|---|
| "Round 1 of 2" | In the revisions stage, and only when the project has a number of rounds |
| "Payment 3 of 6", "That's 3 of 6. The next one is $X on (its day)." | When there is a payment plan. After the last payment the plan is gone, so say "Paid. Thank you," and their first name |
| "Renews on the 15th." | When the plan has a bill day. With a next bill date the server says "Renews 2027-01-15", so turn the day into words. With neither it says "the 1st", which nobody set, so leave the line out |
| "The rest is due before launch." | While a project is still going and something is left. The server's words carry the amount: "$X left, due before launch." |
| "I'll remind you when it's time" | When this account has a device with alerts on and "A post goes up today" is on for that business |
| "Your website files unlock after the last payment." | While files are locked. The server's words are "Your files" |
| Your answers | Forms sent in the last 14 days. Older ones are not sent |
| Colors, fonts and the logo | After a delivered brand project |

### Needs a new count

| The design shows | What is counted today |
|---|---|
| "Review 3 posts", the count on Posts, "3 posts need your yes." | `needYou` is this week only and counts ads. It has to be every post waiting, any month, by the rule in `reviewQueue` |
| "5 things need you.", and "2 things for you" on a business | `needsCount` and `sortNeeds` leave out posts and the review ask, and count a call within a day. Each has to be the length of the one Needs you list (decisions 5 to 7) |
| "3 going out, This week" | `posts` counts every status. It has to be approved posts dated this week |
| Ready to post and This week across a month's end | The planner's read is one month. Dec 28 to Jan 3 needs both |

## Old links

Signed out, every kept path opens after the code. "The code" is Sign in, or Set your code from a setup link.

| Old link | Signed in | Signed out |
|---|---|---|
| `/` | `/` | The code, then `/` |
| `/project`, `/money`, `/files`, `/you` | The same path. On a page Rob built, the first three open his first tab, as today | The code, then the same |
| `/t/:tab` | The same path | The code, then the same |
| `/forms/:id` | The form, over Home. An ask opens its own screen | The code, then the same |
| `/tasks` | `/needs` | The code, then `/needs` |
| `/b/:biz` | That business's Home | The code, then the same |
| `/b/:biz/project`, `/money`, `/files`, `/you`, `/t/:tab`, `/forms/:id` | The same path | The code, then the same |
| `/b/:biz/tasks` | `/b/:biz/needs` | The code, then `/b/:biz/needs` |
| `/settings` | `/settings` | The code, then Home: SPEC 2 does not add it to `safeNext` |
| `/posts`, `/planner` and every form of them, on an account with All businesses | The same screen under `/b/<home id>` (decision 67) | The code, then the same |
| `/posts`, `/planner` and every form of them, when Posts is not there | `/` (decision 68) | The code, then `/` |
| `/planner`, `/planner?tab=home` | `/posts` | The code, then `/posts` |
| `/planner?tab=calendar`, `?tab=plan`, `?tab=posts`, `?day=<date>` | `/posts`, on that date's month | The code, then `/posts` |
| `/planner?tab=ads`, `?seg=ads` | `/posts` with Ads picked | The code, then `/posts` |
| `/planner?review=1` | `/posts/review`, or `/posts` when nothing waits any more | The code, then the same |
| `/planner?review=1&at=<id>` | `/posts/review`, starting at that post | The code, then `/posts/review`, from the first |
| `/planner?post=<24 hex id>` | `/posts/<id>` | The code, then `/posts/<id>` |
| `/planner?post=` with anything else | `/posts` | The code, then `/posts` |
| `/planner?tab=ideas`, `?ideas=1` | `/posts/ideas` | The code, then `/posts/ideas` |
| `/planner?from=portal` | `/posts`, the rest dropped | The code, then `/posts` |
| `/planner` and all its forms, for a planner with no portal | The old page, as today | The code, then the old page |
| `/planner/:token` | `/posts`, or `/planner` with no portal | The code, then `/posts`, or `/planner` with no portal |
| `/planner/:token` of a linked business | "This link expired." Its posts open through the account, at `/b/<its id>/posts` (decision 78) | The same |
| `/planner/:token` or `/c/:token` of another client | That client's code screen, as today | The same |
| `/c/:token` | `/` | Set your code or Sign in, then `/` |
| `/c/:token?next=<path>` | The path, when `safeNext` knows it, else `/` | The code, then the same |
| `/f/:token` | The team's page, as today | The team's page, as today |
| `/c/...` and `/planner/...` on the public site or the CRM's host | Sent to the same path on the app's host, as today | The same |
| Anything else | `/` | The code, then `/` |
| `/preview/portal/:id` and its tabs (Rob, on the CRM) | The same | The CRM's sign in |
| `/preview/planner/:id` (Rob, on the CRM) | The portal preview, open on Posts. The old page for a planner with no portal | The CRM's sign in |
| `/preview/forms/:id` (Rob, on the CRM) | The same | The CRM's sign in |

Pushes already on a phone use `/planner?review=1`, `/planner?post=`, `/planner?tab=ideas`, `/`, `/project`, `/forms/:id` and `/b/:biz`, so they land by the rows above. New ones use the Posts paths, under `/b/:biz` for a linked business.

What a push does today that a builder has to know:

- A planner push carries no business and looks for devices on that business's own record (plannerPush.js:35, 36), so a linked business reaches nobody. SPEC 2 fixes these.
- "Several posts today" opens `/planner` and "Rob answered your idea" opens `/planner?tab=ideas`: they become `/posts` and `/posts/ideas`.
- The sender itself already goes to the home lead's devices (`clientSubs`, notify.js:40). It is the check before it (`devicesOf`) that stops a planner push.
- Two more gaps for a linked business that SPEC.md does not name. clientPush.js checks `pushDevices` on the business's own record, which is never set, so its payments, approvals and files push nobody. "Rob has a question" (api/_lib/forms.js:257) opens `/project` and "A form is due tomorrow" (api/_lib/forms.js:313) opens `/`: both reach the phone but open the account's own page, not that business.
- A tap loads the page afresh in the window that is open (`navigate`, public/sw.js), so words not yet saved have to be saved as the page hides. The welcome never plays there (SPEC 8).
- When the phone swaps its push address, public/sw.js tells only the CRM's door, so a client's device goes quiet until alerts are turned on again.
