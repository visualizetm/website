/* The portal revamp 2's pages styles (docs/PORTAL-REVAMP-DECISIONS.md): Project, Money and Files on the dashboard look.
 * --v-* tokens only, dark only, read under .pa-root and drawn after portal.styles.js, so a rule here restyles the base one.
 * Neutrals are the four layers (--v-ground, --v-surface-1/2/3) and --v-text/-2/-3; the accent is --pa-accent. No shadows, no
 * gradients; motion is opacity and transform only and stops under Reduce motion. */
export const pagesStyles = `
  /* A type tile: an icon in a small rounded tile one step up from the card. Paid and done read green, late reads red, a locked
     file dims; the word beside it always says the same. */
  .pa-root .pa-ftile { flex: 0 0 auto; width: 36px; height: 36px; box-sizing: border-box; border-radius: 12px; display: inline-grid; place-items: center;
    background: var(--v-surface-2); color: var(--v-text-2); }
  .pa-root .pa-ftile.is-ok { background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pa-root .pa-ftile.is-late { background: var(--v-status-danger-soft); color: var(--v-status-danger-text); }
  .pa-root .pa-ftile.is-off { color: var(--v-text-3); }
  .pa-root .pa-ftile.pa-swatch-chip { height: 36px; background: var(--pa-swatch); border: 1px solid var(--v-border); }
  /* A row on these pages: the kit row's icon becomes the tile, every row 44px or taller, the meta line in --v-text-2. */
  .pa-root .pa-trow { min-height: 52px; }
  .pa-root .pa-trow .pa-row-icon { width: 36px; height: 36px; border-radius: 12px; background: var(--v-surface-2); color: var(--v-text-2); display: inline-grid; place-items: center; }
  .pa-root [data-page] .pa-row-line { color: var(--v-text-2); }
  .pa-root [data-page] .pa-tag { font-weight: var(--v-weight-medium); }
  .pa-root .pa-late { color: var(--v-status-danger-text); }
  .pa-root [data-page] .pa-url { font-variant-numeric: tabular-nums slashed-zero; }

  /* Project: Where we are. The name at 15/600, the segmented bar, "Now: Design" and "2 of 6 done" on one line under it. */
  .pa-pj { display: grid; gap: var(--v-space-4); min-width: 0; }
  .pa-pj-head { display: grid; gap: var(--v-space-1); }
  .pa-pj-name { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-pj-bar { display: grid; gap: var(--v-space-2); }
  .pa-pj-meta { margin: 0; display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--v-space-1) var(--v-space-3); color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .pa-pj-count { flex: 0 0 auto; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); white-space: nowrap; }
  /* The stages as chips: one 44px button each, wrapping onto lines, never a sideways scroll. Done carries a check, the current one a
     filled dot in the accent and its label at 600, the rest an empty ring: the shape says it, the colour backs it up. */
  .pa-root .pa-prog { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .pa-root .pa-prog > li { min-width: 0; max-width: 100%; }
  .pa-root .pa-prog-stage { display: inline-flex; align-items: center; gap: var(--v-space-2); width: auto; max-width: 100%; min-height: var(--v-tap); padding: 0 var(--v-space-4) 0 var(--v-space-3);
    border: 0; border-radius: var(--v-radius-pill); background: var(--v-surface-2); color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm);
    font-weight: var(--v-weight-medium); text-align: left; cursor: pointer; transition: background var(--v-dur-fast) var(--v-ease-out), color var(--v-dur-fast) var(--v-ease-out); }
  .pa-root .pa-prog-stage:hover { background: var(--v-surface-3); color: var(--v-text); }
  .pa-root .pa-prog-stage:active { transform: scale(0.97); }
  .pa-root .pa-prog-stage:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-root .pa-prog-stage.is-done { color: var(--v-text); }
  .pa-root .pa-prog-stage.is-now { color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .pa-root .pa-prog-stage.is-open { background: var(--v-surface-3); color: var(--v-text); }
  .pa-root .pa-prog-label { min-width: 0; overflow-wrap: anywhere; }
  .pa-root .pa-prog-dot { flex: 0 0 auto; width: 18px; height: 18px; box-sizing: border-box; border-radius: var(--v-radius-pill); display: inline-grid; place-items: center;
    background: transparent; border: 2px solid var(--v-text-3); box-shadow: none; color: var(--v-text); }
  .pa-root .pa-prog-stage.is-done .pa-prog-dot { border: 0; background: var(--v-text); color: var(--v-ground); }
  .pa-root .pa-prog-stage.is-now .pa-prog-dot { border-color: var(--pa-accent); }
  .pa-root .pa-prog-stage.is-now .pa-prog-dot::after { content: ''; width: 8px; height: 8px; border-radius: var(--v-radius-pill); background: var(--pa-accent); }
  .pa-root .pa-prog-panel { border-radius: 16px; padding: var(--v-space-4); background: var(--v-surface-2); }
  .pa-root .pa-prog-panel-state { font-weight: var(--v-weight-regular); }
  /* What you get: the checks one step up, the count on the header's right. */
  .pa-root [data-page] .pa-check { min-height: var(--v-tap); }
  .pa-root [data-page] .pa-check-box { width: 22px; height: 22px; border-radius: 7px; }
  /* Needs your OK: the artwork on the raised surface, rounded to match the cards inside a card. */
  .pa-root [data-page] .pa-art { border-radius: 16px; background: var(--v-surface-2); }
  .pa-root [data-page] .pa-appr-label { font-size: var(--v-text-md); line-height: var(--v-lh-md); overflow-wrap: anywhere; }

  /* Money: Paid and Due now, one column, then two side by side from 1024. */
  .pa-mtop { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); }
  @media (max-width: 767px) { .pa-mtop { gap: 14px; } }
  @media (min-width: 1024px) { .pa-mtop { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; } }
  .pa-mtop > .pa-sec { align-content: start; }
  .pa-root .pa-mtop .pa-money { overflow-wrap: anywhere; white-space: normal; }
  /* Payments: one row per invoice. The tile, the name over its due day, the amount over its state at the right, and Pay. Under
     480px Pay drops under the amount on its own line, so nothing is squeezed and nothing scrolls sideways. */
  .pa-root .pa-inv { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: var(--v-space-2) var(--v-space-3); min-height: 52px; padding: var(--v-space-3) 0; }
  .pa-root .pa-inv .pa-row-end { margin-left: 0; }
  .pa-root .pa-inv .pa-tag.is-paid { color: var(--v-status-booked-text); }
  .pa-root .pa-inv .pa-tag.is-past-due { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  @media (max-width: 479px) {
    .pa-root .pa-inv { grid-template-columns: auto minmax(0, 1fr) auto; }
    .pa-root .pa-inv .pa-inv-pay { grid-column: 2 / -1; justify-self: end; }
  }
  .pa-root .pa-plan { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-2); padding: var(--v-space-3) 0; }
  .pa-root .pa-plan > .v-btn { justify-self: start; }
  @media (min-width: 480px) { .pa-root .pa-plan { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--v-space-3); } }

  /* A filter on these pages: the dashboard's segmented control, wrapping onto a second line rather than scrolling sideways. */
  .pa-root .pa-filter.v-seg { display: flex; flex-wrap: wrap; justify-content: flex-start; overflow: visible; width: fit-content; max-width: 100%; border-radius: 24px; }
  .pa-root .pa-filter .v-seg-opt { flex: 0 0 auto; padding: 0 var(--v-space-4); font-weight: var(--v-weight-semibold); }
  .pa-root .pa-filter .v-seg-n { font-variant-numeric: tabular-nums slashed-zero; }

  /* Files: the locked line with its Pay, then the rows. A row is the tile, the name over its meta, and at most one button. */
  .pa-flock { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-3); padding: var(--v-space-3); border-radius: 16px; background: var(--v-surface-2); }
  .pa-flock .pa-ftile { background: var(--v-surface-3); }
  .pa-flock > .pa-row-text { flex: 1 1 160px; }
  @media (max-width: 479px) { .pa-flock > .v-btn { flex: 1 1 100%; } }
  .pa-frow { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--v-space-3); min-height: 52px; padding: var(--v-space-2) 0; }
  .pa-root .pa-soon:disabled { opacity: 0.5; cursor: default; }

  @media (prefers-reduced-motion: reduce) { .pa-root .pa-prog-stage { transition: none; } .pa-root .pa-prog-stage:active { transform: none; } }
  [data-v-motion='reduce'] .pa-root .pa-prog-stage { transition: none; }
  [data-v-motion='reduce'] .pa-root .pa-prog-stage:active { transform: none; }
`;
