# Sticky notes: progress

Resume here. Each milestone is one commit pushed to main (and the session branch).

| Milestone | State | Commit |
| --- | --- | --- |
| 0. Portal revamp follow ups | code done; feel audit on e1faa3d and main running | a2e25a7 |
| 1. Data, route, rewrite, backup, stickiesApi, tokens | done | (this commit) |
| 2. Composer and Stickies page (agent A) | | |
| 3. Record, Calendar and Home hooks (agent B) | | |
| 4. Tests, guard proof, audit screens, CLAUDE.md (agent C), reviewer pass | | |
| 5. The gate and docs | | |

## Where things live

- Route: `api/_routes/stickies.js` (admin only through route(), `?r=stickies`, one rewrite `/api/admin/stickies`); backup lists
  `stickies`. `meetingStartMs` exported from `api/_lib/meetings.js`.
- Client: `src/lib/stickies.js` (pure: colours, the New York instant, attachedLine, views, counts, match; the five API calls),
  `src/lib/useStickies.js` (the one list), `stickiesApi` in AdminApp passed through AppShell's context (`useShell().stickiesApi`):
  `{ items, loading, error, reload, deleted, ops: { create, patch, remove, restore, loadDeleted }, openSticky(init), closeSticky,
  open }`. `open` is the composer's state: null, or `{ id }` / `{ leadId }` / `{ leadId, meetingAt }` plus `n`.
- Tokens: `--v-sticky-yellow|pink|blue|green|gray` and `--v-sticky-ink` in `src/ui/tokens.js`.
