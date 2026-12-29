/* Home and what opens over it (portal next, docs/portal-approved/SPEC.md sections 3 to 5; the grid is portal revamp 2's). --v-* tokens
 * only, dark only, read under .pa-root, or under .pa-sheet for what is portaled to the body. What they read or tap is --v-text-md,
 * supporting text --v-text-sm, dates --v-text-xs.
 *
 *   .pa-grid       Home and every layout Rob built: one column on a phone and a tablet, three on a computer (1024 and up)
 *   .pa-gi         one grid item (a card, or a block with its tip), data-span 1, 2 or 3 from its type (blockSpan), never by hand;
 *                  packed dense, so a one column card fills a hole a wider one left before it
 *   .hm            the approved Home on that grid: the next thing, the small cards (.hm-side, to its right on a computer), Latest
 *   .nx .cu .sts   the next thing card, the caught up card, the small cards (.st)
 *   .hm-t .nlist   Needs you: the list, then the task cards
 *   .ap- .dn       the Approve and the Task screen's heading and picture, and the Done screen
 *   .pa-hero       the raised card with the 4px accent bar: the next thing, and what waits on a page Rob built
 *
 * Nothing here moves on its own: the screen arrives as one piece (PortalApp's Reveal). */
import { skelCss } from '../skelShapes';

