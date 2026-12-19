# Preview exact: progress

- 11:36 Started. Read the preview, the door, the blocks, the Project tab and the Main read.
- 11:39 Contracts in docs/PREVIEW-EXACT-DECISIONS.md; copy and src/clientapp/previewApi.js written; agents A (frame), B (inert),
  C (blocks and Main), D (tests) launched on disjoint files, E to review.
- 11:42 Lead's server half done: `part=forms|form|times` on the admin client-app GET (portalPreviewPart, the door's own
  functions, no stamp, no limiter); steps `lines` in portalBlocks and its mirror (160 each, aligned); projects carry
  `stageId` and `stages` (projectStagesOf, mirrored in src/shared/portalModules.js); Main's form needs carry `ask`, `answered`,
  `total`; `account.review` from the first delivered business. client-app-test 96 of 96 (5 new), portal-blocks-test 159 of 159
  (3 new), portal-test 379 of 379.
- 11:58 Agents A (frame), B (inert) and C (blocks, Main, builder step lines) done; lint clean on all of src/clientapp.
- 12:07 Side build: sharon-walk 75 of 75 after Main's review ask went secondary; client-app-ui-test 136 and portal-desk-test
  163 after the iframe's max-width fix; portal-builder-ui-test 140. Waiting on D's parity test and guard proof.
- 12:12 Agent D's parity test found four gaps: the admin warm-up writing on preview pages, no /tasks preview route, the team
  card's link drawn as a button, and the Steps card's gap set by sheet order. All four fixed (decisions 8 to 11).
- 12:20 preview-parity-test 9 of 9 portal x device, 388 checks, 0 writes, pixels at most 0.10% apart.
- 12:24 M1 to M4 committed (38a140e, b27e4f8, ee5b218, 1921ea3) and pushed to main. The milestones are split by file, so M2
  carries portal-public.js whole (its Main half belongs to M3); each was not built on its own.
- 12:27 Gate: lint clean, build clean, portal-test 379 of 379, forms-test 195 of 195, portal-asks-guard-proof 6 of 6 caught,
  security-test 1317 passed and 3 failed (the three Calendly checks that fail on main before this job). Preship and the parity
  guard proof running.
- 12:39 preview-parity-guard-proof: baseline passing, all 4 cuts caught. On the final build: parity 9 of 9 (388 checks),
  client-app-ui-test 136, portal-builder-ui-test 140, portal-desk-test 163, sharon-walk 75. Preship rerun with PW_CHROME (the
  first run could not find the browser).
- 13:02 Preship (with PW_CHROME) hit its 28 minute timeout inside layout-audit; before that it found the frame's sticky bar as
  an overlay at 390 on the two preview screens. The bar no longer sticks; AUDIT_ONLY=marketing at 390 and 1280: both screens ok.
- 13:12 Over the 90 minute budget: the full preship, its gesture, chrome, empty and docs audits, were not rerun to the end.
- 13:22 Preview frame fix pushed (5b127b1); production headers confirmed with curl (preview SAMEORIGIN and 'self', / DENY and 'none').
- 13:41 Preship rerun, PARTIAL and stopped: each check detached with its own 10 minute limit, one at a time. layout-audit at 320
  ran twice before this: 262 views, no failures, then cut at 10 minutes (exit 124), and a second try at 13:28 reached 256 views,
  no failures, before its 10 minute cut. The next try and the other widths (390, 430, 768, 1280), gesture-test, chrome-audit,
  empty-audit, docs-editor-audit and docs-flow-audit did not run: the queue was stopped for the inline forms job, whose milestone
  5 runs the full gate on its final code. No result here stands for those checks.
