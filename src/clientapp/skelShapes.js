/*
 * The three shapes a page waits in (portal next, SPEC section 8; docs/portal-approved is the picture), written once: the page's own
 * first markup draws them before any of the app's code is here (appBoot.js), and the app draws the same ones after (Skel in
 * portal/parts.jsx), so nothing moves when it takes over.
 *
 *   home   the next thing, then three small cards       posts  the week, then three posts       rows  one amount or answer, then rows
 *
 * A box is { w, h, r }: its width, height and corner. A row puts its children side by side, text stacks them, card is a card.
 */
const k = (w, h, r = 6) => ({ w: typeof w === 'number' ? `${w}px` : w, h, r });
const row = (...kids) => ({ as: 'r', kids });
const text = (...kids) => ({ as: 't', kids });
const card = (...kids) => ({ as: 'c', kids });
const line = (size, r, a, b) => row(k(size, size, r), text(k(a, 16), k(b, 12)));
const three = (one) => [one, one, one];

export const SHAPES = {
  home: [
    card(row(k(36, 36, 12), k('34%', 14)), k('78%', 24), k('46%', 14), k('100%', 48, 14)),
    { as: 's', kids: [card(k('40%', 14), k('60%', 18), k('100%', 6)), card(k('60%', 14), k('80%', 18)), card(k('60%', 14), k('80%', 18))] },
  ],
  posts: [k('100%', 48, 14), card(...three(line(56, 10, '70%', '36%')))],
  rows: [card(k('30%', 14), k('52%', 34), k('60%', 14), k('100%', 48, 14)), card(...three(line(36, 12, '64%', '40%')))],
};

/** The layout of those shapes under a class prefix: `sk` in the app, `vz-sk` in the page's own first markup. Colours are not here. */
export const skelCss = (p) => `
  .${p}{display:grid;gap:14px}
  .${p}-c{display:grid;gap:12px;box-sizing:border-box;min-width:0}
  .${p}-r{display:flex;align-items:center;gap:12px}
  .${p}-t{flex:1;min-width:0;display:grid;gap:8px}
  .${p}-s{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .${p}-s>.${p}-c:first-child{grid-column:1/-1}
  @media (min-width:1024px){.${p}--home{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start}.${p}--home>:first-child{grid-column:span 2}}
`;
