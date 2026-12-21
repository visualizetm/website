# Sticky notes: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 0. Portal revamp follow ups | code done; feel audit on e1faa3d and main running | a2e25a7 |
| 1. Data, route, rewrite, backup, stickiesApi, tokens | done | 5bb431c |
| 2. Composer and Stickies page (agent A) | done | 5ed165f |
| 3. Record, Calendar and Home hooks (agent B) | done | 3efb0fe |
| 4. Tests, guard proof, audit screens, CLAUDE.md (agent C), reviewer pass | done (37f360b, reviewer fixes after) | |
| 5. The gate and docs | gate run; Stickies feel gaps fixed (decision 43) | |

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

Running on e1faa3d (port 4361, worktree in the scratchpad) and on bbbc3a4 (4362), both themes and both motions. Compare with
`node <scratchpad>/feelcmp.mjs feel-base.log feel-main.log`: identical on every row both have finished so far.
