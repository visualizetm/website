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
