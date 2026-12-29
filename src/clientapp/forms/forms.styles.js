/* Custom forms, the client app's styles (custom forms job, subagent C). --v-* tokens only, dark only, read under the portal's
 * .lay-root (or the preview's own) with data-v-type="crm". Every target 44px or taller; motion through --v-dur and --v-ease,
 * which the kit sets to zero under Reduce motion. */
export const formStyles = `
  /* The Home card: one row per open form, its one button. */
  .fm-item { display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-3) 0; }
  .fm-item-text { flex: 1 1 auto; min-width: 0; display: grid; gap: var(--v-space-1); }
  .fm-item-due { display: flex; }
  .fm-item-btn { flex: 0 0 auto; }
  .fm-clamp { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  .fm-home-error { padding: 0; }

  /* The form: the head, the groups, the questions, the foot. */
  .fm-title { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .fm-meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2) var(--v-space-3); }
  .fm-round { margin: 0; padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .fm-round.is-over { background: var(--v-red-soft); }
  .fm-note { margin: 0; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .fm-group { gap: var(--v-space-4); scroll-margin-top: var(--v-space-6); }
  .fm-remove { flex: 0 0 auto; min-height: var(--v-tap); }
  .fm-q { display: grid; gap: var(--v-space-2); min-width: 0; scroll-margin-top: var(--v-space-8); scroll-margin-bottom: var(--v-space-8); }
  .fm-q--set { margin: 0; padding: 0; border: 0; }
  .fm-q-label { padding: 0; margin: 0 0 var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fm-req { color: var(--v-red-highlight); }
  /* The kit's field labels read like the other questions here: sentence case, the same size. */
  .fm-q .v-field-label { text-transform: none; letter-spacing: normal; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fm-reply .v-field-label { text-transform: none; letter-spacing: normal; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }
  .fm-q-hint { margin: 0; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .fm-q--set.has-error .fm-opt, .fm-q--set.has-error .v-chip { border-color: var(--v-status-danger-text); }

  /* Multiple choice and checkboxes: large options, one tap each. */
  .fm-opts { display: grid; gap: var(--v-space-2); }
  .fm-opt { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-2) var(--v-space-3); box-sizing: border-box;
    border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); cursor: pointer;
    font-size: var(--v-text-md); line-height: var(--v-lh-md);
    transition: border-color var(--v-dur-fast) var(--v-ease-out), background var(--v-dur-fast) var(--v-ease-out); }
  .fm-opt.is-on { border-color: var(--v-red); background: var(--v-red-soft); }
  .fm-opt.is-off { cursor: default; opacity: 0.7; }
  /* The native radio covers the whole row (the 44px target is the row, as the input itself), drawn as a dot beside the text. */
  .fm-opt { position: relative; }
  .fm-opt input[type=radio] { position: absolute; inset: -1px; width: calc(100% + 2px); height: calc(100% + 2px); margin: 0; opacity: 0; cursor: inherit; }
  .fm-opt-dot { flex: 0 0 auto; width: 22px; height: 22px; border-radius: var(--v-radius-pill); background: var(--v-surface-2); border: 1px solid var(--v-border-strong); box-sizing: border-box; transition: border var(--v-dur-fast) var(--v-ease-out); }
  .fm-opt.is-on .fm-opt-dot { border: 7px solid var(--v-red); background: var(--v-text); }
  .fm-opt:has(input:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .fm-opt-text { min-width: 0; overflow-wrap: anywhere; }
  .fm-opt--check { padding: 0 var(--v-space-3); }
  .fm-check { width: 100%; }
  .fm-chips .v-chip { min-height: var(--v-tap); }

  /* Photos: thumbnails with Remove, then the add button and the count. */
  .fm-files { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: var(--v-space-2); }
  .fm-file { position: relative; }
  .fm-thumb { display: block; aspect-ratio: 1 / 1; border-radius: var(--v-radius-md); overflow: hidden; background: var(--v-surface-2); border: 1px solid var(--v-border); }
  .fm-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .fm-file .fm-file-x { position: absolute; top: var(--v-space-1); right: var(--v-space-1); border-radius: var(--v-radius-pill); }
  .fm-file-add { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-3); }

  /* A color and its hex. */
  .fm-color { display: flex; align-items: center; gap: var(--v-space-3); }
  .fm-color-in { width: var(--v-tap); height: var(--v-tap); padding: 2px; box-sizing: border-box; border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); cursor: pointer; }
  .fm-color-in:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .fm-color-hex { font-variant-numeric: tabular-nums; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }

  .fm-add { min-height: var(--v-tap); }
  .fm-foot { display: grid; gap: var(--v-space-2); }

  /* Your requests. */
  .fm-req-row { display: grid; gap: var(--v-space-2); padding: var(--v-space-3) 0; }
  .fm-req-top { display: flex; align-items: flex-start; gap: var(--v-space-3); }
  .fm-req-status { flex: 0 0 auto; }
  .fm-asked { margin: 0; padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); overflow-wrap: anywhere; }
  .fm-asked-who { font-weight: var(--v-weight-semibold); }
  .fm-said { margin: 0; overflow-wrap: anywhere; }
  .fm-reply { display: grid; gap: var(--v-space-2); }
  .fm-reply-send { justify-self: start; min-height: var(--v-tap); }
  .fm-more { justify-self: start; min-height: var(--v-tap); }

  /* Portal asks job: the save chip beside a title, section headings in a form, how far she is on Home, an ask's own card. */
  .fm-title-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--v-space-1) var(--v-space-3); }
  .fm-chip { flex: 0 0 auto; min-height: 1em; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); }
  .fm-chip.is-failed { color: var(--v-status-danger-text); }
  .fm-sec-h { margin: var(--v-space-3) 0 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .fm-sec-h:first-child { margin-top: 0; }
  .fm-bar { margin-top: var(--v-space-1); }
  .fm-bar .v-bar-pct { display: none; }
  .fm-bar .v-bar-row { font-weight: var(--v-weight-regular); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .fm-ask-q { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .fm-ask .v-field-label { text-transform: none; letter-spacing: normal; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }

  /* Inline forms job: a form drawn and answered on her portal page. The questions keep to one column 640px wide on a computer;
     a section is a 44px button row (its title, "2 of 4", the chevron) over its questions, one open at a time. Nothing moves but
     colour, and that through --v-dur, which Reduce motion sets to zero. */
  .fm-inline { scroll-margin-top: var(--v-space-6); }
  .fm-inline-in { display: grid; gap: var(--v-space-3); min-width: 0; }
  .fm-count { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-variant-numeric: tabular-nums; }
  .fm-qs { display: grid; gap: var(--v-space-4); width: 100%; max-width: 640px; min-width: 0; }
  .fm-igroup { display: grid; gap: var(--v-space-4); min-width: 0; scroll-margin-top: var(--v-space-6); }
  .fm-igroup + .fm-igroup { padding-top: var(--v-space-4); border-top: 1px solid var(--v-border); }
  .fm-igroup-h { margin: 0; flex: 1 1 auto; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fm-secs { display: grid; gap: var(--v-space-2); min-width: 0; }
  .fm-sec { border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); min-width: 0; }
  .fm-sec-row { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: var(--v-space-2) var(--v-space-3);
    box-sizing: border-box; border: 0; background: none; color: var(--v-text); font: inherit; text-align: left; cursor: pointer; border-radius: var(--v-radius-md);
    transition: background var(--v-dur-fast) var(--v-ease-out); }
  .fm-sec-row:hover { background: var(--v-surface-3); }
  .fm-sec-row:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .fm-sec-title { flex: 1 1 auto; min-width: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .fm-sec-n { flex: 0 0 auto; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-variant-numeric: tabular-nums; }
  .fm-sec-row.has-error .fm-sec-n { color: var(--v-status-danger-text); }
  .fm-sec-chev { flex: 0 0 auto; color: var(--v-text-2); }
  .fm-sec-body { display: grid; gap: var(--v-space-4); padding: var(--v-space-1) var(--v-space-3) var(--v-space-4); min-width: 0; }
  .fm-sec-body[hidden] { display: none; }
  .fm-inline-foot { max-width: 640px; }
  /* Portal next: a form on a page starts as one closed row and opens in its place; what is collected and the team link sit under it
     while it is open. Closed, it stays in the page but hidden, so its row reads the count as they left it. */
  .fm-block, .fm-open { display: grid; grid-template-columns: minmax(0, 1fr); gap: inherit; min-width: 0; }
  .fm-open[hidden] { display: none; }
  .fm-block:focus { outline: none; }
  .fm-block:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; border-radius: var(--v-radius-lg); }
  .frow { min-height: 60px; }
  .frow .pa-row-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .frow-go { flex: 0 0 auto; color: var(--v-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); }
  .frow .pa-chev { flex: 0 0 auto; }
  .fm-foot-links { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .fm-foot-links > .v-btn { flex: 1 1 auto; min-height: var(--v-tap); }
  .fm-sec-bad { flex: 0 0 auto; color: var(--v-status-danger-text); }
  .fm-upload { font-variant-numeric: tabular-nums; }
  /* The full screen: the sections' card, and the two buttons in the frame's bar. A long label takes its own line, the filled one first. */
  .pa-root .fm-sendbar { flex-wrap: wrap-reverse; }
  .pa-root .fm-sendbar .v-btn { min-width: max-content; }
  /* An ask on its own screen: the question is the screen's heading. */
  .fm-askpage { gap: var(--v-space-5); }
  .fm-askpage-q { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; text-wrap: pretty; }
  .fm-askpage .v-field-label { text-transform: none; letter-spacing: normal; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }

  /* Her tasks: what I am on, read only, a circle filled when done; the Add task sheet. */
  .tk-rob { display: flex; align-items: center; gap: var(--v-space-3); min-height: var(--v-tap); padding: var(--v-space-1) 0; }
  .tk-dot { flex: 0 0 auto; width: 18px; height: 18px; margin: 0 var(--v-space-1); border-radius: var(--v-radius-pill); border: 2px solid var(--v-border-strong); box-sizing: border-box; }
  .tk-rob.is-done .tk-dot { background: var(--v-status-booked-solid); border-color: var(--v-status-booked-solid); }
  .tk-rob.is-done .pa-row-title { color: var(--v-text-2); }
  .tk-sheet { display: grid; gap: var(--v-space-4); }
  .tk-sheet .v-field-label { text-transform: none; letter-spacing: normal; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }
  .tk-who { margin: 0; padding: 0; border: 0; min-width: 0; }
`;
