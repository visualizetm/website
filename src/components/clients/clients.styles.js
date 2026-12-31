/* The Clients page, its quick look and the pieces of it the record shows (desktop job, Part 4). The list is a container of its own, so a
 * card's columns follow the room the list has (with the quick look open beside it too), never the width of the screen. */
export const clientPartStyles = `
  .cl-line { display: flex; align-items: flex-start; gap: var(--v-space-2); min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .cl-line > svg { flex-shrink: 0; margin-top: calc((var(--v-lh-sm) - 14px) / 2); }
  .cl-line.is-warn { color: var(--v-status-new-text); font-weight: var(--v-weight-semibold); }
  .cl-line.is-late .cl-due, .cl-owes.is-late { color: var(--v-status-danger-text); font-weight: var(--v-weight-semibold); }
  .cl-owes { font-variant-numeric: tabular-nums; }
  .cl-money { margin: 0; color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .cl-money b { color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .cl-money.is-late b { color: var(--v-status-danger-text); }
  .cl-jobname { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .cl-pay { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .cl-pay b { white-space: nowrap; color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .cl-none { margin: 0; color: var(--v-text-3); }
  .cl-sub { display: block; margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .cl-lab { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .cl-quiet { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .cl-quiet-text { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); font-weight: var(--v-weight-semibold); }
  .cl-quiet-bar { display: block; height: 6px; border-radius: var(--v-radius-pill); background: var(--v-surface-3); overflow: hidden; }
  .cl-quiet-bar > span { display: block; height: 100%; border-radius: inherit; background: var(--cl-level); }
  .cl-posts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .cl-posts-pics { display: flex; gap: var(--v-space-1); }
  .cl-posts-pic { width: 36px; height: 45px; border-radius: var(--v-radius-sm); overflow: hidden; background: var(--v-surface-3); }
  .cl-posts-pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .cl-posts-n { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .v-logo-tile.cl-logo { width: var(--cl-logo); height: var(--cl-logo); border-radius: var(--v-radius-lg); }
  .cl-treat { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .cl-plan { display: flex; flex-direction: column; gap: var(--v-space-3); padding: var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); min-width: 0; }
  .cl-plan [role="group"] { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-2); }
  .cl-plan .v-chip { justify-content: flex-start; white-space: normal; text-align: left; }
  .cl-plan-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: var(--v-space-3); align-items: end; }
  .cl-reach { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .cl-reach-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--v-space-2); }
  .cl-reach-row .v-btn { min-width: 0; padding: 0 var(--v-space-2); }
  .cl-reach [data-missing] { background: transparent; border-style: dashed; color: var(--v-text-2); }
  .cl-reach-moves { display: grid; gap: var(--v-space-2); }
`;

