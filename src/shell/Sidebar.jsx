import { useEffect, useRef, useState } from 'react';
import { Badge, Tooltip, Menu, Avatar, Icon, SkeletonBlock } from '../ui';
import { SIDE_GROUPS, sideOf, sideCount } from './nav';
import { KEYS, readJSON, writeJSON } from './storage';
import { COPY } from '../shared/copy';
import { knowsBilly } from '../lib/useTeam';

/**
 * The sidebar (768px and up). It draws SIDE_GROUPS (nav.js) and nothing of its own: Rob (the account menu), the five he lives in,
 * Work, Money, then More, with Settings and Collapse at the bottom. The closed list fits an 800px tall window without scrolling.
 *
 * More opens in place and the choice is kept on the device. A screen inside More opens it by itself, without changing that choice;
 * closed by hand there it stays closed until he goes somewhere else. Closed, its row carries what is waiting inside it (red when any
 * of it is late), and it is the lit row when the screen on view is one of its own.
 *
 * A row is 44px with its count on the right; a late count is red and says so to a screen reader. Search is the top bar's field and
 * Ctrl K. Collapsed to the rail every row is an icon with its name as label and title and its badge, More included.
 */
export default function Sidebar({ collapsed, canToggle = true, onToggle, activeId, counts, countsLoading, onGo, menuItems, name = 'Rob' }) {
  const litId = sideOf(activeId);
  const [kept, setKept] = useState(() => readJSON(KEYS.sideGroups, {})?.more === true);
  const [shutOn, setShutOn] = useState(null); // the screen inside More where he closed it by hand
  const listRef = useRef(null);
  const byHand = useRef(false);
  const inside = SIDE_GROUPS.some(g => g.folds && g.items.some(n => n.id === litId));
  const open = inside ? shutOn !== litId : kept;
  useEffect(() => { setShutOn(s => (s === litId ? s : null)); }, [litId]);
  /* What was just opened, and the lit row, are brought into view when the window is too short for the open list. */
  useEffect(() => {
    if (!open) return;
    const target = byHand.current ? '[data-group="more"]' : '.sh-nav.is-active';
    byHand.current = false;
    listRef.current?.querySelector(target)?.scrollIntoView({ block: 'nearest' });
  }, [open, litId]);
  const toggleMore = () => {
    byHand.current = true;
    setShutOn(open && inside ? litId : null); setKept(!open);
    writeJSON(KEYS.sideGroups, { ...readJSON(KEYS.sideGroups, {}), more: !open });
  };

  /* One row, a screen or More: the icon, the name, the count. */
  const row = ({ id, icon, label, count = 0, late = false, words = '', active = false, loading = false, onClick, chevron = false, ...rest }) => {
    return (
      <button key={id} type="button" className={`sh-nav${active ? ' is-active' : ''}`} onClick={onClick} data-nav={id} title={collapsed ? label : undefined} aria-label={collapsed ? `${label}${count ? `, ${words}` : ''}` : undefined} {...rest}>
        <span className="sh-nav-icon">
          <Icon icon={icon} size="var(--v-icon-md)" />
          {collapsed && count > 0 && <Badge count={count} />}
        </span>
        {!collapsed && <span className="sh-nav-label">{label}</span>}
        {!collapsed && (loading ? <SkeletonBlock width={22} height={18} radius="var(--v-radius-pill)" /> : count > 0 && <span className={`sh-nav-count${late ? ' is-late' : ''}`}><span aria-hidden="true">{count}</span><span className="v-sr-only">{words}</span></span>)}
        {!collapsed && chevron && <Icon icon="ChevronDown" size="var(--v-icon-sm)" className="sh-nav-chev" />}
      </button>
    );
  };
  const screen = (n) => {
    const count = n.badge ? counts?.[n.badge] || 0 : 0;
    return row({ id: n.id, icon: n.icon, label: n.tabLabel || n.label, count, late: !!n.late, words: `${count}${n.late ? ' late' : ''}`, active: n.id === litId, loading: !!n.badge && countsLoading, onClick: () => onGo(n.id), 'aria-current': n.id === litId ? 'page' : undefined });
  };
  /* A studio with no caller has no Billy's day, as on Home. */
  const rowsOf = (g) => g.items.filter(n => n.id !== 'teamday' || knowsBilly() !== false);
  const group = (g) => {
    const items = rowsOf(g);
    if (!g.folds) {
      return (
        <div key={g.id} role="group" aria-label={g.label || 'Main'} className="sh-group-items" data-group={g.id}>
          {g.label && !collapsed && <span className="sh-side-label">{g.label}</span>}
          {g.label && collapsed && <span className="sh-side-rule" aria-hidden="true" />}
          {items.map(screen)}
        </div>
      );
    }
    const inIt = open ? { count: 0, late: false } : sideCount(items, counts);
    return (
      <div key={g.id} role="group" aria-label={g.label} className="sh-group-items" data-group={g.id}>
        {collapsed && <span className="sh-side-rule" aria-hidden="true" />}
        {row({ id: g.id, icon: 'DotsHorizontal', label: g.label, count: inIt.count, late: inIt.late, words: `${COPY.desk.moreCount(inIt.count)}${inIt.late ? ', some of it late' : ''}`, active: inside && !open, loading: countsLoading && !open, onClick: toggleMore, chevron: true, 'aria-expanded': open, 'aria-controls': 'sh-side-more' })}
        <div id="sh-side-more" className="sh-group-items" hidden={!open}>{open && items.map(screen)}</div>
      </div>
    );
  };
  return (
    <nav className={`sh-side${collapsed ? ' is-collapsed' : ''}`} aria-label="Admin sections">
      <Menu label="Account" align="start" items={menuItems}
        trigger={
          <button type="button" className="sh-side-user" aria-label="Account menu">
            <Avatar name={name} size="sm" />
            {!collapsed && <span className="sh-side-user-text"><strong>{name}</strong><span>Visualize Studio</span></span>}
          </button>
        } />
      <div className="sh-side-groups" ref={listRef}>{SIDE_GROUPS.filter(g => g.id !== 'system').map(group)}</div>
      <div className="sh-side-bottom">
        {SIDE_GROUPS.filter(g => g.id === 'system').map(group)}
        {canToggle && (
          <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="top">
            <button type="button" className="sh-side-toggle" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
              <Icon icon={collapsed ? 'ChevronRight' : 'ChevronLeft'} size={16} />
              {!collapsed && <span>Collapse</span>}
            </button>
          </Tooltip>
        )}
      </div>
    </nav>
  );
}

