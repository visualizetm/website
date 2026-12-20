/* The portal revamp 2's switcher styles (docs/PORTAL-REVAMP-DECISIONS.md): the business switcher, the side menu and the page
 * frame. --v-* tokens only, dark only, read under .pa-root (the switcher's menu and sheet are portaled, so their rules are not). The
 * neutrals are the four layers: the page --v-ground, the side menu --v-surface-1, the current row and the menu --v-surface-2, a
 * hover inside the menu --v-surface-3. No shadows, no gradients; motion is opacity and transform only, none under Reduce motion. */
export const switcherStyles = `
  /* The switcher: the tile, the name at 17/600 on one line, the up and down chevron. One 44px button, or plain text alone. */
  .pa-switch { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; min-height: var(--v-tap); box-sizing: border-box; color: var(--v-text); }
  .pa-switch--plain { padding: 0 var(--v-space-2); }
  .pa-switch-btn { margin: 0; padding: 0 var(--v-space-2); border: 0; border-radius: 14px; background: transparent; font: inherit; text-align: left; cursor: pointer;
    -webkit-tap-highlight-color: transparent; transition: background var(--v-dur-fast) var(--v-ease-out), transform var(--v-dur-fast) var(--v-ease-out); }
  .pa-switch-btn:hover, .pa-switch-btn[aria-expanded='true'] { background: var(--v-surface-2); }
  .pa-switch-btn:active { transform: scale(0.98); }
  .pa-switch-btn:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-switch .pa-badge { border-radius: 8px; }
  .pa-badge--glyph::before { content: attr(data-initials); }
  .pa-switch-name { flex: 1 1 auto; min-width: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pa-switch-chev { flex: 0 0 auto; color: var(--v-text-2); }

  /* The list: the menu on a computer, the sheet on a phone. Each item a 44px row: tile, name, the waiting count, the check. */
  .pa-switch-menu { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .pa-switch-item { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: var(--v-space-2) var(--v-space-3); box-sizing: border-box;
    border: 0; border-radius: 12px; background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; cursor: pointer;
    -webkit-tap-highlight-color: transparent; transition: background var(--v-dur-fast) var(--v-ease-out); }
  .pa-switch-item:hover { background: var(--v-surface-3); }
  .pa-switch-item:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .pa-switch-item.is-on { font-weight: var(--v-weight-semibold); }
  .pa-switch-item .pa-badge { border-radius: 8px; }
  .pa-switch-iname { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pa-switch-n { flex: 0 0 auto; color: var(--v-text-2); font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums slashed-zero; text-align: right; }
  .pa-switch-check { flex: 0 0 auto; width: 18px; height: 18px; display: inline-grid; place-items: center; color: var(--v-text); }
  .v-pop.pa-switch-pop { padding: var(--v-space-1); border-radius: 16px; background: var(--v-surface-2); border: 1px solid var(--v-border-strong); box-shadow: none; }
  .v-sheet.pa-switch-sheet .pa-switch-item:hover { background: var(--v-surface-2); }
  /* In the sheet the tiles sit on the title's edge: the rows' own padding is pulled back. */
  .v-sheet.pa-switch-sheet .pa-switch-menu { margin: 0 calc(-1 * var(--v-space-3)); }
  @media (prefers-reduced-motion: reduce) { .v-pop.pa-switch-pop { animation: none; } .pa-switch-btn, .pa-switch-item { transition: none; } }
  [data-v-motion='reduce'] .v-pop.pa-switch-pop { animation: none; }

  /* Under 1024: the top bar of a tab root is the switcher on the left and her avatar on the right. The tile sits on the column's
     edge (the button's own padding pulled back). */
  .pa-phone-top { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); margin: 0 0 var(--v-space-4) calc(-1 * var(--v-space-2)); }
  .pa-phone-top .pa-switch { flex: 0 1 auto; max-width: calc(100% - var(--v-tap) - var(--v-space-2)); }
  .pa-phone-top .pa-you-btn { margin-left: auto; }

  /* The page head: one h1 (30px, 34 on a computer) and one plain line under it. */
  .pa-page-head { display: grid; gap: var(--v-space-1); margin: 0 0 var(--v-space-5); min-width: 0; }
  .pa-root .pa-page-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-3xl); line-height: 36px; letter-spacing: var(--v-ls-3xl); font-weight: var(--v-weight-bold); overflow-wrap: anywhere; }
  .pa-root .pa-page-line { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-regular); }

  /* A computer (1024 and up): the 64px top bar (the breadcrumb on the left; the alerts bell and her avatar on the right), the page
     head at 34px, and the side menu. */
  @media (min-width: 1024px) {
    .pa-desk-top { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); height: 64px; min-height: 64px; margin: 0 0 var(--v-space-3); }
    .pa-crumb { min-width: 0; }
    .pa-crumb-list { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
    .pa-crumb-place { min-width: 0; color: var(--v-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pa-crumb-sep { flex: 0 0 auto; color: var(--v-text-3); }
    .pa-crumb-page { flex: 0 0 auto; color: var(--v-text); font-weight: var(--v-weight-semibold); white-space: nowrap; }
    .pa-desk-end { flex: 0 0 auto; display: flex; align-items: center; gap: var(--v-space-2); }
    .pa-root .pa-page-title { font-size: 34px; line-height: 40px; }
    .pa-page-head { margin-bottom: var(--v-space-6); }

    /* The side menu: 264px open, a 72px rail folded; one surface step under the current row. Its width snaps. */
    .pa-side { display: flex; flex-direction: column; gap: var(--v-space-5); position: sticky; top: 0; width: 264px; height: 100svh; height: 100dvh; box-sizing: border-box;
      padding: var(--v-space-5) var(--v-space-3); background: var(--v-surface-1); overflow-x: hidden; overflow-y: auto; }
    .pa-side-top { display: flex; align-items: center; gap: 0; min-width: 0; }
    /* The switcher's tile sits on the rows' edge (12px in), the chevron close to the name, so All businesses reads whole. */
    .pa-side-top .pa-switch { flex: 1 1 auto; gap: var(--v-space-2); padding: 0 0 0 var(--v-space-3); }
    .pa-side-top .pa-switch-chev { margin-left: calc(-1 * var(--v-space-1)); }
    .pa-side-toggle { flex: 0 0 auto; }
    .pa-side-nav { display: grid; gap: var(--v-space-1); align-content: start; flex: 1 1 auto; }
    .pa-side-tabs, .pa-side-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-1); }
    .pa-side-h { margin: var(--v-space-5) var(--v-space-3) var(--v-space-1); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
    .pa-side-link { position: relative; display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: var(--v-space-2) var(--v-space-3); box-sizing: border-box;
      border: 0; border-radius: 14px; background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; cursor: pointer;
      transition: background var(--v-dur-fast) var(--v-ease-out), color var(--v-dur-fast) var(--v-ease-out); }
    .pa-side-link:hover { background: var(--v-surface-2); color: var(--v-text); }
    .pa-side-link:active { transform: scale(0.98); }
    .pa-side-link:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
    .pa-side-link.is-on { background: var(--v-surface-2); color: var(--v-text); font-weight: var(--v-weight-semibold); }
    .pa-side-biz .pa-badge { border-radius: 8px; }
    .pa-side-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pa-side-n { flex: 0 0 auto; margin-left: auto; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums slashed-zero; text-align: right; }
    .pa-side-foot { display: grid; gap: var(--v-space-2); }
    .pa-side-note { margin: 0 0 var(--v-space-2); padding: var(--v-space-4); border-radius: 16px; background: var(--v-surface-2); display: grid; gap: var(--v-space-1); min-width: 0; }
    .pa-side-note-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
    .pa-side-note-t { margin: 0; color: var(--v-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .pa-side-note-at { margin: 0; color: var(--v-text-2); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
    .pa-side-foot .pa-side-msg.pa-msg, .pa-side-foot .pa-side-msg.pa-msg:hover, .pa-side-foot .pa-side-msg.pa-msg:active { box-shadow: none; }
    .pa-side-foot .pa-side-msg.v-btn { width: 100%; justify-content: center; }
    @media (prefers-reduced-motion: reduce) { .pa-side-link { transition: none; } .pa-side-link:active { transform: none; } }
    [data-v-motion='reduce'] .pa-side-link:active { transform: none; }

    /* The rail: 72px of icons, each a 44px target named by its title and aria-label. The switcher is its tile alone; the words,
       Needs you's label and From Rob step aside; a business row is its tile with the count as a small badge. */
    .pa-side[data-side-state='rail'] { width: 72px; padding-left: var(--v-space-3); padding-right: var(--v-space-3); }
    .pa-side[data-side-state='rail'] .pa-side-top { flex-direction: column; gap: var(--v-space-2); }
    .pa-side[data-side-state='rail'] .pa-side-top .pa-switch { flex: 0 0 auto; width: var(--v-tap); justify-content: center; padding: 0; }
    .pa-side[data-side-state='rail'] .pa-side-text, .pa-side[data-side-state='rail'] .pa-side-h, .pa-side[data-side-state='rail'] .pa-side-note { display: none; }
    .pa-side[data-side-state='rail'] .pa-side-list { margin-top: var(--v-space-4); }
    .pa-side[data-side-state='rail'] .pa-side-link { justify-content: center; padding-left: 0; padding-right: 0; }
    .pa-side[data-side-state='rail'] .pa-side-n { position: absolute; top: 0; right: 0; min-width: 18px; height: 18px; padding: 0 var(--v-space-1); box-sizing: border-box; border-radius: var(--v-radius-pill);
      background: var(--v-red); color: var(--v-text-on-red); font-size: var(--v-text-xs); line-height: 18px; font-weight: var(--v-weight-bold); text-align: center; }
    .pa-side[data-side-state='rail'] .pa-side-foot { justify-items: center; }
    .pa-side[data-side-state='rail'] .pa-side-foot .pa-side-link { width: var(--v-tap); }
  }
`;