export const homeStyles = `
  .pa-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); }
  .pa-gi { min-width: 0; display: flex; flex-direction: column; gap: var(--v-space-4); }
  .pa-gi > * { min-width: 0; }
  .pa-gi > .pa-tip { margin-bottom: calc(var(--v-space-3) * -1); } /* a tip hugs the block under it */
  /* A block that draws nothing leaves no cell behind: no wrapper, a tip alone, an empty card block. */
  .pa-gi:empty, .pa-gi:has(> .pa-tip:only-child), .pa-gi:has(> .pa-cardblock:empty), .pa-gi:has(> .pa-cardblock > .pa-stack:only-child:empty) { display: none; }
  @media (max-width: 767px) { .pa-grid, .pa-gi { gap: 14px; } }

  /* Every card shares the 20px inner edge, its content from the top. */
  .pa-grid .pa-sec { align-content: start; }

  /* The hero. */
  .pa-hero { overflow: hidden; }
  .pa-root .v-card.pa-hero { background: var(--v-surface-2); } /* raised one step above the other cards */
  .pa-hero::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 4px; background: var(--pa-accent); }
  /* Urgency is in the words (Past due); the colour only backs it up. */
  .pa-root .is-late, .pa-sheet .is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  /* The next call: the date and time big, what it runs on under it. */
  .pa-call-when { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums slashed-zero; overflow-wrap: anywhere; }
  .pa-call .pa-meet-biz { margin-bottom: calc(var(--v-space-2) * -1); }

  /* Steps: the bar in the accent. */
  .pa-steps-bar .pa-step.is-done .pa-step-seg { background: var(--pa-accent); }

  /* What they read or tap on these screens and in the sheets: 17, and 15 under it. */
  .pa-root :is(.hm, .hm-t, .dn) .pa-row-title, .pa-sheet .pa-row-title, .pa-sheet .fm-opt-text { font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .pa-root :is(.hm, .hm-t, .dn) .pa-row-line, .pa-sheet .pa-row-line { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-root :is(.hm, .hm-t, .dn) .pa-sec:not(.nx), .pa-root .pa-sec.hm-t { padding: var(--v-space-4); gap: var(--v-space-4); } /* said here, because the kit's own sheet is drawn after this one */
  /* An icon beside words keeps its shape however long they are; in a button and a row it is 16 all over the portal. */
  .lay-root.pa-root, .v-sheet.pa-sheet { --v-icon-sm: 16px; }
  .pa-root :is(.hm, .hm-t) :is(.pa-row, .pa-task-box) > svg, .v-sheet.pa-sheet .v-btn svg { flex: none; }
  .pa-root .lead { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text-2); text-wrap: pretty; overflow-wrap: anywhere; }
  .pa-root .lead.is-late { color: var(--v-status-danger-text); }
  .pa-root .big-t { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-wrap: balance; overflow-wrap: anywhere; }
  .pa-root .big-t:focus { outline: none; } /* it only takes the reader's place on Done, never a tap */
  /* A quiet link in words: 44px tall, underlined, as far right as its card's edge. Its line is as tall as its letters, so they sit where the picture has them. */
  .pa-root .qlink { appearance: none; border: 0; background: none; padding: 0; min-height: var(--v-tap); min-width: var(--v-tap); color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: normal; font-weight: var(--v-weight-semibold); text-align: left; cursor: pointer;
    text-decoration: underline; text-decoration-color: var(--v-border-strong); text-underline-offset: 4px; border-radius: var(--v-radius-sm); }
  .pa-root .qlink:hover { color: var(--v-text); }
  .pa-root .qlink:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .pa-root .qlink--end { margin: calc(var(--v-space-3) * -1) 0; text-align: right; }
  .stackb { display: grid; gap: var(--v-space-2); }

  /* The phone's larger text (SPEC 1b): a button's words go to a second line before any of them is cut, and two buttons share a line
     only while both fit it whole. At the size a phone ships with nothing here shows. */
  :is(.pa-root, .v-sheet.pa-sheet) .v-btn--full, .pa-root .pa-bar .v-btn, .v-modal.pa-dialog .v-btn { white-space: normal; padding-top: var(--v-space-1); padding-bottom: var(--v-space-1); }
  :is(.pa-root, .v-sheet.pa-sheet) .v-btn--full .v-btn-label, .pa-root .pa-bar .v-btn-label { white-space: normal; }
  .pa-root .pa-bar { flex-wrap: wrap; }
  .v-modal.pa-dialog .v-modal-foot > .v-btn { min-width: max-content; }

  /* The next thing: what it is and why it is first, one filled button, and the way to the rest. */
  .pa-root .nx { gap: 0; }
  .nx-top { display: flex; align-items: center; gap: var(--v-space-3); min-height: 36px; }
  .nx-k { margin: 0; flex: 1 1 auto; min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); overflow-wrap: anywhere; }
  .nx-own { margin-top: var(--v-space-3); }
  .nx-b { display: grid; gap: var(--v-space-1); margin: var(--v-space-4) 0 var(--v-space-5); }
  .nx-t { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); letter-spacing: var(--v-ls-xl); font-weight: var(--v-weight-bold); color: var(--v-text); text-wrap: balance; overflow-wrap: anywhere; }
  .nx .nx-t { font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); }
  .nx-s { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); }
  .pa-root .nx-more { margin-top: var(--v-space-2); min-height: 52px; }
  .nx-pad { display: block; height: var(--v-space-3); }

  /* Nothing waits. */
  .cu { display: flex; align-items: flex-start; gap: var(--v-space-4); }
  .cu > div { min-width: 0; }
  .pa-root :is(.hm, .hm-t) .pa-sec.cu-card:has(> .nx-more) { gap: 0; padding-bottom: var(--v-space-2); } /* Your tasks sits in it the way the way to the rest sits in the card above */
  .pa-root .pa-ftile.cu-i { width: 44px; height: 44px; border-radius: 14px; }
  .cu .pa-line { margin-top: var(--v-space-1); }

  /* The small cards: two side by side, a lone or an odd one the whole width. The whole card is its one button. */
  .sts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-3); }
  .pa-root .st { display: grid; align-content: start; gap: 2px; width: 100%; min-width: 0; min-height: 104px; }
  .st--w, .sts > .st:only-child, .sts > .st--w + .st:last-child, .sts:not(:has(> .st--w)) > .st:nth-child(3) { grid-column: 1 / -1; }
  .st > * { min-width: 0; overflow-wrap: anywhere; }
  .st-k { display: flex; align-items: center; gap: var(--v-space-2); margin-bottom: var(--v-space-2); color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-medium); }
  .st-v { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-bold); }
  .st-l { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .st-seg { display: block; margin: var(--v-space-2) 0 6px; }

  /* Latest from me, and the whole list of it. */
  .lt { display: grid; gap: var(--v-space-4); }
  .lt-t { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-wrap: pretty; overflow-wrap: anywhere; }
  .lt-at { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .pa-root .hm-t .pa-feed-text { font-size: var(--v-text-md); line-height: var(--v-lh-md); }

  /* Home's own spacing, and Needs you's rows. */
  .pa-root .hm, .pa-root .hm > .pa-gi { gap: var(--v-space-4); }
  .pa-root .nlist .nrow { min-height: 68px; }

  /* What an approval and a task are, and the picture at its own shape: a 16 by 10 place holds it until it is there. */
  .ap-h { display: grid; gap: var(--v-space-2); }
  .pa-root [data-page] .pa-art.ap-art { margin: 0; border-radius: 20px; overflow: hidden; background: var(--v-surface-1); aspect-ratio: 16 / 10; }
  .pa-root [data-page] .pa-art.ap-art.is-in { aspect-ratio: auto; }
  .ap-art > a { display: block; }
  .ap-art > a:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: 20px; }
  .ap-art img { display: block; position: static; width: 100%; height: auto; }

  /* Done. */
  .pa-root .dn { padding-top: 48px; }
  .dn-h { display: grid; justify-items: start; gap: var(--v-space-2); margin-bottom: var(--v-space-3); }
  .dn-i { width: 64px; height: 64px; margin-bottom: var(--v-space-3); border-radius: 20px; display: grid; place-items: center; background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pingrow { display: flex; align-items: center; gap: var(--v-space-3); }

  /* Our call: what it runs on and when Join opens as one thing; the open times under their line. */
  .cl-line { display: grid; gap: var(--v-space-1); }
  .cl-times { display: grid; gap: var(--v-space-3); }

  /* The sheets: one button the whole width at the foot, on a computer as on a phone. There the box has its own edge and no line
     under its name. */
  .v-sheet.pa-sheet.v-sheet--side.v-sheet--side { border: 1px solid var(--v-border-strong); border-bottom: 0; border-radius: 24px; }
  .v-sheet.pa-sheet.v-sheet--side .v-sheet-head { border-bottom: 0; padding-top: var(--v-space-3); }
  .v-sheet.pa-sheet .v-sheet-foot > .v-btn { flex: 1 1 auto; }
  /* A way to pay keeps its name and handle whole: Open and Copy go under them when the line is full. */
  .v-sheet.pa-sheet .pa-pay > .pa-row-text { flex: 1 1 auto; max-width: 100%; }
  .v-sheet.pa-sheet .pa-pay .pa-row-line { overflow-wrap: anywhere; }
  .v-sheet.pa-sheet .pa-pay-do { margin-left: auto; }

  /* A business card: its tile and the arrow on top, the name and status, then what waits there in words. */
  .v-card.pa-biz { grid-template-columns: auto 1fr auto; grid-template-areas: 'badge . go' 'text text text' 'pill pill pill'; align-items: start; gap: var(--v-space-3); padding: var(--pa-edge); min-height: 0; }
  .pa-biz .pa-biz-go { grid-area: go; }
  .pa-biz .pa-bizpill { justify-self: start; }

  /* A computer: three columns, 16px apart, each item spanning its type's columns. A card keeps its own height, top aligned: a long
     form beside a short card never stretches the short one into an empty slab. */
  @media (min-width: 1024px) {
    .pa-sec > .pa-task-add.v-btn { width: auto; justify-self: start; } /* as wide as its words, clear of the walkthrough's bar */
    .pa-root .pa-actions > .v-btn--full { width: auto; }
    /* Dense: a one column card rises into the gap a wider one before it left (Main's next call beside Needs you, above the
       businesses), so no row ends in a hole; reading and focus keep Rob's order (the markup). */
    .pa-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-flow: row dense; gap: 16px; }
    .pa-grid { align-items: start; }
    .pa-gi { gap: 16px; }
    .pa-gi[data-span='2'] { grid-column: span 2; }
    .pa-gi[data-span='3'] { grid-column: 1 / -1; }
    .pa-grid .pa-bizlist { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    /* Home: the small cards stand beside the next thing and Latest from me, whatever each one's height. */
    .pa-root .hm { grid-template-rows: auto 1fr; }
    .hm > .hm-side { grid-column: 3; grid-row: 1 / span 2; }
    .pa-root .dn { padding-top: var(--v-space-4); }
  }
  /* A page's own shape while it loads, the line that says why, the page that did not load, and what the menu and the head keep
     clear before anything is known. */
  ${skelCss('sk')}
  .pa-root .sk-slow { text-align: center; padding: var(--v-space-2) 0; }
  .pf-b { display: grid; gap: var(--v-space-2); justify-items: start; }
  /* The first welcome: the whole screen, one move up. */
  .ft { outline: none; position: fixed; inset: 0; display: flex; flex-direction: column; box-sizing: border-box; padding: 0 var(--v-space-6) calc(env(safe-area-inset-bottom, 0px) + 34px); background: var(--v-ground); color: var(--v-text); transition: transform 320ms cubic-bezier(.3, 0, .1, 1); overflow-y: auto; }
  .ft.is-up { z-index: 390; transform: translateY(-100%); }
  .ft-in { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; }
  .pa-root .ft-i { width: 56px; margin-bottom: 28px; }
  .pa-root .ft-h { margin: 0; font-size: 36px; line-height: 42px; letter-spacing: -.03em; font-weight: 800; text-wrap: balance; overflow-wrap: anywhere; }
  .pa-root .ft-l { margin: var(--v-space-3) 0 0; min-height: 52px; font-size: 20px; line-height: 28px; color: var(--v-text-2); text-wrap: pretty; }
  .ft-f { display: grid; gap: var(--v-space-2); }
  @media (min-width: 1024px) {
    .ft { align-items: center; }
    .ft-in, .ft-f { width: 560px; }
    .ft-f { padding-bottom: 86px; }
    .pa-root .ft-h { font-size: 52px; line-height: 58px; }
  }
  @media (prefers-reduced-motion: reduce) { .ft { transition: none; } }
  .pa-noicon { display: block; width: 20px; height: 20px; }
  .pa-head-wait { display: flex; align-items: center; min-height: var(--v-lh-3xl); }
  /* A type tile: an icon in a small rounded tile one step up from the card. Paid and done read green, late reads red, a locked
     file dims; the word beside it always says the same. */
  .pa-root .pa-ftile { flex: 0 0 auto; width: 36px; height: 36px; box-sizing: border-box; border-radius: 12px; display: inline-grid; place-items: center;
    background: var(--v-surface-2); color: var(--v-text-2); }
  .pa-root .pa-ftile.is-ok { background: var(--v-status-booked-soft); color: var(--v-status-booked-text); }
  .pa-root .pa-ftile.is-late { background: var(--v-status-danger-soft); color: var(--v-status-danger-text); }
  .pa-root .pa-ftile.is-off { color: var(--v-text-3); }
  /* A row with a tile: the kit row's icon becomes it, every row 44px or taller, the meta line in --v-text-2. */
  .pa-root .pa-trow { min-height: 52px; }
  .pa-root .pa-trow .pa-row-icon { width: 36px; height: 36px; border-radius: 12px; background: var(--v-surface-2); color: var(--v-text-2); display: inline-grid; place-items: center; }
  .pa-root [data-page] .pa-row-line { color: var(--v-text-2); }
  /* The line under a step or a stage. */
  .pa-root .pa-prog-panel { border-radius: 16px; padding: var(--v-space-4); background: var(--v-surface-2); }
  .pa-root .pa-prog-panel-state { font-weight: var(--v-weight-regular); }
`;
