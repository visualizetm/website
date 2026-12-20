/* The portal revamp 2's home styles (docs/PORTAL-REVAMP-DECISIONS.md). --v-* tokens only, dark only, read under .pa-root.
 *
 *   .pa-grid       Home and every layout Rob built: one column on a phone and a tablet, three on a computer (1024 and up)
 *   .pa-gi         one grid item (a card, or a block with its tip), data-span 1, 2 or 3 from its type (blockSpan), never by hand;
 *                  packed dense, so a one column card fills a hole a wider one left before it
 *   .pa-hero       what needs her: the count at 44px, the top item, one button, the rest as rows; filled with the business colour
 *                  only where white reads on it (data-primary="brand" on the root, data-fill="brand" on Home's), else the raised
 *                  card with a 4px accent bar
 *
 * The grid never animates on its own: the screen arrives as one piece (PortalApp's Reveal), so nothing here moves. */
export const homeStyles = `
  .pa-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); }
  .pa-lead-grid { margin-bottom: var(--v-space-4); }
  .pa-lead-grid:not(:has(> .pa-gi:not(:empty))) { display: none; }
  .pa-gi { min-width: 0; display: flex; flex-direction: column; gap: var(--v-space-4); }
  .pa-gi > * { min-width: 0; }
  .pa-gi > .pa-tip { margin-bottom: calc(var(--v-space-3) * -1); } /* a tip hugs the block under it */
  /* A block that draws nothing leaves no cell behind: no wrapper, a tip alone, an empty card block. */
  .pa-gi:empty, .pa-gi:has(> .pa-tip:only-child), .pa-gi:has(> .pa-cardblock:empty), .pa-gi:has(> .pa-cardblock > .pa-stack:only-child:empty) { display: none; }
  @media (max-width: 767px) { .pa-grid, .pa-gi { gap: 14px; } .pa-lead-grid { margin-bottom: 14px; } }

  /* Every card shares the 20px inner edge, its content from the top. */
  .pa-grid .pa-sec { align-content: start; }

  /* The hero. */
  .pa-hero { overflow: hidden; }
  .pa-root .v-card.pa-hero { background: var(--v-surface-2); } /* raised one step above the other cards; the brand fill below replaces it */
  .pa-hero::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 4px; background: var(--pa-accent); }
  .pa-hero-eyebrow { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .pa-hero-count { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--v-space-2); font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .pa-hero .pa-count.pa-hero-n { min-width: 0; height: auto; padding: 0; border-radius: 0; background: none; color: inherit; text-align: left;
    font-family: var(--v-font-display); font-size: 44px; line-height: 48px; font-weight: var(--v-weight-bold); letter-spacing: -0.02em; font-variant-numeric: tabular-nums slashed-zero; }
  .pa-hero-top { display: grid; gap: var(--v-space-1); }
  .pa-hero-title { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .pa-hero-meta { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .pa-hero-act { display: flex; margin-top: var(--v-space-3); }
  .pa-hero-act .v-btn { flex: 1 1 auto; }
  @media (min-width: 768px) { .pa-hero-act .v-btn { flex: 0 1 auto; } }
  .pa-hero .pa-need-top { padding: 0; border-radius: 0; background: none; }
  .pa-hero-rows .pa-next { padding: 0; }
  /* Urgency is in the words (Past due); the colour only backs it up. */
  .pa-root .is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  /* Filled with the business colour: white words (brandPrimary checked white at 4.5:1), the one primary white with ink words, a
     secondary drawn as a white outline, no accent bar. */
  .pa-root[data-primary='brand'] .pa-hero[data-fill='brand'] { background: var(--pa-primary); color: var(--v-text-on-red); }
  .pa-root[data-primary='brand'] .pa-hero[data-fill='brand']::before { display: none; }
  .pa-root[data-primary='brand'] .pa-hero[data-fill='brand'] :is(.pa-hero-count, .pa-hero-eyebrow, .pa-hero-meta, .pa-hero-title, .pa-next-title, .pa-row-title, .pa-row-line, .pa-line, .pa-chev, .is-late) { color: var(--v-text-on-red); }
  .pa-root[data-primary='brand'] .pa-col .pa-hero[data-fill='brand'] .v-btn--primary:not(.pa-msg),
  .pa-root[data-primary='brand'] .pa-col .pa-hero[data-fill='brand'] .v-btn--primary:not(.pa-msg):hover:not(:disabled) { background: var(--v-text); border-color: var(--v-text); color: var(--v-text-inverse); }
  .pa-root[data-primary='brand'] .pa-col .pa-hero[data-fill='brand'] .v-btn--secondary,
  .pa-root[data-primary='brand'] .pa-col .pa-hero[data-fill='brand'] .v-btn--secondary:hover:not(:disabled) { background: transparent; border-color: var(--v-text-on-red); color: var(--v-text-on-red); }
  .pa-root[data-primary='brand'] .pa-hero[data-fill='brand'] .v-btn:focus-visible { outline-color: var(--v-text-on-red); }

  /* The next call: the date and time big, what it runs on under it. */
  .pa-call-when { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); font-variant-numeric: tabular-nums slashed-zero; overflow-wrap: anywhere; }
  .pa-call .pa-meet-biz { margin-bottom: calc(var(--v-space-2) * -1); }

  /* Money: what she paid big, what is due under it. */
  .pa-fig { display: grid; gap: 2px; }
  .pa-strong { color: var(--v-text); font-weight: var(--v-weight-semibold); }

  /* The project: the segmented bar, the step she is on, Step n of m. */
  .pa-proj-words { display: grid; gap: 2px; }
  .pa-proj-now-h { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }

  /* Steps: the bar in the accent. */
  .pa-steps-bar .pa-step.is-done .pa-step-seg { background: var(--pa-accent); }

  /* A business card: its tile and the arrow on top, the name and status, then what waits there in words. */
  .v-card.pa-biz { grid-template-columns: auto 1fr auto; grid-template-areas: 'badge . go' 'text text text' 'pill pill pill'; align-items: start; gap: var(--v-space-3); padding: var(--pa-edge); min-height: 0; }
  .pa-biz .pa-biz-go { grid-area: go; }
  .pa-biz .pa-bizpill { justify-self: start; }

  /* A computer: three columns, 16px apart, each item spanning its type's columns. A card keeps its own height, top aligned: a long
     form beside a short card never stretches the short one into an empty slab. */
  @media (min-width: 1024px) {
    /* Dense: a one column card rises into the gap a wider one before it left (Main's next call beside Needs you, above the
       businesses), so no row ends in a hole; reading and focus keep Rob's order (the markup). */
    .pa-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-flow: row dense; gap: 16px; }
    .pa-grid { align-items: start; }
    .pa-gi { gap: 16px; }
    .pa-gi[data-span='2'] { grid-column: span 2; }
    .pa-gi[data-span='3'] { grid-column: 1 / -1; }
    .pa-grid .pa-bizlist { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  }
`;