export const clientsPageStyles = `
  .cl-list { container-type: inline-size; container-name: clients; display: flex; flex-direction: column; gap: var(--v-space-6); min-width: 0; }
  .cl-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-3); min-width: 0; }
  /* The boxes keep two lines for their note, so they are one height while they load and after; the last one on a phone has the whole row. */
  .cl-page .v-fbar-note { min-height: calc(2 * var(--v-lh-sm)); }
  /* Beside the quick look the boxes are narrow: two lines for the name keep the five numbers on one line. */
  .v-split:has(> .v-quick) .cl-page .v-fbar-label { min-height: calc(2 * var(--v-lh-sm)); align-items: flex-start; }
  .v-split:has(> .v-quick) .cl-page .v-fbar-note { min-height: calc(3 * var(--v-lh-sm)); }
  @media (max-width: 767px) { .cl-page .v-fbar > :last-child .v-fbar-note { min-height: 0; } .cl-head .cl-count { max-width: 88px; } }
  .cl-count { margin: 0; flex: 0 0 auto; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .cl-head .cl-search { flex: 1 1 200px; }
  @media (max-width: 767px) { .cl-head { gap: var(--v-space-2); } .cl-head .cl-search { flex-basis: 140px; } }
  .cl-head-end { display: flex; align-items: center; gap: var(--v-space-2); margin-left: auto; }
  .cl-sec { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .cl-sec-title { margin: 0; font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .cl-sec-title span { color: var(--v-text-3); font-weight: var(--v-weight-medium); font-variant-numeric: tabular-nums; }
  .cl-cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-3); min-width: 0; }
  .cl-cards > .v-stagger-item, .cl-cards .v-swipe, .cl-rows .v-swipe { min-width: 0; }
  .cl-cards > .v-stagger-item > .cl-card { height: 100%; }
  .cl-card { position: relative; display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; padding: var(--v-space-4); background: var(--v-surface-1); border: 1px solid var(--v-border); border-radius: var(--v-radius-lg); transition: background var(--v-dur-fast) var(--v-ease-out), border-color var(--v-dur-fast) var(--v-ease-out); }
  .cl-card > :not(.v-stretch, .v-above) { pointer-events: none; }
  .cl-card[aria-current] { border-color: var(--v-red); }
  @media (hover: hover) { .cl-card:has(> .v-stretch:hover) { border-color: var(--v-border-strong); } .cl-card[aria-current]:has(> .v-stretch:hover) { border-color: var(--v-red); } }
  .cl-card:has(> .v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .cl-card > .v-stretch:focus-visible { outline: 0; }
  .cl-card-top { display: flex; align-items: flex-start; gap: var(--v-space-4); min-width: 0; }
  .cl-card-main { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .cl-nameline { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-1) var(--v-space-2); min-width: 0; }
  .cl-name { margin: 0; min-width: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; }
  .cl-job { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .cl-facts { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--v-space-3); margin: auto 0 0; padding-top: var(--v-space-3); border-top: 1px solid var(--v-border); }
  .cl-fact { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .cl-fact dt { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
  .cl-fact dd { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); overflow-wrap: anywhere; }
  .cl-mcard { --cl-logo: 88px; background: var(--v-surface-2); }
  .cl-wcard { --cl-logo: 72px; }
  .cl-row { --cl-logo: 64px; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: var(--v-space-2) var(--v-space-3); padding: var(--v-space-3); }
  .cl-row .cl-card-main { gap: 0; }
  .cl-row > .cl-logo { grid-row: span 2; }
  .cl-row-acts { display: flex; gap: var(--v-space-2); grid-column: 1 / -1; }
  .cl-rows { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  @container clients (min-width: 460px) {
    .cl-mcard { --cl-logo: 164px; }
    .cl-row { --cl-logo: 48px; grid-template-columns: auto minmax(0, 1fr) minmax(140px, 190px); }
    .cl-row > .cl-logo { grid-row: auto; }
  }
  @container clients (min-width: 560px) { .cl-cards--work { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @container clients (min-width: 680px) { .cl-cards--month { grid-template-columns: repeat(2, minmax(0, 1fr)); } .cl-mcard { --cl-logo: 96px; } }
  @container clients (min-width: 820px) { .cl-row { grid-template-columns: auto minmax(0, 1fr) minmax(150px, 200px) auto; gap: var(--v-space-4); } .cl-row-acts { grid-column: auto; } }
  @container clients (min-width: 900px) { .cl-cards--work { grid-template-columns: repeat(3, minmax(0, 1fr)); } .cl-mcard { --cl-logo: 164px; } }
  /* The phone's grid (Less Clutter): two columns of logo tiles, the name under each, one status line with a coloured dot. */
  .cl-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-5) var(--v-space-3); }
  .cl-grid > .v-stagger-item, .cl-grid > .v-swipe { min-width: 0; }
  .cl-tile { position: relative; display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .cl-tile .v-logo-tile { margin-bottom: var(--v-space-1); }
  .cl-tile > :not(.v-stretch) { pointer-events: none; } /* the tile's one control is its stretched button */
  .cl-tile-skel { aspect-ratio: 4 / 3; width: 100%; }
  .cl-tile-name { font-size: var(--v-text-tile, var(--v-text-md)); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .cl-tile-status { display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); min-width: 0; }
  .cl-tile-dot { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; }
  .cl-tile:has(.v-stretch:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 4px; border-radius: var(--v-radius-tile, 18px); }
  /* The table: a name takes the free room and wraps before it is ever cut. */
  .cl-tablebox { container-type: inline-size; min-width: 0; }
  .cl-table .v-td { white-space: normal; max-width: none; overflow-wrap: break-word; }
  .cl-table .v-logo-tile, .cl-table .cl-owes, .cl-table .cl-none { white-space: nowrap; }
  .cl-table .cl-cell-biz { display: flex; align-items: center; gap: var(--v-space-3); max-width: none; min-width: 180px; }
  .cl-table .cl-line { min-width: 120px; overflow-wrap: break-word; }
  /* With the quick look beside it on a small computer the job and what they owe are read there, so the names keep their room. */
  @container (max-width: 899px) { .cl-table :is(th, td):is(:nth-child(3), :nth-child(6)) { display: none; } .cl-table .cl-cell-biz { min-width: 172px; } .cl-table .cl-line { min-width: 90px; } }
  @container (max-width: 639px) { .cl-table .cl-cell-biz { min-width: 144px; gap: var(--v-space-2); } .cl-table .cl-line { min-width: 76px; } }
  /* The quick look */
  .cl-lk { --cl-logo: 96px; display: flex; flex-direction: column; gap: var(--v-space-5); min-width: 0; }
  .cl-lk-head { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-2); min-width: 0; }
  .cl-lk-head .cl-quiet { width: 100%; }
  .cl-lk-name { margin: 0; font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-bold); color: var(--v-text); overflow-wrap: anywhere; }
  .cl-lk-last { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .cl-lk-part { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  /* The test client's box: the last thing on the page, dashed so it never reads as a client. */
  .cl-test { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-3) var(--v-space-4); min-width: 0; padding: var(--v-space-4); border: 1px dashed var(--v-border-strong); border-radius: var(--v-radius-lg); }
  .cl-test[data-v-enter] { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .cl-test[data-v-enter] { animation: none; } }
  .cl-test-main { flex: 1 1 180px; min-width: 0; }
  .cl-test-h { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .cl-test-name { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .cl-test-acts { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  @media (max-width: 767px) { .cl-test-acts { flex: 1 1 100%; } .cl-test-acts .v-btn { flex: 1 1 auto; } }
  .cl-main { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; } /* min-height: 0 lets the scroller inside it scroll (the mobile scroll fix) */
  @media (max-width: 767px) { .aa-app.has-detail .aa-main.cl-main { display: flex; } }
`;

