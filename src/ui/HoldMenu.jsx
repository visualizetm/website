import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { portalRoot } from './portal';
import useFocusTrap from './useFocusTrap';
import useScrollLock from './useScrollLock';
/**
 * HoldMenu: the long press menu (Less Clutter, docs/MOBILE-UI-GUIDE.md 9.6 and 9.7). A long press is the phone's right click:
 * the page behind blurs and dims, the pressed row lifts out of it (a still copy at the row's own place, a little larger, with a
 * shadow), and its actions show right under it, or above when the row sits low on the screen. A tap on an action runs it and
 * closes; a tap anywhere else, Escape or Back closes. Every action here is also in the row's own menu or sheet: this is the
 * shortcut, never the only way. A danger item is red and sits last.
 * States: closed (`target` null), open, an item disabled. Reduced motion: no lift animation, the menu simply shows.
 * @param {object} props
 * @param {Element|null} props.target   the pressed row; null closes
 * @param {string} props.label          names the menu ("Sharpless Tree actions")
 * @param {Array<{id: string, label: string, icon?: string, danger?: boolean, disabled?: boolean, onSelect: Function}>} props.items
 * @param {Function} props.onClose
 */
export default function HoldMenu({ target, label, items = [], onClose }) {
  const boxRef = useRef(null);
  const liftRef = useRef(null);
  const [pos, setPos] = useState(null);
  const open = !!target;
  useScrollLock(open);
  useFocusTrap(boxRef, open && !!pos, { onEscape: onClose });
  /* Measure the row, clone it into the lift, and put the menu where it fits. */
  useLayoutEffect(() => {
    if (!target) { setPos(null); return undefined; }
    const r = target.getBoundingClientRect();
    const vh = window.innerHeight; const vw = window.innerWidth;
    const menuH = Math.min(items.length, 6) * 52 + 16;
    const h = Math.min(r.height, vh * 0.4);
    const below = r.top + h + 8 + menuH <= vh - 16;
    const top = below ? Math.max(16, r.top) : Math.max(16, Math.min(r.top, vh - 16 - h));
    setPos({ left: Math.max(8, r.left), width: Math.min(r.width, vw - 16), top, height: h, menuTop: below ? top + h + 8 : Math.max(16, top - 8 - menuH), menuH });
    return undefined;
  }, [target, items.length]);
  useEffect(() => {
    const lift = liftRef.current;
    if (!lift || !target || !pos) return undefined;
    const copy = target.cloneNode(true);
    copy.removeAttribute('id'); copy.setAttribute('aria-hidden', 'true'); copy.setAttribute('inert', '');
    copy.style.transform = 'none'; copy.style.width = '100%'; copy.style.margin = '0';
    lift.replaceChildren(copy);
    return () => { lift.replaceChildren(); };
  }, [target, pos]);
  if (!open) return null;
  const root = portalRoot();
  if (!root) return null;
  return createPortal(
    <div ref={boxRef} className="v-hold" role="dialog" aria-modal="true" aria-label={label} data-hold="open">
      <button type="button" className="v-hold-back" aria-label="Close the menu" onClick={onClose} tabIndex={-1} />
      {pos && <div ref={liftRef} className="v-hold-lift" style={{ left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.height }} />}
      {pos && (
        <ul className="v-hold-menu" role="menu" aria-label={label} style={{ top: pos.menuTop, left: Math.max(16, pos.left), maxHeight: pos.menuH }}>
          {items.map(it => (
            <li key={it.id} role="none">
              <button type="button" role="menuitem" className={`v-hold-item${it.danger ? ' is-danger' : ''}`} disabled={it.disabled} data-hold-item={it.id} onClick={() => { onClose(); it.onSelect?.(); }}>
                <span className="v-hold-label">{it.label}</span>
                {it.icon && <Icon icon={it.icon} size="var(--v-icon-md)" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>,
    root,
  );
}

export const holdMenuStyles = `
  .v-hold { position: fixed; inset: 0; z-index: var(--v-z-modal); }
  .v-hold-back { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0; border: 0; background: var(--v-overlay); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); cursor: default; animation: v-hold-in var(--v-dur-base) var(--v-ease-out) both; }
  .v-hold-lift { position: absolute; overflow: hidden; border-radius: var(--v-radius-lg); background: var(--v-surface-1); box-shadow: var(--v-shadow-3); pointer-events: none; transform-origin: center; animation: v-hold-lift var(--v-dur-base) var(--v-ease-out) both; }
  .v-hold-lift > * { pointer-events: none; }
  .v-hold-menu { position: absolute; list-style: none; margin: 0; padding: var(--v-space-2) 0; width: min(280px, calc(100vw - 32px)); overflow: auto; border-radius: var(--v-radius-lg); background: var(--v-surface-2); border: 1px solid var(--v-border); box-shadow: var(--v-shadow-3); animation: v-hold-menu var(--v-dur-base) var(--v-ease-out) both; }
  .v-hold-item { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-3); width: 100%; min-height: var(--v-row, 52px); padding: 0 var(--v-space-4); border: 0; background: transparent; color: var(--v-text); font: inherit; font-size: var(--v-text-md); line-height: var(--v-lh-md); text-align: left; cursor: pointer; }
  .v-hold-item + .v-hold-item, li + li > .v-hold-item { border-top: 1px solid var(--v-border); }
  .v-hold-item:hover, .v-hold-item:focus-visible { background: var(--v-surface-3); outline: 0; }
  .v-hold-item.is-danger { color: var(--v-status-danger-text); }
  .v-hold-item:disabled { color: var(--v-text-3); cursor: default; }
  .v-hold-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @keyframes v-hold-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes v-hold-lift { from { transform: scale(1); } to { transform: scale(1.03); } }
  @keyframes v-hold-menu { from { opacity: 0; transform: translateY(-6px) scale(0.98); } to { opacity: 1; transform: none; } }
  [data-v-motion='reduce'] .v-hold-back, [data-v-motion='reduce'] .v-hold-lift, [data-v-motion='reduce'] .v-hold-menu { animation: none; }
  [data-v-motion='reduce'] .v-hold-lift { transform: none; }
  @media (prefers-reduced-motion: reduce) { .v-hold-back, .v-hold-lift, .v-hold-menu { animation: none; } }
`;
