/**
 * ScrollArea: the only sanctioned scroll container. Gutter padding that
 * respects the notch, overflow-x clipped, content centered in .lay-content.
 * @param {object} props
 * @param {boolean|'form'} [props.wide] true: a list, a board or a dashboard, the full main column up to 1400px on a computer.
 *   'form': a wide form or a reading view, which keeps its 900px at every width.
 * @param {boolean} [props.bare] skip the centered .lay-content wrapper
 * @param {string} [props.className]
 * @param {string} [props.contentClassName]
 */
export default function ScrollArea({ className = '', contentClassName = '', wide = false, bare = false, children, ...rest }) {
  return (
    <div className={`lay-scroll ${className}`.trim()} {...rest}>
      {bare ? children : (
        <div className={`lay-content${wide === 'form' ? ' lay-content--form' : wide ? ' lay-content--wide' : ''} ${contentClassName}`.trim()}>
          {children}
        </div>
      )}
    </div>
  );
}

export const scrollAreaStyles = `
  .lay-scroll {
    flex: 1 1 auto; min-height: 0; min-width: 0;
    overflow-y: auto; overflow-x: clip;
    scroll-behavior: smooth;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding: var(--v-gutter) var(--v-gutter-r)
             calc(var(--v-gutter) + var(--v-scroll-extra, 0px) + var(--v-tabbar-now, 0px) + var(--v-inset-bottom))
             var(--v-gutter-l);
    scroll-padding-bottom: calc(var(--v-scroll-extra, 0px) + var(--v-tabbar-now, 0px) + var(--v-inset-bottom) + var(--v-space-4));
  }
  .lay-content {
    width: 100%; max-width: var(--v-content-w); margin: 0 auto;
    min-width: 0;
    display: flex; flex-direction: column; gap: var(--v-stack-gap, var(--v-space-5));
  }
  .lay-content--wide { max-width: var(--v-content-w-wide); }
  .lay-content--form { max-width: var(--v-content-w-form); }
  /* While a region is only skeleton (aria-busy) there is nothing to scroll to; the scroller waits (Prompt 15). */
  .lay-scroll[aria-busy='true'], .lay-scroll:has(> [aria-busy='true']:only-child), .lay-scroll:has(> .lay-content > [aria-busy='true']:only-child) { overflow-y: hidden; }
  @media (prefers-reduced-motion: reduce) { .lay-scroll { scroll-behavior: auto; } }
  [data-v-motion='reduce'] .lay-scroll { scroll-behavior: auto; }

  /* Card / list-row contract: never wider than the parent, children can
     shrink, titles truncate one line. */
  .lay-card { width: 100%; max-width: 100%; min-width: 0; }
  .lay-card > * { min-width: 0; }
  .lay-truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* A title (a name, a page heading): two lines at most, an ellipsis after that, and a long unbroken word wraps anywhere instead of pushing a control out of reach (the long name rule, CRM mobile revamp). */
  .lay-title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; min-width: 0; }

  /* Overlay contract for anything positioned over the page */
  .lay-overlay {
    position: fixed; inset: 0;
    padding: max(var(--v-space-4), var(--v-inset-top)) max(var(--v-space-4), env(safe-area-inset-right))
             max(var(--v-space-4), var(--v-inset-bottom)) max(var(--v-space-4), env(safe-area-inset-left));
  }
`;