/* The record on a computer (desktop job, Part 4): a large logo and the ways to reach them, then three columns from 1280, two from 1024. The
 * record's own width has the last word, so beside the Tasks list it takes two columns or one. */
export const clientRecordStyles = clientPartStyles + `
  .rc-head.rc-head--cols { align-items: center; gap: var(--v-space-4); }
  .rc-head--cols .rc-head-main { flex-basis: 200px; }
  .rc-head--cols .rc-name { flex-basis: 160px; }
  .v-logo-tile.rc-logo--big { width: 96px; height: 96px; border-radius: var(--v-radius-lg); }
  .rc-colwrap { display: flex; flex-direction: column; gap: var(--v-space-5); min-width: 0; }
  .rc-reachbar .cl-reach { flex-direction: row; flex-wrap: wrap; align-items: center; }
  .rc-reachbar :is(.cl-reach-row, .cl-reach-moves) { display: flex; flex-wrap: wrap; }
  .rc-reachbar .v-btn { padding: 0 var(--v-space-4); }
  .rc-reachbar .cl-sub { order: 1; }
  .rc-cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); align-items: start; min-width: 0; }
  .rc-col { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  .rc-col--mid { order: -1; }
  .rc-cols .rc-ws-grid { grid-template-columns: minmax(0, 1fr); gap: var(--v-space-4); }
  .rc-cols :is(.rc-ws-card, .rc-pf) { padding: var(--v-space-4); }
  .rc-cols h3.rc-ws-title { margin: 0; line-height: var(--v-lh-sm); }
  .rc-col-body { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); }
  .rc-col-big { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); }
  .rc-cols .rc-pf-foot { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-1); }
  .rc-cols .rc-pf-copy { padding: 0; }
  .rc-cols .rc-pf-open { margin: 0; grid-column: 1 / -1; }
  /* A doc's row in a narrow column: its title whole, the type and the day under it. */
  .rc-cols .rc-docs { --sk-a: 66px; --sk-b: 88px; }
  .rc-cols .rc-docs-row { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: var(--v-space-1); }
  .rc-cols .rc-docs-title { flex: 0 0 auto; }
  @container record (min-width: 640px) {
    .rc-cols { grid-template-columns: minmax(264px, 2fr) minmax(0, 3fr); }
    .rc-col--mid { order: 0; }
    .rc-col--end { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
    .rc-cols .rc-col--end .rc-ws-grid { display: contents; }
    .rc-cols .rc-col--end .rc-docs { grid-column: auto; }
  }
  @media (min-width: 1280px) { @container record (min-width: 900px) {
    .rc-cols { grid-template-columns: minmax(0, 300px) minmax(0, 1fr) minmax(0, 300px); }
    .rc-col--end { grid-column: auto; display: flex; align-items: stretch; }
    .rc-cols .rc-col--end .rc-ws-grid { display: grid; }
  } }
  @container record (min-width: 1100px) { .rc-cols .rc-two .rc-ws-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;
