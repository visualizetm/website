import { useEffect, useRef } from 'react';
import { Badge, Icon, SkeletonBlock } from '../ui';
/**
 * Mobile tab bar (under 768px), Less Clutter: a floating glass pill with the `tabs` its shell hands it, each an icon over an 11px
 * label, and beside the pill the round + (`fab`, the shell's QuickAdd: the action broken out of the bar). The CRM hands it its four
 * from nav.js (Home, Pipeline, Clients, Today); this file never reads them itself, so the client's app does not carry the CRM's menu.
 * There is no More tab: Home lists everything else. The outer <nav> reserves no layout height (height: 0) so every screen's own
 * scroll content fills the full column and visibly passes behind the pill as it scrolls; every scrolling container (ScrollArea,
 * StickyFooterBar, SaveBar) reserves its own clearance for it through --v-tabbar-now (src/shell/frame.styles.js).
 * The Call Room (src/room) renders the same pill with its own `tabs` and no +; the client's app does with its own. A tab's `say` is what a
 * screen reader hears in place of its label ("Posts, 3 need your yes"); it starts with the label, so the name still holds the words on it.
 *
 * Swipe up to search (docs/MOBILE-UI-GUIDE.md 9.5), when `onSwipeUp` is given: a touch that starts on the pill and moves up lifts
 * the pill and the + with the finger (at most SWIPE_UP_LIFT px); released past SWIPE_UP_COMMIT it opens Search, anything less
 * springs back. It starts on the pill, never on the list, so a list's own scroll is untouched, and a sideways move lets go.
 * Its visible equivalent is Home's search field. The state is written to data-swipe-up on the row for the gesture test.
 */
export const SWIPE_UP_COMMIT = 40;
export const SWIPE_UP_LIFT = 72;
export default function TabBar({ activeId, counts, countsLoading, onGo, hidden = false, tabs = [], fab = null, onSwipeUp = null }) {
  const glassRef = useRef(null);
  const live = useRef(onSwipeUp);
  live.current = onSwipeUp;
  const canSwipe = !!onSwipeUp;
  useEffect(() => {
    const el = glassRef.current; const row = el?.parentElement;
    if (!el || !row || !canSwipe) return undefined;
    let g = null;
    const end = (commit) => { if (!g) return; row.style.transition = ''; row.style.transform = ''; delete row.dataset.swipeUp; g = null; if (commit) live.current?.(); };
    const start = (e) => { if (e.touches.length !== 1) { g = null; return; } const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, on: false, dy: 0 }; };
    const move = (e) => {
      if (!g) return;
      const t = e.touches[0]; const dx = t.clientX - g.x; const dy = t.clientY - g.y;
      if (!g.on) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { g = null; return; } // sideways: not this gesture
        if (dy > -8) return;
        g.on = true; row.dataset.swipeUp = 'dragging'; row.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      g.dy = Math.max(-SWIPE_UP_LIFT, Math.min(0, dy));
      row.style.transform = `translate3d(0, ${g.dy}px, 0)`;
    };
    const up = () => end(!!g?.on && g.dy <= -SWIPE_UP_COMMIT);
    const cancel = () => end(false);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', cancel);
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', up); el.removeEventListener('touchcancel', cancel); };
  }, [canSwipe]);
  /* A small dot under ten, the number at ten and up (the glass bar's own rule; everywhere else a badge shows its exact count). */
  const badgeFor = (count) => (countsLoading ? <SkeletonBlock width={14} height={14} radius="var(--v-radius-pill)" className="sh-tab-skel" /> : count >= 10 ? <Badge count={count} /> : <Badge dot={count > 0} />);
  return (
    <nav className={`sh-tabs${hidden ? ' is-hidden' : ''}`} aria-label="Sections" inert={hidden ? '' : undefined} aria-hidden={hidden || undefined}>
      <div className="sh-tabs-row">
        <div className="sh-tabs-glass" ref={glassRef}>
          {tabs.map(n => {
            const active = n.id === activeId;
            const count = n.badge ? counts?.[n.badge] || 0 : 0;
            const label = n.tabLabel || n.label;
            return (
              <button key={n.id} type="button" className={`sh-tab${active ? ' is-active' : ''}`} data-tab={n.id} onClick={() => onGo(n.id)} aria-current={active ? 'page' : undefined} aria-label={n.say || label}>
                <span className="sh-tab-icon">
                  <Icon icon={n.icon} size="var(--v-icon-md)" />
                  {n.badge ? badgeFor(count) : null}
                </span>
                <span className="sh-tab-label" aria-hidden="true">{label}</span>
              </button>
            );
          })}
        </div>
        {fab && <div className="sh-tabs-fab">{fab}</div>}
      </div>
    </nav>
  );
}

