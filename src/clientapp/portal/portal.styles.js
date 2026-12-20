/* The portal app's styles (portal revamp). --v-* tokens only (src/ui/tokens.js), dark only, the CRM's type under this root's
 * data-v-type="crm". Phone first; on a computer the same screens sit in one 480px column with the pill centred under it. */
export const portalStyles = `
  .pa-root { min-height: 100svh; min-height: 100dvh; background: var(--v-ground); color: var(--v-text); font-family: var(--v-font-body);
    --pa-col: 480px; --v-tabbar-now: calc(var(--v-tabbar-h) + var(--v-space-3));
    /* Bottom clearance (portal UX fixes): the pill's height, its 22px lift, 16px of air and the home indicator, on every scroll area. */
    --pa-clear: calc(var(--v-tabbar-h) + 22px + var(--v-space-4) + var(--v-inset-bottom)); }
  .pa-root.is-focused { --v-tabbar-now: 0px; }
  .pa-col { max-width: var(--pa-col); margin: 0 auto; padding: calc(var(--v-inset-top) + var(--v-space-3)) var(--v-space-4) var(--pa-clear); box-sizing: border-box; }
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
  /* The avatar is the You button (portal UX fixes): a 44px round target around the 40px avatar, with a pressed state. */
  .pa-you-av { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 0; background: transparent; color: inherit; cursor: pointer; }
  .pa-you-av:active { transform: scale(0.96); }
  .pa-you-av:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-home-top .pa-you-av:last-child { margin-left: auto; }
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
  /* The call card (portal UX fixes): Join waits with its note under it until ten minutes before; Message me sits on its own line. */
  .pa-join-wait { display: inline-flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-1); }
  .pa-actions .pa-another { flex-basis: 100%; justify-content: flex-start; padding-left: 0; padding-right: 0; }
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
  /* Where we are (portal asks, part 5): the kit's bar fills with --v-dur-slow and --v-ease-in-out (zero under Reduce motion), then one
     button per stage, a dot for its state (done green, now red, coming up grey) and the panel under the list for the one tapped. */
  .pa-prog { list-style: none; margin: 0; padding: 0; display: grid; }
  .pa-prog-stage { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto 20px; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap);
    padding: 0 var(--v-space-2); box-sizing: border-box; border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-text); font: inherit; text-align: left; cursor: pointer;
    transition: background var(--v-dur-fast) var(--v-ease-out); }
  .pa-prog-stage:hover, .pa-prog-stage.is-open { background: var(--v-surface-2); }
  .pa-prog-stage:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-prog-dot { width: 12px; height: 12px; border-radius: var(--v-radius-pill); background: var(--v-status-neutral-solid); justify-self: center; }
  .pa-prog-stage.is-done .pa-prog-dot { background: var(--v-status-booked-solid); }
  .pa-prog-stage.is-now .pa-prog-dot { background: var(--v-red); box-shadow: 0 0 0 4px var(--v-red-soft); }
  .pa-prog-label { min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); overflow-wrap: anywhere; }
  .pa-prog-stage.is-next .pa-prog-label { color: var(--v-text-2); }
  .pa-prog-stage.is-now .pa-prog-label { font-weight: var(--v-weight-semibold); }
  .pa-prog-state { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); white-space: nowrap; }
  .pa-prog-stage.is-now .pa-prog-state { color: var(--v-red-highlight); font-weight: var(--v-weight-semibold); }
  .pa-prog-chev { color: var(--v-text-3); justify-self: center; }
  .pa-prog-panel { display: grid; gap: var(--v-space-1); padding: var(--v-space-3) var(--v-space-4); border-radius: var(--v-radius-md); background: var(--v-surface-2);
    animation: pa-rise var(--v-dur-base) var(--v-ease-out) both; }
  .pa-prog-panel[hidden] { display: none; }
  .pa-prog-panel-h { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); }
  .pa-prog-panel-state { color: var(--v-text-2); font-weight: var(--v-weight-regular); }
  /* The review ask (portal asks, part 5): five real radios drawn as 44px stars, the words, the consent, Send review. */
  .pa-rask-h { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); }
  .pa-rask-stars { display: flex; gap: var(--v-space-1); margin: 0; padding: 0; border: 0; min-width: 0; }
  .pa-rask-stars legend { width: 100%; padding: 0; margin: 0 0 var(--v-space-2); }
  .pa-rask-star { position: relative; width: var(--v-tap); height: var(--v-tap); display: inline-flex; align-items: center; justify-content: center; border-radius: var(--v-radius-md); color: var(--v-text-3); cursor: pointer; }
  .pa-rask-star input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .pa-rask-star.is-on { color: var(--v-red-highlight); }
  .pa-rask-star.is-on svg { fill: currentColor; }
  .pa-rask-star:has(input:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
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
  .pa-pay { flex-wrap: wrap; }
  .pa-pay > .pa-row-text { flex: 1 1 0; min-width: 0; }
  .pa-pay-extra { flex: 1 1 100%; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--v-space-2) var(--v-space-3); }
  .pa-pay-extra > .pa-row-line { flex: 1 1 160px; min-width: 0; }
  .pa-pay-extra > .v-btn { min-height: var(--v-tap); }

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
  .pa-badge--logo { padding: var(--v-space-1); box-sizing: border-box; overflow: hidden; }
  .pa-badge--logo img { width: 100%; height: 100%; object-fit: contain; }
  .pa-meet-biz { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); }
  .pa-bh { margin: var(--v-space-2) 0 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); }
  .pa-btext { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-steps, .pa-sec.pa-steps { display: flex; flex-direction: column; gap: var(--v-space-2); } /* .pa-sec.pa-steps: the same gap whatever order the sheets land in (preview exact job, the admin host and her app) */
  .pa-steps-bar { display: flex; gap: var(--v-space-1); margin: 0; padding: 0; list-style: none; }
  /* The Steps block's bar only: Project's Where we are list keeps its own .pa-step rows above. */
  /* Each segment is a 44px button (preview exact job) drawing the 8px bar across its middle; with more steps than fit at 44px wide
     the bar wraps to a second row rather than shrink a target. The open one carries a ring; the panel under the bar is Where we
     are's own (.pa-prog-panel, still under Reduce motion). */
  .pa-steps-bar { flex-wrap: wrap; }
  .pa-steps-bar .pa-step { display: flex; flex: 1 1 0; min-width: var(--v-tap); min-height: 0; height: auto; background: none; }
  .pa-step-hit { display: flex; align-items: center; width: 100%; min-height: var(--v-tap); padding: 0; border: 0; border-radius: var(--v-radius-sm); background: transparent; cursor: pointer; }
  .pa-step-hit:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-step-seg { display: block; width: 100%; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); transition: box-shadow var(--v-dur-fast) var(--v-ease-out); }
  .pa-steps-bar .pa-step.is-done .pa-step-seg { background: var(--pa-brand, var(--v-status-booked-solid)); }
  .pa-steps-bar .pa-step.is-open .pa-step-seg { box-shadow: 0 0 0 2px var(--v-text-2); }
  .pa-projone { display: grid; gap: var(--v-space-3); }
  .pa-projone[hidden] { display: none; }
  /* Steps (portal UX fixes): the current step's name at 17/600, "Step n of m" at 13 under it. */
  .pa-steps-now { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-steps-of { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: 0; color: var(--v-text-2); }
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
  .v-card.pa-biz { position: relative; display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: 'badge pill pill' 'text text chev'; align-items: start; gap: var(--v-space-3); padding: var(--v-space-4); min-height: 112px; }
  .pa-biz .pa-badge { grid-area: badge; }
  .pa-biz .pa-row-text { grid-area: text; }
  .pa-biz-title { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .pa-bizpill { grid-area: pill; justify-self: end; align-self: start; padding: var(--v-space-1) var(--v-space-3); border-radius: var(--v-radius-pill); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); white-space: nowrap; }
  .pa-bizpill.is-needs { background: var(--v-status-danger-soft); color: var(--v-status-danger-text); }
  .pa-bizpill.is-set { background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pa-biz-btn { border: 0; background: transparent; cursor: pointer; border-radius: inherit; }
  .pa-biz:hover { border-color: var(--v-border-strong); }
  .pa-biz:has(.pa-biz-btn:active) { transform: scale(0.98); background: var(--v-surface-2); }
  .pa-biz-chev { grid-area: chev; align-self: center; color: var(--v-text-3); }
  /* Tasks: her 26px boxes, then what I am on with its pill. */
  .pa-stack > .v-stagger-item:empty { display: none; } /* an empty live block renders nothing, not a gap */
  .pa-task { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-1) 0; }
  .pa-task-box { flex: 0 0 auto; position: relative; width: 26px; height: 26px; padding: 0; border-radius: var(--v-radius-sm); border: 2px solid var(--v-border-strong); background: transparent; color: var(--v-text-inverse); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .pa-task-hit { flex: 0 0 auto; width: calc(var(--v-tap) + var(--v-space-1)); height: calc(var(--v-tap) + var(--v-space-1)); margin: calc((26px - var(--v-tap) - var(--v-space-1)) / 2); padding: 0; border: 0; background: transparent; display: grid; place-items: center; cursor: pointer; border-radius: var(--v-radius-sm); }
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

  /* Collected and the team link (portal fixes, M4): the count is the biggest thing on the card. */
  .pa-collected-n { display: flex; align-items: baseline; gap: var(--v-space-3); }
  .pa-cnum { font-family: var(--v-font-display); font-size: 34px; line-height: 38px; font-weight: var(--v-weight-bold); letter-spacing: var(--v-ls-3xl); font-variant-numeric: tabular-nums; }
  .pa-quotes { display: grid; gap: var(--v-space-3); }
  .pa-quote { display: flex; align-items: flex-start; gap: var(--v-space-3); min-width: 0; }
  .pa-quote-i { flex: 0 0 auto; width: 32px; height: 32px; border-radius: var(--v-radius-pill); display: inline-flex; align-items: center; justify-content: center; background: var(--v-surface-3); font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); }
  .pa-quote-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); overflow-wrap: anywhere; }
  .pa-team-row { display: flex; align-items: center; gap: var(--v-space-3); min-height: 44px; min-width: 0; }
  .pa-team-k { flex: 0 0 auto; min-width: 48px; color: var(--v-text-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  /* The team link is never shown raw (portal UX fixes): the host, the path's start and the token's last four, on one line. */
  .pa-team-link { flex: 1 1 auto; min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pa-team-newpin { justify-self: start; }
  .pa-team-pin { flex: 1 1 auto; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-bold); letter-spacing: 0.2em; font-variant-numeric: tabular-nums; }
  .pa-team-actions { display: grid; gap: var(--v-space-2); }

  /* ── The app on a phone, a tablet and a computer (portal fixes, M4; docs/PORTAL-DESIGN.md, "Sizes") ──────────────────────
     Type 32/26/20/17/15/13/11 on the 4pt scale; cards 20, buttons 14, pills round; cards one step lighter than the ground, no
     borders, no shadows (sheets and dialogs keep theirs). The business colour is --pa-brand on the root; the primary is
     --pa-primary only when white reads on it at 4.5:1 (data-primary="brand"), else the kit's own (Visualize Red Deep).
     Message Rob (.pa-msg) stays Visualize red. */
  .pa-root .v-card { border-radius: 20px; border: 0; box-shadow: none; background: var(--v-surface-1); }
  .pa-root .v-btn { border-radius: 14px; }
  .pa-root .v-btn:focus-visible, .pa-root .pa-side-link:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-root[data-primary='brand'] .pa-col .v-btn--primary:not(.pa-msg) { background: var(--pa-primary); border-color: var(--pa-primary); color: var(--v-text-on-red); box-shadow: none; }
  .pa-root[data-primary='brand'] .pa-col .v-btn--primary:not(.pa-msg):hover:not(:disabled) { background: var(--pa-primary); border-color: var(--pa-primary); filter: brightness(1.08); }
  .pa-root[data-primary='brand'] .pa-col .v-btn--primary:not(.pa-msg):active:not(:disabled) { filter: brightness(0.92); }
  /* A primary that belongs to one business (Join, Needs you's top item on Main) wears that business's primary, with the same
     4.5:1 fallback (brandPrimary): .pa-bp carries --pa-bp only when it passes. */
  .pa-root .pa-col .pa-bp[style*='--pa-bp'] .v-btn--primary:not(.pa-msg) { background: var(--pa-bp); border-color: var(--pa-bp); color: var(--v-text-on-red); box-shadow: none; }
  .pa-root .pa-col .pa-bp[style*='--pa-bp'] .v-btn--primary:not(.pa-msg):hover:not(:disabled) { background: var(--pa-bp); border-color: var(--pa-bp); filter: brightness(1.08); }
  .pa-root .pa-col .pa-bp[style*='--pa-bp'] .v-btn--primary:not(.pa-msg):active:not(:disabled) { filter: brightness(0.92); }
  .pa-bp { display: contents; }
  .pa-root[data-brand] .pa-bizbar { background: var(--pa-brand); }
  .pa-root[data-brand] .v-bar { --v-bar-c: var(--pa-brand); }
  /* The current tab: filled, in the business colour when there is one. */
  .pa-root[data-brand] .sh-tab.is-active { color: var(--v-text); }
  .pa-root[data-brand] .sh-tab.is-active .sh-tab-icon { background: color-mix(in srgb, var(--pa-brand) 34%, transparent); }
  .pa-root .sh-tab.is-active .sh-tab-icon svg { fill: currentColor; fill-opacity: 0.18; }
  .pa-pull { display: flex; align-items: flex-end; justify-content: center; overflow: hidden; padding-bottom: var(--v-space-2); }
  .pa-desk-top { display: none; }
  .pa-cols { display: grid; gap: 14px; }
  .pa-cols > .pa-stack { align-content: start; }
  /* A business opened from Main pushes in from the right; Back returns. Off under Reduce motion. */
  .pa-col--push { animation: pa-push var(--v-dur-base) var(--v-ease-out) both; }
  @keyframes pa-push { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
  .pa-screen { animation: pa-rise 160ms var(--v-ease-out) both; }
  @keyframes pa-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .pa-col--push, .pa-screen, .pa-prog-panel { animation: none; } }
  [data-v-motion='reduce'] .pa-col--push, [data-v-motion='reduce'] .pa-screen, [data-v-motion='reduce'] .pa-prog-panel { animation: none; }
  .pa-sheet.v-sheet--bottom { max-height: 88dvh; }

  /* A phone (under 768): one column, 20px sides, 14px between cards; Main's top and a business's top at the spec's sizes. */
  @media (max-width: 767px) {
    .pa-col { padding-left: var(--v-space-5); padding-right: var(--v-space-5); }
    .pa-stack, .pa-skel { gap: 14px; }
    .pa-home-top .v-avatar { width: 40px; height: 40px; }
    .pa-home-name { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
    .pa-hello--main { font-size: 32px; line-height: 38px; font-weight: var(--v-weight-bold); }
    .pa-head .pa-status { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
    .pa-biz-name { font-family: var(--v-font-body); font-size: var(--v-text-md); line-height: var(--v-lh-md); letter-spacing: 0; }
    .pa-biz-head .pa-row-line { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  }
  /* The pill: 64px tall, 22px over the safe area, up to four tabs, Message Rob's 64px round button beside it. */
  .pa-root { --v-tabbar-h: 64px; }
  .pa-root .sh-tabs { display: block; }
  .pa-root .sh-tabs-row { bottom: calc(var(--v-inset-bottom) + 22px); left: 50%; right: auto; width: min(calc(var(--pa-col) - 2 * var(--v-space-4)), calc(100% - 2 * var(--v-space-5))); transform: translateX(-50%); }
  .pa-root .sh-tabs.is-hidden .sh-tabs-row { transform: translate(-50%, calc(100% + var(--v-inset-bottom) + var(--v-space-6))); }
  .pa-root .sh-tab-icon { --v-icon-md: 20px; }
  .pa-root ~ .v-toasts, .pa-root .v-toasts, .v-toasts { top: calc(var(--v-inset-top) + var(--v-space-3)); bottom: auto; }

  /* A tablet (768 to 1023): the content 560 and centred, the pill 480. */
  @media (min-width: 768px) {
    .pa-root { --pa-col: 560px; }
    .pa-col { padding-top: var(--v-space-8); }
    .pa-root .sh-tabs-row { width: min(480px, calc(100% - 2 * var(--v-space-4))); }
    /* On a wider screen the pill sits over the column's red buttons as they pass under it: solid there, so its labels keep 4.5:1. */
    .pa-root .sh-tabs-glass { background: var(--v-surface-1); -webkit-backdrop-filter: none; backdrop-filter: none; }
    .v-toasts { left: 50%; right: auto; transform: translateX(-50%); align-items: center; top: var(--v-space-6); }
  }

  /* A computer (1024 and up): the 264px sidebar, no pill and no Fab, the 64px top bar, content up to 1040 with 32px sides in two
     columns, 8 and 4. A sheet becomes a 520px dialog in the middle; Escape closes it and focus goes back to what opened it. */
  .pa-side { display: none; }
  @media (min-width: 1024px) {
    /* The sidebar's column is its own width (auto), so the content takes what the rail frees. The width snaps (motion is opacity and
       transform only, docs/PORTAL-REVAMP-DECISIONS.md). */
    .pa-root { display: grid; grid-template-columns: auto minmax(0, 1fr); --pa-col: 1040px; --v-tabbar-now: 0px; }
    .pa-root .sh-tabs { display: none; }
    .pa-side { display: flex; flex-direction: column; gap: var(--v-space-5); position: sticky; top: 0; width: 264px; height: 100svh; height: 100dvh; box-sizing: border-box; padding: var(--v-space-6) var(--v-space-4); background: var(--v-surface-1); overflow-x: hidden; overflow-y: auto; }
    .pa-side-top { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
    .pa-side-top .pa-side-me { flex: 1 1 auto; min-width: 0; }
    /* The rail (portal asks, part 5): 72px of icons, each a 48px target with its title and aria-label; the words, the Businesses
       heading and a business's nested tabs step aside, the open business keeps its highlight. */
    .pa-side[data-side-state='rail'] { width: 72px; padding-left: var(--v-space-3); padding-right: var(--v-space-3); }
    /* The column takes what the rail frees (264 less 72): its cap grows by the same 192px, so the content is wider, not only re-centred. */
    .pa-root:has(> .pa-side[data-side-state='rail']) { --pa-col: 1232px; }
    .pa-side[data-side-state='rail'] .pa-side-top { flex-direction: column; }
    .pa-side[data-side-state='rail'] .pa-side-me { padding: 0; justify-content: center; }
    .pa-side[data-side-state='rail'] .pa-side-name, .pa-side[data-side-state='rail'] .pa-side-text, .pa-side[data-side-state='rail'] .pa-side-h { display: none; }
    .pa-side[data-side-state='rail'] .pa-side-link { justify-content: center; padding-left: 0; padding-right: 0; }
    .pa-side[data-side-state='rail'] .pa-side-list .pa-count { position: absolute; top: 0; right: 0; min-width: 18px; height: 18px; line-height: 18px; padding: 0 var(--v-space-1); }
    .pa-side[data-side-state='rail'] .pa-side-foot { justify-items: center; }
    .pa-side[data-side-state='rail'] .pa-side-foot .pa-side-link { width: var(--v-tap); }
    .pa-side-me { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: 0 var(--v-space-2); }
    .pa-side-name { min-width: 0; font-weight: var(--v-weight-semibold); font-size: var(--v-text-md); line-height: var(--v-lh-md); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pa-side-nav { display: grid; gap: var(--v-space-1); align-content: start; flex: 1 1 auto; }
    .pa-side-h { margin: var(--v-space-4) var(--v-space-2) var(--v-space-1); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
    .pa-side-list, .pa-side-tabs { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-1); }
    .pa-side-tabs .pa-side-tabs, .pa-side-list .pa-side-tabs { padding-left: var(--v-space-6); margin-top: var(--v-space-1); }
    .pa-side-link { position: relative; display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: var(--v-space-2) var(--v-space-3); box-sizing: border-box;
      border: 0; border-radius: 14px; background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; cursor: pointer;
      transition: background var(--v-dur-fast) var(--v-ease-out), color var(--v-dur-fast) var(--v-ease-out); }
    .pa-side-link:hover { background: var(--v-surface-2); color: var(--v-text); }
    .pa-side-link:active { transform: scale(0.98); }
    .pa-side-link.is-open { color: var(--v-text); font-weight: var(--v-weight-semibold); }
    .pa-side-link.is-on { background: var(--v-surface-2); color: var(--v-text); font-weight: var(--v-weight-semibold); }
    .pa-side-link.is-on::before { content: ''; position: absolute; left: 0; top: var(--v-space-2); bottom: var(--v-space-2); width: 4px; border-radius: var(--v-radius-pill); background: var(--pa-brand, var(--v-red)); }
    .pa-side-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pa-side-foot { display: grid; gap: var(--v-space-1); }
    .pa-side-foot .v-btn--ghost { justify-content: flex-start; }
    .pa-col { width: 100%; max-width: var(--pa-col); padding: 0 var(--v-space-8) var(--v-space-8); }
    .pa-root .pa-allbiz, .pa-root .pa-head > .pa-home-top, .pa-root .pa-you-btn { display: none; }
    .pa-desk-top { display: flex; align-items: center; gap: var(--v-space-3); min-height: 64px; margin-bottom: var(--v-space-4); }
    .pa-desk-head { flex: 1 1 auto; min-width: 0; display: grid; }
    .pa-desk-label { margin: 0; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); }
    /* One H1 on a computer: the top bar's (the greeting on Main, the short name on a business), so the in page heads step aside. */
    .pa-root .pa-head .pa-hello, .pa-root .pa-biz-head { display: none; }
    .pa-desk-title { flex: 1 1 auto; min-width: 0; margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pa-root:not(.is-focused) .pa-top { display: none; }
    .pa-root.is-focused .pa-col { padding-top: var(--v-space-6); }
    .pa-cols { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start; gap: var(--v-space-6); }
    .pa-bizlist { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .v-sheet.pa-sheet.v-sheet--side { top: 50%; left: 50%; right: auto; bottom: auto; height: auto; max-height: min(88dvh, 760px); width: 520px !important; transform: translate(-50%, -50%); border: 0; border-radius: 20px; animation: pa-dialog var(--v-dur-base) var(--v-ease-out) both; }
    .v-sheet.pa-sheet.v-sheet--side.is-closing { animation: pa-dialog var(--v-dur-fast) var(--v-ease-out) reverse both; }
    .v-sheet.pa-sheet.v-sheet--side .v-sheet-body { overflow-y: auto; }
    @keyframes pa-dialog { from { opacity: 0; transform: translate(-50%, -48%); } to { opacity: 1; transform: translate(-50%, -50%); } }
  }
  @media (min-width: 1024px) and (prefers-reduced-motion: reduce) { .v-sheet.pa-sheet.v-sheet--side { animation: none; } }
  @media (prefers-reduced-motion: reduce) { .pa-root .sh-tabs-row { transition: none; } }
  [data-v-motion='reduce'] .pa-root .sh-tabs-row { transition: none; }

  /* ── The dashboard (portal revamp 2, docs/PORTAL-REVAMP-DECISIONS.md) ─────────────────────────────────────────────────────
     One gray scale, the four layers the tokens already hold: the page is --v-ground, a card one step up (--v-surface-1), what is
     raised inside a card (a segmented track, a hover, the arrow, the current side row) one more (--v-surface-2), and --v-surface-3
     above that. No borders, no shadows, no gradients on a card. 24px cards with a 20px inner edge that every title, row and button
     shares. The accent is the business colour, else Visualize red. */
  .pa-root { --pa-accent: var(--pa-brand, var(--v-red)); --pa-edge: var(--v-space-5); }
  .pa-root .v-card { border-radius: 24px; }
  .pa-sec { padding: var(--pa-edge); gap: var(--v-space-4); }
  .pa-sec-h { font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); }
  /* A card's one action: a round 36px arrow at the header's right, inside a 44px target. Its circle ends on the 20px edge. */
  .pa-arrow { flex: 0 0 auto; position: relative; width: var(--v-tap); height: var(--v-tap); margin: -10px calc(-1 * var(--v-space-1)) -10px 0; padding: 0; border: 0; border-radius: var(--v-radius-pill);
    display: inline-grid; place-items: center; background: transparent; color: var(--v-text); cursor: pointer; text-decoration: none; }
  .pa-arrow-dot { width: 36px; height: 36px; border-radius: var(--v-radius-pill); background: var(--v-surface-2); display: inline-grid; place-items: center; transition: transform var(--v-dur-fast) var(--v-ease-out); }
  .pa-arrow:hover .pa-arrow-dot { background: var(--v-surface-3); }
  .pa-arrow:active .pa-arrow-dot { transform: scale(0.94); }
  .pa-arrow:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 0; }
  /* A business's tile (its logo, else its initials on its colour) and All businesses' 2x2 grid. */
  .pa-tile-all { background: var(--v-surface-3); color: var(--v-text); }
  /* The segmented control on the dashboard: a round track one step up, the chosen option one more, no ring. */
  .pa-root .v-seg { border: 0; border-radius: var(--v-radius-pill); background: var(--v-surface-2); }
  .pa-root .v-seg-opt { border-radius: var(--v-radius-pill); white-space: nowrap; }
  .pa-root .v-seg-opt.is-on { background: var(--v-surface-3); box-shadow: none; }
  /* The segmented progress: one segment per stage, done in the accent, the current one 40 percent filled, the rest the track. */
  .pa-segbar { list-style: none; margin: 0; padding: 0; display: flex; gap: var(--v-space-1); }
  .pa-segbar-i { flex: 1 1 0; min-width: 0; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); overflow: hidden; }
  .pa-segbar-f { display: block; width: 0; height: 100%; border-radius: inherit; background: var(--pa-accent); }
  .pa-segbar-i.is-done .pa-segbar-f { width: 100%; }
  .pa-segbar-i.is-now .pa-segbar-f { width: 40%; }
  /* Money: big dollars, the cents small and dimmed. */
  .pa-money { margin: 0; font-family: var(--v-font-display); font-size: 34px; line-height: 40px; font-weight: var(--v-weight-bold); letter-spacing: -0.02em; font-variant-numeric: tabular-nums slashed-zero; white-space: nowrap; }
  .pa-money-c { font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text-2); letter-spacing: 0; }
  /* A row's right end: an amount over its state, right aligned, tabular. */
  .pa-row-end { flex: 0 0 auto; margin-left: auto; display: grid; justify-items: end; gap: 2px; text-align: right; font-variant-numeric: tabular-nums slashed-zero; }
  .pa-row-amt { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); white-space: nowrap; }
  /* An empty state: a small icon tile and one line, centred. Never an illustration. */
  .pa-empty { display: grid; justify-items: center; gap: var(--v-space-3); padding: var(--v-space-4) 0; text-align: center; }
  .pa-empty-i { width: var(--v-tap); height: var(--v-tap); border-radius: 14px; background: var(--v-surface-2); color: var(--v-text-2); display: inline-grid; place-items: center; }
  .pa-empty-t { margin: 0; max-width: 32ch; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  /* Button labels never wrap; on a phone a wrapped group stretches to full rows rather than ragged ones. */
  .pa-root .v-btn { white-space: nowrap; max-width: 100%; }
  .pa-root .v-btn-inner { min-width: 0; max-width: 100%; }
  .pa-root .v-btn-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (max-width: 767px) { .pa-actions > .v-btn { flex: 1 1 auto; } }
  /* Codes, IDs and numbers: tabular, slashed zeros. */
  .pa-num, .pa-team-pin, .pa-swatch-hex, .pa-cnum, .pa-feed-at, .pa-count { font-variant-numeric: tabular-nums slashed-zero; }
  /* A testimonial hangs its opening mark outside the text column. */
  .pa-quote-text { padding-left: 0.42em; text-indent: -0.42em; }
  .pa-quote-text::before { content: '\\201C'; }
`;
