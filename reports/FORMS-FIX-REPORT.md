# Forms link fix: report

1. Commits (2026-12-15, branch claude/enable-maintenance-page-oDW2r): 487a690 21:11 M1, 3237cfb 21:20 M2+M3, 71601ce 21:23 M4, 28d8fbb 21:26 M5 code, 3d2fdc9 21:34 M5 docs; then this report; main fast-forwarded from 96f57e1 to the report's commit and pushed.
2. M1: scripts/forms-link-test.mjs reproduced all three faults with fixtures (26 failing checks on the old build, each one of the three).
3. M2: the form path survives sign in, a 401 and Sign out from a form (src/clientapp/nextPath.js, an allowlist of paths, never a URL, read once).
4. M3: the client's own closed form is 409 and still says closed; any other 404 says "This form is not on this account." with Back to Home and Not you? Sign out.
5. M4: a client with no code is sent their setup link plus ?next=/forms/:id, which sets the code and opens the form (option 1).
6. M5: Text it's stamp now leaves inside the tap with keepalive; Back on a deep link asserted; 10 guard cuts; docs and CLAUDE.md.
7. Shots: reports/forms-shots/forms-{wrong-account,closed,send-no-code}-{390,1280}.png.
8. Checklist: wrong account screen PASS; path through sign in PASS; through a 401 PASS; no code gets in PASS; allowlist (full URL, //host, .., query, off app) PASS; Back PASS; stamp PASS; live data untouched PASS.
9. Gates: forms-link 55, forms-link-lib 51, forms 105, forms-ui 100, forms-guard-proof 29 of 29, client-app-ui 112, client-app 91, portal 289, portal-app 84, security 1306, back 245, routing 164, hex 78, lint; a11y forms screens 390/768/1280: 0 violations; preship PASSED (layout 703 views, scene, gesture 21, chrome 198, empty 24, docs audits).
10. Item 3: option 1. The Send sheet shows the setup link with the form and "{First name} has not set a code yet, so this link sets it first, then opens the form."; with no app link at all it says to tap Generate link on Portal.
11. Text it on iPhone: it stamps on the tap (an sms: link's click), never on Messages sending. Two weak spots could hold the stamp once Messages took the screen: it waited behind a save, and had no keepalive. Both fixed. Not tried on a real iPhone (none here).
12. Copy never stamps sent, by the links rule; if Rob used Copy the form stays a draft, which the client reads as not on this account.
13. Deviations: M2 and M3 share one commit; the sheet line names the client instead of "She" (no pronoun assumed); a draft stays the same 404 (forms-test's "a draft form is not readable" kept), so the card's copy covers a draft link too.
14. Also fixed: the closed card's Back to Home was an empty, unlabelled button (EmptyState got an element, not { label, onClick }).
15. Not fixed: a copied link to a draft form is a dead end. Repro: New form, Send, tap Copy, paste to a client; the client sees not on this account and the form stays Not sent.
16. Not fixed: the screen cannot tell a draft link from another client's form (the door keeps them the same 404 on purpose).
17. Rob's phone checks: (a) signed in as Abyssinia, open the Legacy Therapy form link: not on this account, Not you? Sign out, then sign in as Legacy: the form opens.
18. (b) Signed out, tap a form link as a client with a code: Sign in, then the form, not Home.
19. (c) As a client with no code, open the setup link from a form's Send sheet: Set your code, then the form.
20. Next step: do check (a) on Rob's iPhone with the real Legacy Therapy link, then text it once from the Send sheet and confirm the form turns Sent.
