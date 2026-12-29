/* Posts inside the portal (portal next, milestone 3): what the planner's own styles (src/components/planner/) need to sit in the
 * portal's page column: no page of its own, the two columns of a computer, the calendar's card, the bar and the sheets. Tokens only. */
export const postsStyles = `
  .pl-in { min-height: 0; background: none; }
  .pl-in .pl-screen { animation: none; } /* the portal's page already enters */
  .po-grid, .po-l, .po-r { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-6); align-content: start; min-width: 0; }
  .po-idea { display: grid; gap: var(--v-space-1); }
  .pl-in .pl-sec-h { font-size: var(--v-text-md); line-height: var(--v-lh-md); letter-spacing: var(--v-ls-2xl); }
  /* The planner's buttons, in the portal's shape. */
  .pa-root .pl-btn, .pa-sheet .pl-btn { border-radius: 14px; letter-spacing: 0.01em; }
  .pl-in .pl-review-now { padding: 0 var(--v-space-6); }
  .pl-in .pa-row-title { font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .pl-in .pa-row-line { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pl-in .pa-row > svg { flex: 0 0 auto; color: var(--v-text-3); }
  .pl-in .pl-words { color: var(--v-text-2); }
  /* The calendar is a card here, its month a heading like any card's. */
  .pa-root .po-cal { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); padding: var(--v-space-4); }
  .po-cal .pl-month { font-size: var(--v-text-md); line-height: var(--v-lh-md); letter-spacing: var(--v-ls-xl); min-width: 0; text-align: center; } /* a long month breaks before its year, never under a button */
  .po-cal .pl-cal { margin: 0 calc(-1 * var(--v-space-2)); }
  .po-cal .pl-cal-day { background: transparent; }
  .po-cal .pl-cal-day:hover { background: var(--v-surface-2); }
  .po-cal .pl-cal-day.is-on { background: var(--v-red-soft); }
  .po-cal .pl-empty { padding: var(--v-space-4) 0; background: none; border: 0; }
  @media (max-width: 379px) { .po-cal .pl-cal { margin: 0 calc(-1 * var(--v-space-4)); } }
  /* At 320 seven 44px days need the whole screen: the card runs to its edges. */
  @media (max-width: 359px) { .pa-root .po-cal { width: auto; max-width: none; margin: 0 calc(-1 * var(--v-space-5)); border-radius: 0; } }
  @media (min-width: 1024px) {
    .po-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 440px); gap: var(--v-space-6); }
    .po-grid > .po-wide { grid-column: 1 / -1; }
    .pl-in:not([data-screen='posts']) { max-width: 640px; margin: 0 auto; }
  }
  /* A narrow computer: the two columns share the width, and the month closes its gaps. */
  @media (min-width: 1024px) and (max-width: 1199px) {
    .po-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .po-cal .pl-cal-head, .po-cal .pl-cal-week { gap: 0; }
  }
  /* The bar of a focused screen: the shell draws the box, these are its buttons. The one that goes on is the wider one. */
  .pa-bar .pl-btn { flex: 1 1 auto; min-width: 0; padding: 0 var(--v-space-3); }
  .pa-bar .pl-btn:not(.pl-btn--secondary) { flex: 1.4 1 auto; }
  @media (max-width: 359px) { .pa-bar .pl-btn { padding: 0 var(--v-space-2); } }
  @media (min-width: 1024px) { .pa-bar .pl-btn, .pa-bar .pl-btn:not(.pl-btn--secondary) { flex: 1 1 0; padding: 0 var(--v-space-6); } }
  /* The kit's sheet, holding the planner's fields. */
  .po-sheet .v-sheet-foot { display: block; }
  .po-sheet .pl-label { margin: 0; }
  .po-sheet .pl-chip { border-radius: var(--v-radius-md); font-weight: var(--v-weight-bold); letter-spacing: 0.02em; }
  .po-sheet .pl-chip:not(.is-on) { border-color: var(--v-border); }
`;
