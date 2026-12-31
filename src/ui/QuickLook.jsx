import { useEffect, useRef } from 'react';
import Sheet from './Sheet';
import IconButton from './IconButton';
import { SkeletonBlock, SkeletonText } from './Skeleton';
import useMediaQuery from './useMediaQuery';
/**
 * QuickLook: the picked row beside its list (the desktop job). It goes after the list's ScrollArea inside a `<div className="v-split">`,
 * and the list makes room for it, so nothing is ever covered. Which row is open is the page's own state, held in the URL by `useLook`
 * (src/shell/nav-history.js), so Back, the browser's Back and Escape all close it and a reload keeps it.
 *   the quick look  384px (--v-quick-w) beside the list from 1280px, a drawer on the right from 768 to 1279, a bottom sheet on a phone
 *   the pane        `pane`: the working half of a list and detail page (Docs, Drafts, Print orders, Reviews, Triage), beside the list
 *                   from 1024px and taking the room the list leaves; the list column is --v-pane-list wide. Under 1024 it renders
 *                   nothing: those pages keep their own phone layout.
 * States: open; closed (nothing in the tree beside the list); loading (`loading`, the skeleton in the panel's own shape); switching
 * from one row to another keeps the panel and starts it at the top. The quick look takes the focus when it opens and gives it back to
 * the row when it closes; the pane never moves the focus.
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.id the row it shows (a change scrolls it to the top)
 * @param {Function} [props.onClose]
 * @param {string} props.label the panel's name ("Quick look: Sharpless Tree")
 * @param {boolean} [props.pane]
 * @param {boolean} [props.loading]
 * @param {import('react').ReactNode} [props.footer] one pinned action row
 */
export const LOOK_INLINE = '(min-width: 1280px)';
export const PANE_INLINE = '(min-width: 1024px)';
export default function QuickLook({ open, id = '', onClose, label = 'Quick look', pane = false, loading = false, footer = null, className = '', children }) {
  const inline = useMediaQuery(pane ? PANE_INLINE : LOOK_INLINE);
  const drawer = useMediaQuery('(min-width: 768px)'); // the drawer has no grab bar, so it carries the same Close the panel does
  const ref = useRef(null); const scroller = useRef(null);
  const opener = useRef(null); const closeRef = useRef(onClose); closeRef.current = onClose;
  /* What the panel last showed, so the sheet does not empty while it slides away. */
  const last = useRef({ children, footer, label }); if (open) last.current = { children, footer, label };
  const shown = open ? { children, footer, label } : last.current;
  const live = open && inline;
  useEffect(() => {
    if (!live || pane) return undefined;
    const a = document.activeElement; opener.current = a && a !== document.body && !ref.current?.contains(a) ? a : opener.current;
    ref.current?.focus({ preventScroll: true });
    return undefined;
  }, [live, id, pane]);
  useEffect(() => { if (live) return () => { const o = opener.current; opener.current = null; setTimeout(() => { const t = document.activeElement; if (o && document.contains(o) && (!t || t === document.body)) o.focus?.({ preventScroll: true }); }, 0); }; return undefined; }, [live]);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [id]);
  const body = loading && open ? <QuickLook.Skeleton /> : shown.children;
  if (!inline) {
    if (pane) return null;
    return <Sheet open={open} onClose={() => closeRef.current?.()} label={shown.label} width={384} className={`v-quick-sheet ${className}`.trim()} footer={shown.footer}>{drawer && onClose && <IconButton icon="XClose" label="Close the quick look" onClick={onClose} tooltip={false} className="v-quick-x" />}{body}</Sheet>;
  }
  if (!open) return null;
  return (
    <aside ref={ref} className={`v-quick${pane ? ' v-quick--pane' : ''} ${className}`.trim()} aria-label={label} tabIndex={-1} data-v-enter="" data-look={id || undefined}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented || !onClose || pane) return;
        if (document.querySelector('.v-sheet, .v-modal, [role="menu"], [role="listbox"]')) return; // the thing on top closes itself first
        e.preventDefault(); e.stopPropagation(); onClose();
      }}>
      {!pane && onClose && <IconButton icon="XClose" label="Close the quick look" onClick={onClose} tooltip={false} className="v-quick-x" />}
      <div ref={scroller} className="v-quick-scroll lay-scroll">{body}</div>
      {footer && <div className="v-quick-foot">{footer}</div>}
    </aside>
  );
}
QuickLook.Skeleton = function QuickLookSkeleton() {
  return (
    <div className="v-quick-sk" aria-hidden="true">
      <SkeletonBlock width={96} height={96} radius="var(--v-radius-lg)" />
      <SkeletonBlock width="70%" height={24} />
      <SkeletonBlock width="45%" height={16} />
      <div className="v-quick-sk-row"><SkeletonBlock height={44} radius="var(--v-radius-md)" /><SkeletonBlock height={44} radius="var(--v-radius-md)" /><SkeletonBlock height={44} radius="var(--v-radius-md)" /></div>
      <SkeletonBlock height={56} radius="var(--v-radius-md)" />
      <SkeletonText lines={4} />
    </div>
  );
};

export const quickLookStyles = `
  .v-split { display: flex; flex: 1 1 auto; min-height: 0; min-width: 0; }
  .v-split > .lay-scroll { flex: 1 1 auto; min-width: 0; }
  .v-quick { position: relative; flex: 0 0 var(--v-quick-w); width: var(--v-quick-w); min-height: 0; min-width: 0; display: flex; flex-direction: column; background: var(--v-surface-1); border-left: 1px solid var(--v-border); outline: 0; animation: v-quick-in var(--v-dur-base) var(--v-ease-out) both; }
  .v-quick-scroll { flex: 1 1 auto; min-height: 0; padding: var(--v-space-5); }
  :is(.v-quick, .v-quick-sheet) .v-quick-x { position: absolute; top: var(--v-space-2); right: var(--v-space-2); z-index: 1; }
  .v-quick-foot { flex-shrink: 0; padding: var(--v-space-3) var(--v-space-5); border-top: 1px solid var(--v-border); background: var(--v-surface-1); }
  .v-quick--pane { flex: 1 1 0; width: auto; background: var(--v-bg); animation: none; }
  .v-split:has(> .v-quick--pane) > .lay-scroll { flex: 0 0 var(--v-pane-list, 400px); width: var(--v-pane-list, 400px); }
  .v-quick-sk { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .v-quick-sk-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--v-space-2); }
  @keyframes v-quick-in { from { opacity: 0; transform: translateX(var(--v-space-4)); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .v-quick { animation: none; } }
  /* A message stands beside an open quick look, never over its switches and its last button. */
  @media (min-width: 1024px) { body:has(.v-quick:not(.v-quick--pane), .v-quick-sheet) .v-toasts { right: calc(var(--v-quick-w) + var(--v-space-6)); } }
  [data-v-motion='reduce'] .v-quick { animation: none; }
`;
