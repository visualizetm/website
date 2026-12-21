# Sticky notes: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 0. Portal revamp follow ups | done; feel e1faa3d vs main identical on 350 common rows (68 gaps each) | a2e25a7 |
| 1. Data, route, rewrite, backup, stickiesApi, tokens | done | 5bb431c |
| 2. Composer and Stickies page (agent A) | done | 5ed165f |
| 3. Record, Calendar and Home hooks (agent B) | done | 3efb0fe |
| 4. Tests, guard proof, audit screens, CLAUDE.md (agent C), reviewer pass | done | 37f360b, ad6eb90 |
| 5. The gate and docs | done; Stickies feel gaps fixed (decision 43) | 75e97c8, ac8a11b |

## Where things live

- Route: `api/_routes/stickies.js` (admin only through route(), `?r=stickies`, one rewrite `/api/admin/stickies`); backup lists
  `stickies`. `meetingStartMs` exported from `api/_lib/meetings.js`.
- Client: `src/lib/stickies.js` (pure: colours, the New York instant, attachedLine, views, counts, match; the five API calls),
  `src/lib/useStickies.js` (the one list), `stickiesApi` in AdminApp passed through AppShell's context (`useShell().stickiesApi`):
  `{ items, loading, error, reload, deleted, ops: { create, patch, remove, restore, loadDeleted }, openSticky(init), closeSticky,
  open }`. `open` is the composer's state: null, or `{ id }` / `{ leadId }` / `{ leadId, meetingAt }` plus `n`.
- Tokens: `--v-sticky-yellow|pink|blue|green|gray` and `--v-sticky-ink` in `src/ui/tokens.js`.
- Composer: `src/components/StickyComposer.jsx` (mounted by AdminApp through AppShell's `overlay`); page `src/pages/AdminStickies.jsx`;
  nav entry `stickies` (Pipeline, homeOrder 3.5); shortcut in AppShell (capture phase).
- Record: `src/components/record/StickiesSection.jsx` (+ `StickyRows`, `meetingLine`), registry `sectionsFor(mode, lead, count)`,
  overflow in LeadDetail; Meeting section; Calendar rows and the week popover; Home's count in NextUpHome.
- Tests: `scripts/stickies-lib.mjs` + `stickies-test.mjs` (67), `stickies-guard-proof.mjs` (7 cuts), `stickies-ui-test.mjs` (71);
  the stickies mock in `scripts/audit-fixtures.mjs`; six audit-screens entries; empty-audit's Stickies entry.

## Milestone 0's feel audit

e1faa3d against bbbc3a4, both themes and both motions, on the pinned clock: identical on all 350 rows both runs reached
(68 gaps each, every one on a CRM screen and the same before and after), so the portal revamp moved no CRM gap. A full run
is about 1,800 rows and many hours on this machine; the base run was stopped at 350 to free the gate (decision 41).

## The gate (M5)

preship on ac8a11b: PRE-SHIP PASSED (decision 44). HEAD against main's feel run: 782 common rows, 777 identical, 151 gaps each; the five that differ go both ways (two
Concepts cls on main only, a Tasks reduce cls and Portal tasks fit after midnight UTC on HEAD, the last also on main's build
rerun then, decision 40). The Stickies rows are new: 48 of 48 ok after decision 43.
