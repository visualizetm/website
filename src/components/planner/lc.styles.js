/* The planner's Less Clutter layer (the client planner's own job): Inter titles in sentence case on the CRM's 30/17/15/13 scale (the
   root carries data-v-type="crm"), flat rows under section headings, no card holding a card. Every value reads var(--v-...). */
export const lcStyles = `
  .pl-hey { margin: 0; font-family: var(--v-font-display); font-size: var(--v-display-sm, 32px); line-height: var(--v-lh-display-sm, 38px); letter-spacing: var(--v-ls-display-sm); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: var(--v-title-case, uppercase); }
  .pl-review-now { margin-top: var(--v-space-1); }
  .pl-sec { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .pl-sec-h { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-transform: none; }
  .pl-flat { list-style: none; margin: 0; padding: 0; }
  .pl-frow { position: relative; display: flex; align-items: center; gap: var(--v-space-3); min-height: 64px; padding: var(--v-space-2) 0; border-bottom: 1px solid var(--v-border); }
  .pl-flat > .pl-frow:last-child { border-bottom: 0; }
  .pl-frow-thumb { flex: 0 0 48px; width: 48px; height: 48px; border-radius: var(--v-radius-md); overflow: hidden; }
  .pl-frow-thumb .pl-media { width: 100%; height: 100%; border-radius: inherit; }
  .pl-frow-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .pl-frow-title { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pl-frow-when { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .pl-frow-when.is-green { color: var(--v-status-booked-text); font-weight: var(--v-weight-semibold); }
  .pl-frow-end { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 2px; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-red-highlight); }
  .pl-frow:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-md); }
  .pl-sdot { display: inline-block; flex: 0 0 auto; width: 10px; height: 10px; border-radius: 50%; background: var(--v-text-3); }
  .pl-sdot--needs { background: var(--v-red); }
  .pl-sdot--approved { background: var(--v-status-booked-solid); }
  .pl-sdot--done { background: var(--v-text-3); }
  .pl-dot--ok { background: var(--v-status-booked-solid); }
  .pl-fromrob-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .pl-fromrob-who { font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .pl-calhead { display: flex; align-items: center; gap: var(--v-space-2); }
  .pl-calhead .pl-monthbar { flex: 1; min-width: 0; }
  .pl-dotline { margin: 0; display: flex; flex-wrap: wrap; gap: var(--v-space-4); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .pl-dotline > span { display: inline-flex; align-items: center; gap: var(--v-space-2); }
  .pl-ideasheet .pl-idea-text { min-height: 120px; }
  .pl-idea-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--v-space-2); }
  .pl-sheet-head--confirm { gap: var(--v-space-2); }
  .pl-sheet-head--confirm .pl-sheet-title { flex: 1; text-align: center; }
  .pl-sheet-ok { color: var(--v-red-highlight); }
  .pl-idea { padding: var(--v-space-3) 0; border-bottom: 1px solid var(--v-border); display: flex; flex-direction: column; gap: var(--v-space-2); }
  /* The post page (Post it). */
  .pl-ph { display: flex; align-items: center; gap: var(--v-space-3); }
  .pl-ph-thumb { flex: 0 0 72px; width: 72px; height: 72px; border-radius: var(--v-radius-md); overflow: hidden; }
  .pl-ph-thumb .pl-media { width: 100%; height: 100%; }
  .pl-ph-main { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
  .pl-ph-title { font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  .pl-ph-when { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .pl-ph-when.is-green { color: var(--v-status-booked-text); font-weight: var(--v-weight-semibold); }
  .pl-quiet { display: flex; flex-direction: column; gap: var(--v-space-1); padding-top: var(--v-space-3); border-top: 1px solid var(--v-border); }
  .pl-quiet .pl-words { color: var(--v-text-2); }
  .pl-tl-line { margin: 0; }
  .pl-robnote-line { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  /* This week at a narrow phone: seven 44px days do not fit inside the gutters, so the row runs to the screen's edges (the old week card's rule). */
  @media (max-width: 399px) { .pl-sec > .pl-week { margin: 0 calc(-1 * var(--v-gutter-r)) 0 calc(-1 * var(--v-gutter-l)); gap: 0; } }
`;