export const tabBarStyles = `
  .sh-tabs { height: 0; flex-shrink: 0; overflow: visible; z-index: var(--v-z-tabbar); }
  @media (min-width: 768px) { .sh-tabs { display: none; } }
  .sh-tabs-row {
    position: fixed; left: var(--v-space-4); right: var(--v-space-4);
    bottom: calc(var(--v-inset-bottom) + var(--v-space-3));
    display: flex; align-items: center; gap: var(--v-space-3);
    transition: transform var(--v-dur-base) var(--v-ease-out), opacity var(--v-dur-base) var(--v-ease-out);
  }
  .sh-tabs-glass {
    flex: 1 1 auto; min-width: 0; height: var(--v-tabbar-h);
    display: flex; align-items: center; justify-content: space-around;
    padding: 0 var(--v-space-2); border-radius: var(--v-radius-pill);
    background: var(--v-glass-bg);
    -webkit-backdrop-filter: blur(var(--v-glass-blur)) saturate(var(--v-glass-saturate));
    backdrop-filter: blur(var(--v-glass-blur)) saturate(var(--v-glass-saturate));
    border: 1px solid var(--v-glass-border);
    box-shadow: var(--v-glass-shadow);
  }
  .sh-tabs-fab { flex: 0 0 auto; display: inline-flex; }
  /* No backdrop-filter support, or the person asked for less transparency: a solid bar reads just as well. */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .sh-tabs-glass { background: var(--v-surface-1); }
  }
  @media (prefers-reduced-transparency: reduce) {
    .sh-tabs-glass { background: var(--v-surface-1); backdrop-filter: none; -webkit-backdrop-filter: none; }
  }
  /* Focused screens (src/shell/chrome.js): the pill and the + slide below the safe area and give their space back; they slide up on Back. */
  .sh-tabs.is-hidden .sh-tabs-row { transform: translateY(calc(100% + var(--v-inset-bottom) + var(--v-space-4))); opacity: 0; pointer-events: none; }
  .sh-tab {
    flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    min-height: var(--v-tap); padding: 0; border: 0; background: transparent; color: var(--v-text-2); cursor: pointer;
    -webkit-tap-highlight-color: transparent; touch-action: manipulation;
    transition: color var(--v-dur-fast) var(--v-ease-out);
  }
  .sh-tab:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; border-radius: var(--v-radius-pill); }
  .sh-tab-icon { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 28px; border-radius: var(--v-radius-pill); transition: background var(--v-dur-fast) var(--v-ease-out); }
  .sh-tab-label { font-size: var(--v-text-tab, 11px); line-height: var(--v-lh-tab, 14px); font-weight: var(--v-weight-semibold); letter-spacing: 0; white-space: nowrap; }
  .sh-tab.is-active { color: var(--v-red-highlight); }
  .sh-tab.is-active .sh-tab-icon { background: var(--v-red-soft); }
  .sh-tab .v-badge { top: -4px; right: 4px; box-shadow: 0 0 0 2px var(--v-surface-2); }
  .sh-tab .v-badge--dot { top: 0; right: 10px; }
  .sh-tab-skel { position: absolute; top: -2px; right: 8px; }
`;