export const sidebarStyles = `
  .sh-side {
    display: none; flex-direction: column; flex-shrink: 0;
    width: var(--v-sidebar-w); height: 100%; min-height: 0;
    background: var(--v-sidebar-bg);
    border-right: 1px solid var(--v-sidebar-border); color: var(--v-sidebar-text);
    padding: var(--v-space-3) var(--v-space-2) calc(var(--v-space-3) + var(--v-inset-bottom)) max(var(--v-space-2), env(safe-area-inset-left));
    transition: width var(--v-dur-base) var(--v-ease-out);
  }
  .sh-side.is-collapsed { width: var(--v-sidebar-rail-w); }
  @media (min-width: 768px) { .sh-side { display: flex; } }
  /* The five he lives in, Work, Money, More. The gaps are what an 800px window leaves once every row is 44px. */
  .sh-side-groups { flex: 1; min-height: 0; margin-top: var(--v-space-2); overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: var(--v-space-1); display: flex; flex-direction: column; gap: var(--v-space-2); scrollbar-width: none; }
  .sh-side-groups::-webkit-scrollbar { display: none; }
  .sh-group-items { display: flex; flex-direction: column; gap: 2px; }
  .sh-group-items[hidden] { display: none; }
  .sh-side.is-collapsed .sh-group-items { align-items: center; }
  .sh-side-label { margin: 0; padding: var(--v-space-1) var(--v-space-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  /* The drawer borrows the label; only inside the sidebar does it read the sidebar's own text token (light theme contrast). */
  .sh-side .sh-side-label { color: var(--v-sidebar-text-3); }
  .sh-side-rule { display: block; align-self: stretch; height: 1px; margin: var(--v-space-1) var(--v-space-3); background: var(--v-sidebar-border); }
  .sh-side.is-collapsed .sh-side-rule { align-self: center; width: 24px; margin: var(--v-space-1) 0; }
  .sh-nav-count { flex: 0 0 auto; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums; color: var(--v-sidebar-text-3); }
  .sh-nav-count.is-late { color: var(--v-sidebar-active); }
  .sh-nav.is-active .sh-nav-count:not(.is-late) { color: inherit; }
  .sh-nav-chev { flex: 0 0 auto; color: var(--v-sidebar-text-3); transition: transform var(--v-dur-base) var(--v-ease-out); }
  .sh-nav[aria-expanded='true'] .sh-nav-chev { transform: rotate(180deg); }
  .sh-nav {
    position: relative; display: flex; align-items: center; gap: var(--v-space-3); width: 100%;
    min-height: var(--v-tap); padding: 0 var(--v-space-3); border: 0; border-radius: var(--v-radius-md);
    background: transparent; color: var(--v-sidebar-text-2); cursor: pointer; text-align: left;
    font-family: var(--v-font-body); font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold);
    transition: background var(--v-dur-fast) var(--v-ease-out), color var(--v-dur-fast) var(--v-ease-out);
  }
  .sh-side.is-collapsed .sh-nav { justify-content: center; padding: 0; width: var(--v-tap); }
  .sh-nav:hover:not(:disabled) { background: var(--v-sidebar-hover); color: var(--v-sidebar-text); }
  .sh-nav:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .sh-nav.is-active { background: var(--v-sidebar-active-bg); color: var(--v-sidebar-active); }
  .sh-nav.is-active::before { content: ''; position: absolute; left: -2px; top: 8px; bottom: 8px; width: 3px; border-radius: 2px; background: var(--v-sidebar-active); }
  .sh-side.is-collapsed .sh-nav.is-active::before { left: 0; }
  .sh-nav-icon { position: relative; display: inline-flex; flex-shrink: 0; }
  .sh-nav-label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sh-side-bottom { display: flex; flex-direction: column; gap: 2px; padding-top: var(--v-space-2); border-top: 1px solid var(--v-sidebar-border); }
  .sh-side.is-collapsed .sh-side-bottom { align-items: center; }
  .sh-side-user { display: flex; align-items: center; gap: var(--v-space-3); width: 100%; min-height: var(--v-tap); padding: 0 var(--v-space-2); border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-sidebar-text); cursor: pointer; text-align: left; }
  .sh-side-user:hover { background: var(--v-sidebar-hover); }
  .sh-side-user:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .sh-side.is-collapsed .sh-side-user { justify-content: center; padding: 0; width: var(--v-tap); }
  .sh-side-user-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
  .sh-side-user-text strong { font-size: var(--v-text-sm); }
  .sh-side-user-text span { font-size: var(--v-text-xs); color: var(--v-sidebar-text-3); }
  .sh-side-toggle { display: flex; align-items: center; gap: var(--v-space-2); width: 100%; min-height: var(--v-tap); padding: 0 var(--v-space-3); border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-sidebar-text-2); cursor: pointer; font-family: var(--v-font-body); font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold); }
  .sh-side.is-collapsed .sh-side-toggle { justify-content: center; padding: 0; width: var(--v-tap); }
  .sh-side-toggle:hover { background: var(--v-sidebar-hover); color: var(--v-sidebar-text); }
  .sh-side-toggle:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .sh-side .v-menu, .sh-side .v-menu-trig { width: 100%; }
  .sh-side.is-collapsed .v-menu, .sh-side.is-collapsed .v-menu-trig { width: auto; }
`;
