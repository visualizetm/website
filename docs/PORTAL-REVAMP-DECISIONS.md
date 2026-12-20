# Portal revamp 2: the dark dashboard look with a business switcher (decisions)

The job: restyle and restructure the client app's look and navigation (a business switcher at the top left, a new side menu, a
page frame, Home as a card grid, Project, Money and Files as cards). No new data, doors, writes, functions, rewrites or env vars.
Each call below was made by the job's decision rules: behaviour beats the mockup, less code wins, the plainer option when the
mockup is silent.

## Decisions

1. **The mockup folder is missing.** `docs/portal-revamp/` (Revamp-Computer.dc.html, Revamp-Phone.dc.html, the png) is not in the
   repository or on main at e1faa3d. The build follows the prompt's written spec alone.
2. **No new surface steps.** The tokens already hold one gray scale of four layers (ground #080808, surface-1, surface-2,
   surface-3). The dashboard reads them as page, card, raised inside a card, and the step above. Nothing new is added to
   src/ui/tokens.js, so the hex count cannot rise.
3. **The accent** is `--pa-accent`: the business colour, else Visualize red (the decision rule for a business with no colour).
4. **The side menu's width snaps** between 264 and the 72px rail: polish rule 3 allows motion on opacity and transform only, so
   the old width and padding transition is gone. Colour changes on hover stay (nothing moves).
5. **100svh, never 100vh**: the root's min height, the side menu's height and the dialog's max height read svh or dvh.
6. **Button labels never wrap**: `white-space: nowrap` on every portal button and its label, which ellipsizes rather than wraps
   when a phone is narrower than a label. On a phone a wrapped button group stretches each button to fill its row.
7. **Empty states are one line**: `TabEmpty` (Project, Money, Files) draws the icon tile and the empty title as its one line
   (`EmptyLine`); the old second sentence is dropped. The kit's EmptyState stays on Tasks and the expired card.
8. **Slashed zeros** on every number, code and amount the portal draws (`.pa-num`, the PIN, the hex of a swatch, the Collected
   count, a feed date, a count, the big money).
9. **A testimonial's opening mark hangs** outside its text column (`.pa-quote-text`, a padding the width of the mark and a
   matching negative indent, so the clamp never clips it).

## Milestone 4: Project, Money and Files

10. **A project on its last stage counts as finished**: every segment reads done and the count says m of m.
11. **Project keeps its "Where we are" title**; the project's name and line sit inside the card at 15/600, so the projects
    block (which reuses `StageProgress`) never draws the name twice.
12. **A stage chip shows its state by shape** (a check, a filled dot in the accent, an empty ring); the state word is a
    screen reader span, so the chips stay short. `data-stage`, `aria-current="step"` and the stage panel are kept.
13. **Revisions use the segmented bar**, one segment per round, at 12 rounds or fewer; above that the kit's bar stays.
14. **A done chip's dot and a ticked box are white**, not the brand, since a pale brand would hide the check.
15. **Due now shows the pay card's invoice**; "Nothing due right now" only when no sent invoice is open.
16. **The Payments filter (All, Paid, Due) shows only when both kinds exist**, the same rule as the Files filter.
17. **A payment row shows only what it carries**: the due day on an open row ("Due Mon, Dec 21", "Past due since ...").
    A paid row has no date or method line, because the read carries no paid date and no method; nothing is invented.
18. **The payment plan's dots became the segmented bar** with "n of m paid. $X next, due Thu, Oct 15."
19. **"Keep it running once we launch."** became "Keep it running after launch." (I, never we).
20. **Files filter categories** are her folder names (same names merge), Brand kit and Documents; the Drive row shows under
    All only. Hidden when one category or none.
21. **A file row's one button** is Open (View for an image), Copy for a colour, Save for the logo ("Save your logo"); a font
    has none. Soon (dimmed, disabled, "not ready yet") covers a locked file and an unlocked file with no link yet.
22. **The locked line's Pay follows `usePrimary`**, so a screen still has one filled button.
23. **Filters wrap to a second line** instead of scrolling sideways (rule: nothing scrolls sideways); at 320 the Files
    filter can take three lines.

## Milestone 2: the switcher and the side menu

24. **Phones fetch the Main read too** whenever the account has a Main portal and it is not loaded yet, so the phone's
    switcher can list the businesses and their counts. It is the same door read a computer already made; no new door.
25. **Settings and Sign out leave the side menu**; both are on the You screen already.
26. **The alerts bell opens You**, where her alert settings live (no notifications screen exists to open).
27. **Pages always list in the side menu**, even with one tab. On /you only You is current; on a form or /tasks Home is
    current, so there is exactly one `aria-current`.
28. **One business with no look** takes its tile from the client's own name, logo and colour, as `ClientMark` does.
29. **The rail tile's initials are drawn by CSS** (`data-initials`), so the rail button's name is its aria-label and title.
30. **The switcher menu is the kit Popover without its trap**, with its own focus handling: arrow keys, Home, End, Escape
    caught on window in the capture phase (never also a Back), Tab closes it with focus back on the button.
31. **On Home's first load the skeleton stands in for the head**; an expired or failed state titles the page "Home".
32. **Side menu padding is 12px** so "All businesses" fits at 17/600; longer names end in an ellipsis.
33. **No shadows on dark**: Message Rob's red glow is gone in the side menu and the switcher menu has none.
34. **The rail's count badge** reads `--v-text-xs` bold, never 11px.
35. **The search box is left out of the side menu** (decision rule); a follow up if Rob wants one.
36. **The Needs you rows in the side menu show only with two or more shown businesses**; with one business the hero card
    on Home already says it.

## Milestone 3: the page frame and the Home grid

37. **No per block Stagger in the grid**: the screen fades as one piece through PortalApp's Reveal (polish rule: a fading
    group fades its container).
38. **On a computer the grid packs dense** (`grid-auto-flow: row dense`) so Main's next call sits beside Needs you above the
    businesses with no holes; the reading and focus order stay Rob's order.
39. **Cards keep their own height**, top aligned; stretched rows left empty slabs beside long forms.
40. **Spans come from `blockSpan`** (src/lib/portalApp.js): heading, text, divider and businesses 3; needs, form, picture,
    the review and approvals 2; everything else 1, and a type the grid does not know 1. Asks, the forms card, quick and
    the feed are 1, so a review ask (2) and one ask fill a row. `blockColumn` stays exported for the builder's columns.
41. **The review ask and asks draw in their own grid row above the layout**, since they are siblings of Blocks.
42. **The call card keeps the date and time as one big line** ("Wed, Dec 23 at 7:30 PM"); Join reads "Join with Google
    Meet" or "Join with Zoom", else "Join"; Book a call reads "Ask for a time".
43. **One primary per screen on Home**: Send review is filled only when nothing above it owns the primary.
44. **The hero's heading is the count sentence**; with Rob's own card title, that title is the small heading.
45. **The brand filled hero** uses white text and a white button with ink text; the second button is a white outline.
46. **Urgency in words**: "Due Sun, Dec 20", "Past due since ..."; meta joins with " · " since a date carries a comma.
47. **One line empty states** on Home: Needs caught up, From Rob, and Your list ("All done." or "Nothing on your list.").
48. **The money card is "Money"**: paid big with "paid of $X"; its button is "Pay" (the hero keeps "Pay $x").
49. **Your list shows five open tasks** and "n left"; the arrow opens the full list.
50. **The project card shows the current stage**, then "Step n of m · project name", over the segmented bar.
51. **A business card** is its tile and arrow on top, then name, status line and the needs pill; the status line is kept.
52. **BizHead is gone**; the frame's page head carries the greeting and the line.
