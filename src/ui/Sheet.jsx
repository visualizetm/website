import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import useFocusTrap from './useFocusTrap';
import useScrollLock from './useScrollLock';
import useMediaQuery, { DESKTOP_QUERY } from './useMediaQuery';
import { portalRoot } from './portal';
import { durationMs } from './motion';

const FLICK = 0.5; // px per ms: a quick downward flick dismisses a bottom sheet
/**
 * Sheet: bottom sheet on mobile (drag handle, sized to content, swipe down to
 * dismiss, respects --v-safe-bottom), right side panel on desktop. Focus trap,
 * scroll lock, Escape closes, z from --v-z-sheet.
 * @param {object} props
 * @param {boolean} props.open
 * @param {Function} props.onClose
 * @param {import('react').ReactNode} [props.title]
 * @param {import('react').ReactNode} [props.description]
 * @param {import('react').ReactNode} [props.footer] pinned action row
 * @param {number|string} [props.width=420] desktop panel width
 * @param {boolean} [props.tall] mobile: take the full height instead of fitting content
 * @param {string} [props.label] aria-label when there is no title
 * @param {{label: string, onClick: Function, disabled?: boolean}} [props.confirm] Less Clutter: a check in the header, opposite the X (the X moves to the left of the title), for a sheet that applies a choice
 */
