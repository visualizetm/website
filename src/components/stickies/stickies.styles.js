/* The look of a note (stickies job; desktop job, part 6), read by the layer once for every frame. A floating note is one sheet of paper
 * in its colour with the ink on it (6.1:1 or more on every colour, both themes); on a phone's sheet the paper is the words alone. */
export const stickyStyles = `
  .skc { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .skc-head { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); }
  .skc-title { margin: 0; flex: 1 1 auto; min-width: 0; font-family: var(--v-font-display); font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-bold); color: var(--v-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .skc-chip { flex: 0 0 auto; display: flex; align-items: center; }
  /* The SaveChip sits in the composer's head here, not floating over the page. */
  .skc-chip .sb-bar { position: static; transform: none; box-shadow: none; border: 0; background: transparent; padding: 0; transition: opacity var(--v-dur-fast) var(--v-ease-out); }
  .skc-chip .sb-msg { font-size: var(--v-text-sm); font-weight: var(--v-weight-medium, 500); color: var(--v-text-3); white-space: nowrap; }
  .skc-chip .sb-chip.is-failed .sb-msg { color: var(--v-status-danger-text); }
  .skc-note { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .skc-note, .skf, .skt { --skc-paper: var(--v-sticky-yellow); }
  .skc-note.is-pink, .skf.is-pink, .skt.is-pink { --skc-paper: var(--v-sticky-pink); } .skc-note.is-blue, .skf.is-blue, .skt.is-blue { --skc-paper: var(--v-sticky-blue); }
  .skc-note.is-green, .skf.is-green, .skt.is-green { --skc-paper: var(--v-sticky-green); } .skc-note.is-gray, .skf.is-gray, .skt.is-gray { --skc-paper: var(--v-sticky-gray); }
  .skc-text .v-field-shell { background: var(--skc-paper); border-color: transparent; transition: background-color var(--v-dur-base) var(--v-ease-out); }
  .skc-text .v-field-control { color: var(--v-sticky-ink); font-size: var(--v-text-md); line-height: var(--v-lh-md); resize: none; }
  .skc-text .v-field-control::placeholder { color: var(--v-sticky-ink); opacity: 0.84; }
  .skc-text .v-field-shell:focus-within { border-color: var(--v-border-focus); }
  .skc-colours { display: flex; gap: var(--v-space-1); flex-wrap: wrap; }
  .skc-dot { width: var(--v-tap); height: var(--v-tap); display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; background: transparent; border-radius: var(--v-radius-pill); cursor: pointer; }
  .skc-dot:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 0; }
  .skc-dot-in { width: 28px; height: 28px; border-radius: var(--v-radius-pill); display: inline-flex; align-items: center; justify-content: center; color: var(--v-sticky-ink); box-shadow: 0 0 0 1px var(--v-border-strong); transition: transform var(--v-dur-fast) var(--v-ease-out); }
  .skc-dot.is-on .skc-dot-in { box-shadow: 0 0 0 2px var(--v-surface-2), 0 0 0 4px var(--v-text); }
  .skc-dot.is-yellow .skc-dot-in { background: var(--v-sticky-yellow); } .skc-dot.is-pink .skc-dot-in { background: var(--v-sticky-pink); }
  .skc-dot.is-blue .skc-dot-in { background: var(--v-sticky-blue); } .skc-dot.is-green .skc-dot-in { background: var(--v-sticky-green); }
  .skc-dot.is-gray .skc-dot-in { background: var(--v-sticky-gray); }
  .skc-tools .skc-colours { gap: 0; }
  .skc-tools { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-1); }
  .skc-attach { display: flex; align-items: center; gap: var(--v-space-2); width: 100%; min-height: var(--v-tap); padding: 0 var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-1); color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; cursor: pointer; }
  .skc-attach:hover { background: var(--v-surface-3); }
  .skc-attach:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .skc-attach-k { flex: 0 0 auto; font-weight: var(--v-weight-bold); color: var(--v-text); }
  .skc-attach-v { flex: 1 1 auto; min-width: 0; color: var(--v-text-2); }
  .skc-pick { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .skc-group { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .skc-group-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .skc-hint { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .skc-opt { display: flex; align-items: center; gap: var(--v-space-2); width: 100%; min-height: var(--v-tap); padding: var(--v-space-1) var(--v-space-3); border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-text); font: inherit; text-align: left; cursor: pointer; }
  .skc-opt:hover { background: var(--v-surface-3); }
  .skc-opt:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .skc-opt.is-on { background: var(--v-surface-3); }
  .skc-opt-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
  .skc-opt-t { font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .skc-opt-s { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .skc-opt-check { color: var(--v-red-highlight); flex: 0 0 auto; }

  /* ---- On the screen: over the pages, under every sheet, dialog, menu and toast. The layer takes no pointer; a note does. ---- */
  .skl { position: fixed; inset: 0; z-index: calc(var(--v-z-sheet) - 1); pointer-events: none; }
  .skf { position: absolute; left: 0; top: 0; gap: 0; pointer-events: auto; color: var(--v-sticky-ink); }
  .skf[data-glide] { transition: transform var(--v-dur-base) var(--v-ease-out); }
  .skf[data-drag] { cursor: grabbing; }
  .skf-paper { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; background: var(--skc-paper); border-radius: var(--v-radius-md); box-shadow: var(--v-shadow-3); overflow: hidden;
    transition: background-color var(--v-dur-base) var(--v-ease-out); animation: skf-in var(--v-dur-base) var(--v-ease-out) both; }
  @keyframes skf-in { from { opacity: 0; } to { opacity: 1; } }
  .skf-head { display: flex; align-items: center; flex: 0 0 auto; height: var(--v-tap); min-width: 0; }
  .skf:not(.is-folded) .skf-head { box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--v-sticky-ink) 24%, transparent); }
  .skf-bar { flex: 1 1 auto; min-width: var(--v-tap); height: 100%; display: flex; align-items: center; padding: 0 var(--v-space-1) 0 var(--v-space-3); border: 0; background: transparent; color: inherit; font: inherit; text-align: left;
    cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
  .skf[data-drag] .skf-bar { cursor: grabbing; }
  .skf-words { min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-bold); }
  .skf-in { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; }
  .skf-in .skc-note { flex: 1 1 auto; min-height: 0; gap: 0; }
  .skf-in .skc-text { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .skf-in .skc-text .v-field-shell { flex: 1 1 auto; min-height: 0; padding: 0; background: transparent; border: 0; border-radius: 0; box-shadow: none; }
  .skf-in .skc-text .v-field-shell:focus-within { box-shadow: none; }
  .skf-in .skc-text .v-field-control { height: 100%; min-height: 0; padding: var(--v-space-2) var(--v-space-3); }
  .skf-in .skc-tools { flex: 0 0 auto; padding: 0 var(--v-space-1); }
  .skf-in .skc-colours { flex-wrap: nowrap; gap: 0; }
  .skf-in .skc-dot-in { width: 22px; height: 22px; box-shadow: 0 0 0 1px color-mix(in srgb, var(--v-sticky-ink) 50%, transparent); }
  .skf-in .skc-dot.is-on .skc-dot-in { box-shadow: 0 0 0 2px var(--skc-paper), 0 0 0 4px var(--v-sticky-ink); }
  .skf-in .skc-attach { flex: 0 0 auto; border: 0; border-radius: 0; background: transparent; color: inherit; box-shadow: inset 0 1px 0 color-mix(in srgb, var(--v-sticky-ink) 24%, transparent); }
  .skf-in .skc-attach:hover { background: color-mix(in srgb, var(--v-sticky-ink) 12%, transparent); }
  .skf-in .skc-attach-k, .skf-in .skc-attach-v { color: inherit; }
  /* The picker is a list to read, so it is the app's own surface under the paper's bar. */
  .skf-in .skc-pick { flex: 1 1 auto; padding: var(--v-space-3); background: var(--v-surface-2); color: var(--v-text); }
  .skf .v-ibtn { color: inherit; border-radius: var(--v-radius-md); }
  .skf .skf-in .skc-pick .v-ibtn { color: var(--v-text-2); }
  .skf-head .v-ibtn:hover, .skf-in .skc-tools .v-ibtn:hover { background: color-mix(in srgb, var(--v-sticky-ink) 12%, transparent); color: inherit; }
  .skf-head .v-ibtn.is-active, .skf-head .v-ibtn.is-active:hover { background: var(--v-sticky-ink); color: var(--skc-paper); background-clip: content-box; padding: 5px; border-radius: var(--v-radius-md); }
  .skf .skc-chip .sb-msg, .skf .skc-chip .sb-chip.is-failed .sb-msg { color: inherit; font-size: var(--v-text-sm); }
  /* The ring on paper is the ink, drawn inside: the kit's red one falls under 3:1 there and the paper would cut it. */
  .skf-bar:focus-visible, .skf-head .v-ibtn:focus-visible, .skf-in .skc-tools .v-ibtn:focus-visible, .skf-in .skc-attach:focus-visible, .skf-in .skc-dot:focus-visible { outline: 2px solid var(--v-sticky-ink); outline-offset: -3px; }
  /* ---- A phone: a tab on the edge. The target is 44 wide, the colour on it narrower, so it hides little and never covers a bar. ---- */
  .skt { position: absolute; left: 0; top: 0; width: 44px; height: 48px; padding: 0; border: 0; background: transparent; display: flex; pointer-events: auto; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  .skt.is-right { justify-content: flex-end; }
  .skt-in { width: 28px; height: 100%; display: inline-flex; align-items: center; justify-content: center; background: var(--skc-paper); color: var(--v-sticky-ink); box-shadow: var(--v-shadow-2); animation: skf-in var(--v-dur-base) var(--v-ease-out) both; }
  .skt.is-right .skt-in { border-radius: var(--v-radius-md) 0 0 var(--v-radius-md); }
  .skt.is-left .skt-in { border-radius: 0 var(--v-radius-md) var(--v-radius-md) 0; }
  .skt[data-drag] .skt-in { width: 40px; border-radius: var(--v-radius-md); }
  .skt.is-all .skt-in { background: var(--v-surface-3); color: var(--v-text); }
  .skt:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-md); }
  /* The hide and show control: in the top bar from 1100px, a tab on the edge under it. */
  @media (max-width: 1099px) { .sh-top .skn { display: none; } }
  @media (min-width: 1100px) { .skt.is-narrow { display: none; } }
  /* A note is for his screen, never for paper. */
  @media print { .skl { display: none !important; } }
`;
