/* The portal app's styles (portal revamp). --v-* tokens only (src/ui/tokens.js), dark only, the CRM's type under this root's
 * data-v-type="crm". Phone first; on a computer the same screens sit in one 480px column with the pill centred under it. */
export const portalStyles = `
  .pa-root { min-height: 100vh; min-height: 100dvh; background: var(--v-ground); color: var(--v-text); font-family: var(--v-font-body);
    --pa-col: 480px; --v-tabbar-now: calc(var(--v-tabbar-h) + var(--v-space-3)); }
  .pa-root.is-focused { --v-tabbar-now: 0px; }
  .pa-col { max-width: var(--pa-col); margin: 0 auto; padding: calc(var(--v-inset-top) + var(--v-space-3)) var(--v-space-4) calc(var(--v-tabbar-now) + var(--v-inset-bottom) + var(--v-space-8)); box-sizing: border-box; }
  .pa-main { outline: none; }
  .pa-screen { display: block; }
  .pa-stack, .pa-skel { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); }

  /* The top bar of a tab or a focused screen: Back (or room for it), the 30px title, nothing else. */
  .pa-top { display: grid; grid-template-columns: var(--v-tap) 1fr var(--v-tap); align-items: center; min-height: var(--v-tap); margin-bottom: var(--v-space-3); }
  .pa-top-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); grid-column: 1 / -1; grid-row: 1; }
  .pa-root.is-focused .pa-top-title { grid-column: 2; text-align: center; font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .pa-back { grid-column: 1; grid-row: 1; }
  .pa-preview-text { margin: 0; }
  .pa-preview, .pa-offline { margin: 0 0 var(--v-space-3); padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }

  /* Home's head: the mark, the business, the person button; the hello at 30px and one status line. */
  .pa-home-top { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); }
  .pa-home-name { flex: 1 1 auto; min-width: 0; font-weight: var(--v-weight-semibold); font-size: var(--v-text-md); line-height: var(--v-lh-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pa-you-btn { flex: 0 0 auto; border-radius: var(--v-radius-pill); }
  .pa-mark { flex: 0 0 auto; width: var(--pa-mark, 44px); height: var(--pa-mark, 44px); border-radius: var(--v-radius-md); display: inline-flex; align-items: center; justify-content: center; overflow: hidden;
    background: var(--v-surface-3); color: var(--v-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-sm); }
  .pa-mark--brand { background: var(--pa-brand); color: var(--v-text); }
  .pa-mark--brand.is-light { color: var(--v-text-inverse); }
  .pa-mark--logo { background: var(--v-surface-2); }
  .pa-mark img { width: 100%; height: 100%; object-fit: contain; }
  .pa-hello-block { display: grid; gap: var(--v-space-1); }
  .pa-hello { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); }
  .pa-status { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }

  /* A section: one card, its heading and an optional count. */
  .pa-sec { position: relative; display: grid; gap: var(--v-space-3); padding: var(--v-space-4); }
  .pa-sec-head { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .pa-sec-h { margin: 0; flex: 1 1 auto; min-width: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); }
  .pa-count { min-width: 22px; height: 22px; padding: 0 var(--v-space-2); box-sizing: border-box; border-radius: var(--v-radius-pill); background: var(--v-red); color: var(--v-text-on-red); font-size: var(--v-text-xs); line-height: 22px; font-weight: var(--v-weight-bold); text-align: center; }
  .pa-chev { color: var(--v-text-3); }
  .pa-line { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-big { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-semibold); }
  .pa-warn { color: var(--v-status-danger-text); }
  .pa-num { font-variant-numeric: tabular-nums; }
  .pa-url { overflow-wrap: anywhere; color: var(--v-text); }
  .pa-actions { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .pa-actions > * { min-height: var(--v-tap); }
  .pa-list { list-style: none; margin: 0; padding: 0; display: grid; }
  .pa-list > li + li { border-top: 1px solid var(--v-border); }

  /* Rows: one real control each, 44px or taller. */
  .pa-row { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-2) 0; width: 100%; box-sizing: border-box;
    border: 0; background: transparent; color: inherit; font: inherit; text-align: left; text-decoration: none; cursor: pointer; border-radius: var(--v-radius-sm); }
  .pa-row--static { cursor: default; }
  .pa-row:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-row-icon { flex: 0 0 auto; display: inline-flex; color: var(--v-text-2); }
  .pa-row-text { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
  .pa-row-title { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-medium); overflow-wrap: anywhere; }
  .pa-row-line { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .pa-tag { flex: 0 0 auto; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }

  /* Next up from you. */
  .pa-next { display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-3) 0; }
  .pa-next-text { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
  .pa-next-title { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-next-btn { flex: 0 0 auto; }

  /* Your project: the whole card opens Project; the bar is done white, now red, the rest dim. */
  .pa-proj-btn { border: 0; background: transparent; cursor: pointer; }
  .pa-proj-name { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .pa-seg { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--v-space-1); }
  .pa-seg-i { flex: 1 1 0; height: 6px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pa-seg-i.is-done { background: var(--v-text); }
  .pa-seg-i.is-now { background: var(--v-red); }
  .pa-proj-now { margin: 0; display: flex; justify-content: space-between; gap: var(--v-space-3); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-medium); }

  /* Quick actions: two tiles. */
  .pa-quick { display: grid; grid-template-columns: 1fr 1fr; gap: var(--v-space-3); }
  .pa-quick-i { display: grid; justify-items: start; gap: var(--v-space-2); padding: var(--v-space-4); min-height: 88px; font-weight: var(--v-weight-semibold); font-size: var(--v-text-sm); color: var(--v-text); }
  .pa-quick-i svg { color: var(--v-red-highlight); }

  /* From Rob. */
  .pa-feed { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-3); }
  .pa-feed-i { display: grid; grid-template-columns: 8px 1fr auto; align-items: baseline; gap: var(--v-space-3); }
  .pa-dot { width: 8px; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-red); align-self: center; }
  .pa-feed-text { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); min-width: 0; overflow-wrap: anywhere; }
  .pa-feed-at { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); white-space: nowrap; font-variant-numeric: tabular-nums; }

  /* Project: approvals, the stage list, the checklist. */
  .pa-appr-list { display: grid; gap: var(--v-space-4); }
  .pa-appr { display: grid; gap: var(--v-space-3); }
  .pa-appr-label { margin: 0; font-weight: var(--v-weight-semibold); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-art { display: block; width: 100%; border-radius: var(--v-radius-md); overflow: hidden; background: var(--v-surface-2); }
  .pa-art { margin: 0; }
  .pa-stack > .v-stagger-item:empty { display: none; }
  .pa-steps { list-style: none; margin: 0; padding: 0; display: grid; }
  .pa-step { display: grid; grid-template-columns: 20px 1fr auto; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); }
  .pa-step-dot { width: 12px; height: 12px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); justify-self: center; }
  .pa-step.is-done .pa-step-dot { background: var(--v-text); }
  .pa-step.is-now .pa-step-dot { background: var(--v-red); box-shadow: 0 0 0 4px var(--v-red-soft); }
  .pa-step-label { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-step.is-next .pa-step-label { color: var(--v-text-2); }
  .pa-step.is-now .pa-step-label { font-weight: var(--v-weight-semibold); }
  .pa-step-state { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .pa-step.is-now .pa-step-state { color: var(--v-red-highlight); font-weight: var(--v-weight-semibold); }
  .pa-checks { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-2); }
  .pa-check { display: flex; align-items: center; gap: var(--v-space-3); min-height: 32px; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-check-box { flex: 0 0 auto; width: 20px; height: 20px; border-radius: var(--v-radius-sm); border: 1px solid var(--v-border-strong); display: inline-flex; align-items: center; justify-content: center; color: var(--v-text-inverse); }
  .pa-check.is-done .pa-check-box { background: var(--v-text); border-color: var(--v-text); }
  .pa-check:not(.is-done) { color: var(--v-text-2); }

  /* Money: invoice rows, plan dots. */
  .pa-inv { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-2) 0; }
  .pa-dots { display: flex; flex-wrap: wrap; gap: var(--v-space-2); list-style: none; margin: 0; padding: 0; }
  .pa-dotp { width: 12px; height: 12px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pa-dotp.is-paid { background: var(--v-text); }
  .pa-plan { display: grid; gap: var(--v-space-2); }

  /* Files: folders, the brand kit. */
  .pa-folder { display: grid; gap: var(--v-space-1); }
  .pa-folder + .pa-folder { border-top: 1px solid var(--v-border); padding-top: var(--v-space-2); }
  .pa-folder-h { display: flex; align-items: center; gap: var(--v-space-2); margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); color: var(--v-text-2); font-weight: var(--v-weight-semibold); }
  .pa-swatches { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: var(--v-space-2); }
  .pa-swatch { width: 100%; box-sizing: border-box; display: grid; gap: var(--v-space-1); padding: var(--v-space-2); min-height: var(--v-tap); border-radius: var(--v-radius-md); border: 1px solid var(--v-border); background: var(--v-surface-2); color: var(--v-text); cursor: pointer; text-align: left; font: inherit; }
  .pa-swatch:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-swatch-chip { height: 40px; border-radius: var(--v-radius-sm); background: var(--pa-swatch); border: 1px solid var(--v-border); }
  .pa-swatch-hex { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-variant-numeric: tabular-nums; }
  .pa-brand { display: grid; gap: var(--v-space-3); }

  /* You. */
  .pa-stars { display: flex; gap: var(--v-space-1); }
  .pa-star { width: var(--v-tap); height: var(--v-tap); display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-text-3); cursor: pointer; }
  .pa-star.is-on { color: var(--v-red-highlight); }
  .pa-star.is-on svg { fill: currentColor; }
  .pa-star:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-pick { display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-2) 0; }
  .pa-pick .pa-row-text { flex: 1 1 auto; }
  .pa-pick > .pa-qty, .pa-pick .pa-qty { flex: 0 0 96px; width: 96px; min-width: 0; }
  .pa-confirm { display: grid; gap: var(--v-space-3); }
  .pa-signout { justify-self: center; min-height: var(--v-tap); color: var(--v-text-2); }

  /* The sheets. */
  .pa-sheet .v-sheet-body { display: grid; gap: var(--v-space-3); align-content: start; }
  .pa-who { display: flex; align-items: center; gap: var(--v-space-3); }
  .pa-chips { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .pa-chips .v-chip { min-height: var(--v-tap); }
  .pa-slots { display: grid; grid-template-columns: 1fr 1fr; gap: var(--v-space-2); align-content: start; }
  .pa-slot-day { display: block; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .pa-slot-time { display: block; font-weight: var(--v-weight-semibold); }
  .pa-slot { min-height: var(--v-tap); padding: var(--v-space-2); border-radius: var(--v-radius-md); border: 1px solid var(--v-border); background: var(--v-surface-2); color: var(--v-text); font: inherit; font-size: var(--v-text-sm); cursor: pointer; font-variant-numeric: tabular-nums; }
  .pa-slot.is-on { border-color: var(--v-red); background: var(--v-red-soft); font-weight: var(--v-weight-semibold); }
  .pa-slot:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-pay { display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-3) 0; }
  .pa-pay-do { flex: 0 0 auto; display: inline-flex; gap: var(--v-space-1); }
  .pa-pay-do > * { min-height: var(--v-tap); }

  /* The portal builder: the Main portal, a business portal and their blocks (src/clientapp/portal/blocks.jsx). */
  .pa-pre { white-space: pre-line; }
  .pa-bizbar { position: sticky; top: 0; z-index: 2; height: 4px; background: var(--pa-brand, var(--v-red)); }
  .pa-allbiz { justify-self: start; margin: 0 0 var(--v-space-2) calc(-1 * var(--v-space-2)); min-height: var(--v-tap); }
  .pa-hello--main { font-size: 32px; line-height: 38px; }
  .pa-head { gap: var(--v-space-3); }
  .pa-biz-head { margin-bottom: var(--v-space-3); }
  .pa-biz-name { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .pa-badge { flex: 0 0 auto; width: var(--pa-mark, 40px); height: var(--pa-mark, 40px); border-radius: var(--v-radius-md); display: inline-flex; align-items: center; justify-content: center;
    background: var(--v-surface-3); color: var(--v-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-xs); letter-spacing: 0.02em; }
  .pa-badge.pa-mark--brand { background: var(--pa-brand); color: var(--v-text); }
  .pa-badge.pa-mark--brand.is-light { color: var(--v-text-inverse); }
  .pa-meet-biz { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); }
  .pa-bh { margin: var(--v-space-2) 0 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); }
  .pa-btext { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-steps { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .pa-steps-bar { display: flex; gap: var(--v-space-1); margin: 0; padding: 0; list-style: none; }
  .pa-step { flex: 1 1 0; min-width: 0; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); }
  .pa-step.is-done { background: var(--pa-brand, var(--v-status-booked-solid)); }
  .pa-steps-of { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: 0; color: var(--v-text-2); font-weight: var(--v-weight-semibold); }
  .pa-steps-now { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-div { width: 100%; height: 1px; margin: var(--v-space-1) 0; border: 0; background: var(--v-border); }
  .pa-pic { margin: 0; display: grid; gap: var(--v-space-2); }
  .pa-pic img { display: block; width: 100%; height: auto; border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .pa-cardblock { display: grid; gap: var(--v-space-4); }
  .pa-cardblock:empty { display: none; }
  .pa-cardblock > .pa-stack:empty { display: none; }
  /* Needs you: the most urgent on top with its business and one full width verb, the rest as rows. */
  .pa-need-top { display: grid; gap: var(--v-space-3); padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .pa-need-head { display: flex; align-items: center; gap: var(--v-space-3); }
  .pa-need-title { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-caught { margin: 0; display: flex; align-items: flex-start; gap: var(--v-space-3); color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-caught strong { color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .pa-caught-i { flex: 0 0 auto; width: 28px; height: 28px; border-radius: var(--v-radius-pill); display: inline-flex; align-items: center; justify-content: center; background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  /* Businesses: one card each, the deciding pill in the same top right spot on every card. */
  .pa-bizs { display: grid; gap: var(--v-space-3); }
  .pa-bizlist { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-3); }
  .v-card.pa-biz { position: relative; display: grid; grid-template-columns: auto 1fr; grid-template-areas: 'badge pill' 'text text'; align-items: start; gap: var(--v-space-3); padding: var(--v-space-4); min-height: 112px; }
  .pa-biz .pa-badge { grid-area: badge; }
  .pa-biz .pa-row-text { grid-area: text; }
  .pa-biz-title { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .pa-bizpill { grid-area: pill; justify-self: end; align-self: start; padding: var(--v-space-1) var(--v-space-3); border-radius: var(--v-radius-pill); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); white-space: nowrap; }
  .pa-bizpill.is-needs { background: var(--v-status-danger-soft); color: var(--v-status-danger-text); }
  .pa-bizpill.is-set { background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pa-biz-btn { border: 0; background: transparent; cursor: pointer; border-radius: inherit; }
  .pa-biz:hover { border-color: var(--v-border-strong); }
  .pa-biz:has(.pa-biz-btn:active) { transform: scale(0.98); }
  /* Tasks: her 26px boxes, then what I am on with its pill. */
  .pa-stack > .v-stagger-item:empty { display: none; } /* an empty live block renders nothing, not a gap */
  .pa-task { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-1) 0; }
  .pa-task-box { flex: 0 0 auto; position: relative; width: 26px; height: 26px; padding: 0; border-radius: var(--v-radius-sm); border: 2px solid var(--v-border-strong); background: transparent; color: var(--v-text-inverse); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .pa-task-hit { flex: 0 0 auto; width: var(--v-tap); height: var(--v-tap); margin: calc((26px - var(--v-tap)) / 2); padding: 0; border: 0; background: transparent; display: grid; place-items: center; cursor: pointer; border-radius: var(--v-radius-sm); }
  .pa-task-hit:focus-visible { outline: none; }
  .pa-task-hit:focus-visible .pa-task-box { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-task-hit:active .pa-task-box { transform: scale(0.98); }
  .pa-task.is-done .pa-task-box { background: var(--v-text); border-color: var(--v-text); }
  .pa-task.is-done .pa-row-title { color: var(--v-text-2); text-decoration: line-through; }
  .pa-projrow { display: grid; gap: var(--v-space-2); padding: var(--v-space-3) 0; }
  /* The pay sheet: the amount at 34px, one primary card button, the other three as rows. */
  .pa-pay-amt { margin: 0; font-family: var(--v-font-display); font-size: 34px; line-height: 40px; font-weight: var(--v-weight-bold); letter-spacing: -0.02em; }
  /* With one tab there is no pill: the Fab alone, at the right. */
  .pa-root[data-tabs='one'] .sh-tabs-glass { display: none; }
  .pa-root[data-tabs='one'] .sh-tabs-row { justify-content: flex-end; }

  /* The pill and the Fab at every width: on a computer the pill sits centred under the column. Toasts at the top. */
  .pa-root .sh-tabs { display: block; }
  .pa-root .sh-tabs-row { left: 50%; right: auto; width: min(calc(var(--pa-col) - 2 * var(--v-space-4)), calc(100% - 2 * var(--v-space-4))); transform: translateX(-50%); }
  .pa-root .sh-tabs.is-hidden .sh-tabs-row { transform: translate(-50%, calc(100% + var(--v-inset-bottom) + var(--v-space-4))); }
  .pa-root ~ .v-toasts, .pa-root .v-toasts, .v-toasts { top: calc(var(--v-inset-top) + var(--v-space-3)); bottom: auto; }
  @media (min-width: 768px) {
    .pa-col { padding-top: var(--v-space-8); }
    /* On a computer the pill sits over the column's red buttons as they pass under it: solid there, so its labels keep 4.5:1. */
    .pa-root .sh-tabs-glass { background: var(--v-surface-1); -webkit-backdrop-filter: none; backdrop-filter: none; }
    .v-toasts { left: 50%; right: auto; transform: translateX(-50%); align-items: center; top: var(--v-space-6); }
  }
  @media (prefers-reduced-motion: reduce) { .pa-root .sh-tabs-row { transition: none; } }
  [data-v-motion='reduce'] .pa-root .sh-tabs-row { transition: none; }
`;
