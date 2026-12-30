/* The planner screens' own styles (Planner v2, part 1; portal next, milestone 3): the week, the calendar, a post's page, an ad's facts and
 * the ideas. Read by the standalone page and by Posts inside the portal. Tokens only. */
export const screenStyles = `
  .pl-btn--sm { min-height: var(--v-tap); padding: 0 var(--v-space-4); gap: var(--v-space-2); }

  /* Home */
  .pl-hello { display: flex; flex-direction: column; gap: var(--v-space-2); padding: var(--v-space-2) 0 var(--v-space-1); }
  .pl-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
  /* Seven 44px days do not fit between the gutters of a 320 screen: there the row uses the gutters, and never pushes the page sideways. */
  @media (max-width: 359px) { .pl-week { margin: 0 calc(-1 * var(--v-space-4)); gap: 0; } }
  .pl-day { display: flex; flex-direction: column; align-items: center; gap: 2px; min-height: var(--v-tap-lg); min-width: 0; padding: var(--v-space-1) 0; border: 1px solid transparent; border-radius: var(--v-radius-md); background: transparent; color: var(--v-text-2); font-family: var(--v-font-body); cursor: pointer; }
  .pl-day:hover { background: var(--v-surface-2); }
  .pl-day.is-today { background: var(--v-red-soft); border-color: color-mix(in srgb, var(--v-red) 40%, transparent); color: var(--v-text); }
  .pl-day-dow { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .pl-day.is-today .pl-day-dow { color: var(--v-red-highlight); }
  .pl-day-num { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); }
  .pl-dots { display: flex; gap: 3px; min-height: 6px; }
  .pl-dot { width: 6px; height: 6px; border-radius: 50%; }
  .pl-dot--needs { background: var(--v-red); }
  .pl-dot--ok { background: var(--v-status-booked-solid); }
  .pl-dot--plain { background: var(--v-text-3); }
  .pl-dot--ad { background: var(--v-status-progress-solid); }
  .pl-bar { display: block; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); overflow: hidden; }
  .pl-bar-fill { display: block; height: 100%; border-radius: inherit; background: var(--v-red); transition: width var(--v-dur-slow) var(--v-ease-out); }
  /* Plan */
  .pl-monthbar { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-width: 0; }
  .pl-month { font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); font-weight: var(--v-weight-bold); text-transform: var(--v-title-case, uppercase); letter-spacing: var(--v-ls-3xl); text-align: center; flex: 1; min-width: 0; }
  @media (max-width: 399px) { .pl-month { font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); } }
  .pl-cal { display: flex; flex-direction: column; gap: var(--v-space-1); }
  @media (max-width: 399px) { .pl-cal { margin: 0 calc(var(--v-space-1) - var(--v-gutter-r)) 0 calc(var(--v-space-1) - var(--v-gutter-l)); } }
  .pl-cal-head, .pl-cal-week { display: grid; grid-template-columns: repeat(7, minmax(var(--v-tap), 1fr)); gap: 0; }
  @media (min-width: 400px) { .pl-cal-head, .pl-cal-week { gap: var(--v-space-1); } }
  .pl-cal-head span { text-align: center; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .pl-cal-pad { min-height: var(--v-tap-lg); }
  .pl-cal-day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--v-space-1); min-height: var(--v-tap-lg); min-width: var(--v-tap); padding: 0; border: 1px solid transparent; border-radius: var(--v-radius-md); background: var(--v-surface-1); color: var(--v-text-2); font-family: var(--v-font-body); cursor: pointer; }
  .pl-cal-day:hover { background: var(--v-surface-2); }
  .pl-cal-day.is-today { border-color: var(--v-border-strong); color: var(--v-text); }
  .pl-cal-day.is-on { background: var(--v-red-soft); border-color: color-mix(in srgb, var(--v-red) 45%, transparent); color: var(--v-text); }
  .pl-cal-day:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 1px; }
  .pl-cal-num { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); }
  .pl-dayitems { display: flex; flex-direction: column; gap: var(--v-space-1); padding-top: var(--v-space-2); }
  .pl-feed { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; border-radius: var(--v-radius-md); overflow: hidden; }
  .pl-feed-tile { position: relative; min-width: 0; }
  .pl-feed-tile .pl-cover:focus-visible { outline-offset: -2px; }
  .pl-feed-chip { position: absolute; left: var(--v-space-1); bottom: var(--v-space-1); display: inline-flex; align-items: center; gap: 2px; padding: 2px var(--v-space-2); border-radius: var(--v-radius-pill); background: var(--v-overlay); color: var(--v-text); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-bold); pointer-events: none; }
  .pl-feed-chip.is-needs { background: var(--v-red-hover); color: var(--v-text-on-red); }
  .pl-feed-chip.is-posted { color: var(--v-status-booked-text); }

  /* The post page */
  .pl-words { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--v-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pl-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .pl-step-btn { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; box-sizing: border-box; min-height: var(--v-tap-lg); padding: var(--v-space-2) var(--v-space-3); border: 1px solid var(--v-border); border-radius: calc(var(--v-radius-lg) - 2px); background: var(--v-surface-2); color: var(--v-text); font-family: var(--v-font-body); text-align: left; text-decoration: none; cursor: pointer; }
  .pl-step-btn:hover:not(:disabled) { border-color: var(--v-border-strong); }
  .pl-step-btn:disabled { cursor: default; }
  .pl-step-btn:disabled .pl-step-title, .pl-step.is-done .pl-step-title { color: var(--v-text-2); }
  .pl-step-n { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 32px; height: 32px; border-radius: 50%; background: var(--v-surface-3); color: var(--v-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-sm); }
  .pl-step-n:not(.is-done) { padding-top: 1px; box-sizing: border-box; } /* the number's own line is an odd height: this keeps all four on the same pixel */
  .pl-step-n.is-done { background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pl-step-text { display: flex; flex-direction: column; min-width: 0; }
  .pl-step-title { font-weight: var(--v-weight-bold); font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .pl-step-help { color: var(--v-text-3); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pl-hold-media { width: 100%; border-radius: var(--v-radius-md); }

  /* Ads */
  .pl-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: var(--v-space-2); }
  .pl-tile { display: flex; flex-direction: column; gap: 2px; padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-3); border: 1px solid var(--v-border); min-width: 0; }
  .pl-tile-n { font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); }
  .pl-tile-l { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .pl-adline { color: var(--v-text); font-weight: var(--v-weight-semibold); }
  /* Ideas */
  ul.pl-rows { list-style: none; margin: 0; padding: 0; }
  .pl-photos { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .pl-photo { position: relative; width: 64px; height: 64px; border-radius: var(--v-radius-sm); overflow: hidden; background: var(--v-surface-3); }
  .pl-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pl-photo-x { position: absolute; top: 0; right: 0; display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); margin: calc(-1 * var(--v-space-3)) calc(-1 * var(--v-space-3)) 0 0; padding: 0; border: 0; background: transparent; color: var(--v-text); cursor: pointer; }
  .pl-photo-x svg { padding: 3px; width: 20px; height: 20px; border-radius: 50%; background: var(--v-overlay); }
  .pl-idea-subject { font-weight: var(--v-weight-bold); font-size: var(--v-text-md); line-height: var(--v-lh-md); min-width: 0; overflow-wrap: anywhere; }
  .pl-ideasteps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--v-space-1); }
  .pl-ideastep { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .pl-ideastep-bar { height: 4px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pl-ideastep.is-done .pl-ideastep-bar { background: var(--v-status-booked-solid); }
  .pl-ideasteps.is-declined .pl-ideastep.is-done .pl-ideastep-bar { background: var(--v-status-neutral-solid); }
  .pl-ideastep-l { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pl-ideastep.is-done .pl-ideastep-l { color: var(--v-text-2); }
  .pl-idea .pl-card-head .pl-muted { flex: 0 0 auto; white-space: nowrap; }
  .pl-idea-line { color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  /* Rows inside a sheet: a choice, a reason, a way somewhere. */
  .pl-setrows { list-style: none; margin: var(--v-space-2) 0 0; padding: 0; }
  .pl-setrow { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-row, 52px); padding: 0; border: 0; border-bottom: 1px solid var(--v-border); background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-align: left; text-decoration: none; cursor: pointer; }
  .pl-setrow--text { flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: var(--v-space-2) 0; cursor: default; }
  .pl-setrow-name { flex: 1; min-width: 0; font-weight: var(--v-weight-semibold); }
  .pl-setrow:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-sm); }
`;