export default function Sheet({ open, onClose, title, description, footer, width = 420, tall = false, label, confirm = null, className = '', children }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const drag = useRef(null);
  const boxRef = useRef(null);
  const close = useCallback(() => onClose?.(), [onClose]);
  /* A sheet opened by a long press must not be closed by the release of that same touch: backdrop clicks in its first moments are ignored. */
  const openedAt = useRef(0);
  useEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);
  const closeFromBackdrop = () => { if (Date.now() - openedAt.current > 400) close(); };

  useEffect(() => {
    if (open) { setMounted(true); setClosing(false); setDragY(0); return undefined; }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => { setMounted(false); setClosing(false); }, durationMs('--v-dur-base') + 60);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useScrollLock(mounted);
  useFocusTrap(boxRef, open && mounted, { onEscape: close });

  /* The sheet follows the finger from the handle, the title and (when it is scrolled to the top) the body. Release past a third of
     its height, or with a flick, dismisses; less springs back. */
  const release = (dy) => {
    const d = drag.current; if (!d) return;
    const v = dy / Math.max(1, performance.now() - d.t0);
    const h = boxRef.current?.getBoundingClientRect().height || 300;
    drag.current = null;
    if (dy > h / 3 || (v > FLICK && dy > 40)) close(); else setDragY(0);
  };
  const onPointerDown = (e) => {
    if (desktop || e.target.closest?.('.v-sheet-x, .v-sheet-ok, button, a, input')) return; // a control in the header keeps its own tap: a captured pointer would hand the click to the header
    drag.current = { y0: e.clientY, t0: performance.now() };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => { if (drag.current) setDragY(Math.max(0, e.clientY - drag.current.y0)); };
  const onPointerUp = (e) => { if (drag.current) release(e.clientY - drag.current.y0); };

  /* The body: a downward drag that starts while it is scrolled to the top takes the sheet with it (touch only). */
  useEffect(() => {
    const body = boxRef.current?.querySelector('.v-sheet-body');
    if (!mounted || desktop || !body) return undefined;
    let t = null;
    const start = (e) => { if (e.touches.length === 1 && body.scrollTop <= 0) t = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, on: false, t0: performance.now() }; };
    const move = (e) => {
      if (!t) return;
      const dy = e.touches[0].clientY - t.y0; const dx = e.touches[0].clientX - t.x0;
      if (!t.on) { if (dy > 8 && dy > Math.abs(dx) * 1.2 && body.scrollTop <= 0) { t.on = true; drag.current = { y0: t.y0, t0: t.t0 }; } else if (dy < -4 || Math.abs(dx) > 8) { t = null; return; } else return; }
      if (e.cancelable) e.preventDefault();
      setDragY(Math.max(0, dy));
    };
    const end = (e) => { if (t?.on) release(Math.max(0, (e.changedTouches?.[0]?.clientY ?? t.y0) - t.y0)); t = null; };
    body.addEventListener('touchstart', start, { passive: true });
    body.addEventListener('touchmove', move, { passive: false });
    body.addEventListener('touchend', end);
    body.addEventListener('touchcancel', end);
    return () => { body.removeEventListener('touchstart', start); body.removeEventListener('touchmove', move); body.removeEventListener('touchend', end); body.removeEventListener('touchcancel', end); };
  });

  /* The screen behind recedes while a bottom sheet is up: --v-recede runs 1 (sheet at rest) to 0 (sheet gone), following the drag. At most a 4 percent scale. */
  /* A sheet that stays in the tree closed (FilterSheet keeps its Sheet and passes open) gives the screen back when it unmounts its
     box: the recede it set is cleared then, and only a sheet that set it clears it. */
  const receded = useRef(false);
  useEffect(() => {
    const root = document.querySelector('.lay-root');
    if (!root || desktop) return undefined;
    if (!mounted) { if (receded.current) { root.removeAttribute('data-v-recede'); root.style.removeProperty('--v-recede'); receded.current = false; } return undefined; }
    const h = boxRef.current?.getBoundingClientRect().height || 400;
    const r = closing ? 0 : Math.max(0, 1 - dragY / h);
    root.setAttribute('data-v-recede', dragY ? 'drag' : 'on');
    root.style.setProperty('--v-recede', String(r));
    receded.current = true;
    return undefined;
  }, [mounted, closing, dragY, desktop]);
  useEffect(() => () => { const root = document.querySelector('.lay-root'); if (root) { root.removeAttribute('data-v-recede'); root.style.removeProperty('--v-recede'); } }, []);

  if (!mounted) return null;
  const root = portalRoot();
  if (!root) return null;
  return createPortal(
    <div className={`v-sheet-back${closing ? ' is-closing' : ''}`} onClick={closeFromBackdrop}>
      <div ref={boxRef} className={`v-sheet ${desktop ? 'v-sheet--side' : 'v-sheet--bottom'}${tall ? ' v-sheet--tall' : ''}${closing ? ' is-closing' : ''} ${className}`.trim()}
        data-v-enter="" role="dialog" aria-modal="true" aria-label={typeof title === 'string' && title ? undefined : (label || 'Details')} aria-labelledby={typeof title === 'string' && title ? 'v-sheet-title' : undefined} tabIndex={-1}
        style={{ width: desktop ? (typeof width === 'number' ? `${width}px` : width) : undefined, transform: dragY ? `translateY(${dragY}px)` : undefined, transition: dragY ? 'none' : undefined }}
        onClick={(e) => e.stopPropagation()}>
        {!desktop && <div className="v-sheet-handle" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}><span /></div>}
        {(title || description) && (
          <div className={`v-sheet-head${confirm ? ' v-sheet-head--confirm' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            <div className="v-sheet-text">
              {title && (typeof title === 'string' ? <h2 id="v-sheet-title" className="v-sheet-title">{title}</h2> : <div className="v-sheet-title" aria-hidden="true">{title}</div>)}
              {description && <p className="v-sheet-desc">{description}</p>}
            </div>
            <button type="button" className="v-sheet-x" onClick={close} aria-label="Close"><XClose width={18} height={18} /></button>
            {confirm && <button type="button" className="v-sheet-ok" onClick={confirm.onClick} disabled={confirm.disabled} aria-label={confirm.label}><Check width={20} height={20} /></button>}
          </div>
        )}
        <div className="v-sheet-body">{children}</div>
        {footer && <div className="v-sheet-foot">{footer}</div>}
      </div>
    </div>,
    root,
  );
}

export const sheetStyles = `
  /* The screen behind a bottom sheet scales back (4 percent at most) and returns as the sheet leaves; --v-recede is written by Sheet. */
  [data-v-recede] .sh-col { transform: scale(calc(1 - 0.04 * var(--v-recede, 0))); transform-origin: center 30%; border-radius: calc(var(--v-radius-xl) * var(--v-recede, 0)); overflow: hidden; transition: transform var(--v-dur-base) var(--v-ease-out), border-radius var(--v-dur-base) var(--v-ease-out); }
  [data-v-recede='drag'] .sh-col { transition: none; }
  .v-sheet-back { position: fixed; inset: 0; z-index: var(--v-z-sheet); background: var(--v-overlay); backdrop-filter: blur(3px); display: flex; align-items: flex-end; justify-content: center; animation: v-fade var(--v-dur-base) var(--v-ease-out) both; }
  .v-sheet-back.is-closing { animation: v-fade var(--v-dur-base) var(--v-ease-out) reverse both; }
  @keyframes v-fade { from { opacity: 0; } to { opacity: 1; } }
  .v-sheet { display: flex; flex-direction: column; min-width: 0; background: var(--v-surface-1); border: 1px solid var(--v-border-strong); color: var(--v-text); box-shadow: var(--v-shadow-3); outline: 0; }
  .v-sheet--bottom { width: 100%; max-height: calc(100dvh - var(--v-space-8) - var(--v-inset-top)); border-radius: var(--v-radius-xl) var(--v-radius-xl) 0 0; border-bottom: 0; padding-bottom: var(--v-inset-bottom); animation: v-sheet-up var(--v-dur-slow) var(--v-ease-out) both; transition: transform var(--v-dur-base) var(--v-ease-out); }
  .v-sheet--bottom.v-sheet--tall { height: calc(100dvh - var(--v-space-8) - var(--v-inset-top)); }
  .v-sheet--bottom.is-closing { animation: v-sheet-up var(--v-dur-base) var(--v-ease-out) reverse both; }
  @keyframes v-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
  .v-sheet--side { position: absolute; top: 0; right: 0; bottom: 0; max-width: 100%; height: 100%; border-top: 0; border-bottom: 0; border-right: 0; animation: v-sheet-in var(--v-dur-slow) var(--v-ease-out) both; }
  .v-sheet--side.is-closing { animation: v-sheet-in var(--v-dur-base) var(--v-ease-out) reverse both; }
  @keyframes v-sheet-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
  .v-sheet-handle { display: flex; justify-content: center; padding: var(--v-space-3) 0 var(--v-space-1); touch-action: none; cursor: grab; flex-shrink: 0; }
  .v-sheet-handle span { width: 40px; height: 5px; border-radius: var(--v-radius-pill); background: var(--v-border-strong); }
  .v-sheet-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--v-space-3); padding: var(--v-space-3) var(--v-space-5) var(--v-space-3); flex-shrink: 0; touch-action: none; }
  .v-sheet--side .v-sheet-head { padding-top: var(--v-space-5); border-bottom: 1px solid var(--v-border); touch-action: auto; }
  .v-sheet-text { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .v-sheet-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); text-transform: var(--v-title-case, uppercase); font-weight: var(--v-weight-bold); }
  .v-sheet-desc { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .v-sheet-x { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); margin: -6px -10px 0 0; border-radius: var(--v-radius-md); border: 0; background: transparent; color: var(--v-text-2); cursor: pointer; }
  .v-sheet-x:hover { background: var(--v-surface-2); color: var(--v-text); }
  .v-sheet-x:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  /* A sheet that applies a choice: X, the title, a check. */
  .v-sheet-head--confirm { align-items: center; }
  .v-sheet-head--confirm .v-sheet-x { order: -1; margin: 0 0 0 -10px; }
  .v-sheet-head--confirm .v-sheet-text { flex: 1; min-width: 0; }
  .v-sheet-ok { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); margin: 0 -10px 0 0; border-radius: var(--v-radius-md); border: 0; background: transparent; color: var(--v-red-highlight); cursor: pointer; }
  .v-sheet-ok:hover:not(:disabled) { background: var(--v-surface-2); }
  .v-sheet-ok:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .v-sheet-ok:disabled { opacity: 0.4; cursor: default; }
  .v-sheet-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--v-space-2) var(--v-space-5) var(--v-space-5); display: flex; flex-direction: column; gap: var(--v-space-4); }
  .v-sheet-foot { flex-shrink: 0; display: flex; gap: var(--v-space-2); justify-content: flex-end; padding: var(--v-space-3) var(--v-space-5); border-top: 1px solid var(--v-border); background: var(--v-surface-1); }
  .v-sheet-foot > .v-btn { flex: 1; }
  .v-sheet--side .v-sheet-foot > .v-btn { flex: 0 1 auto; }
`;
