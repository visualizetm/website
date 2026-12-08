import ChevronLeft from '@untitled-ui/icons-react/build/esm/ChevronLeft';
import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import { Badge, Tooltip, Menu, Avatar, Icon, SkeletonBlock } from '../ui';
import { TAB_NAV, HOME_GROUPS, tabOf } from './nav';
import { knowsBilly } from '../lib/useTeam';

/**
 * Desktop sidebar (768px and up), Less Clutter: the sidebar is the Home list. A Rob row (the account menu), Search (Ctrl K), the
 * four tabs with their counts (Home, Pipeline, Clients, Today), then what Home lists, in Home's own order and from the same
 * source (HOME_GROUPS in nav.js): the numbers and the calendar, Money and docs, Studio, and Settings at the bottom with Collapse.
 * Rows are 44px with the count on the right; a late count (Today's overdue, invoices past due) is red. The row of the screen Rob
 * is on is lit; a screen under a tab (a lead under Pipeline, the calendar under Today) lights its tab when it has no row of its own.
 * Collapsed to the rail every row is an icon with a tooltip and its badge. There is no workspace switcher: one list, always the same.
 */
const GROUP_LABEL = { pipeline: '', clients: 'Money and docs', studio: 'Studio' };

export default function Sidebar({ collapsed, canToggle = true, onToggle, activeId, counts, countsLoading, onGo, onSearch, menuItems, name = 'Rob' }) {
  const groups = HOME_GROUPS.filter(g => g.id !== 'system');
  const settings = HOME_GROUPS.find(g => g.id === 'system')?.items || [];
  const rowIds = new Set([...TAB_NAV, ...HOME_GROUPS.flatMap(g => g.items)].map(n => n.id));
  const litId = rowIds.has(activeId) ? activeId : tabOf(activeId);
  const item = (n) => {
    const count = n.badge ? counts?.[n.badge] || 0 : 0;
    const active = n.id === litId;
    const label = n.tabLabel || n.label;
    const btn = (
      <button key={n.id} type="button" className={`sh-nav${active ? ' is-active' : ''}`} onClick={() => onGo(n.id)} aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? `${label}${count ? `, ${count}${n.late ? ' late' : ''}` : ''}` : undefined} data-nav={n.id}>
        <span className="sh-nav-icon">
          <Icon icon={n.icon} size="var(--v-icon-md)" />
          {collapsed && count > 0 && <Badge count={count} />}
        </span>
        {!collapsed && <span className="sh-nav-label">{label}</span>}
        {!collapsed && n.badge && (countsLoading ? <SkeletonBlock width={22} height={18} radius="var(--v-radius-pill)" /> : count > 0 && <span className={`sh-nav-count${n.late ? ' is-late' : ''}`}>{count}{n.late && <span className="v-sr-only"> late</span>}</span>)}
      </button>
    );
    return collapsed ? <Tooltip key={n.id} label={label} side="right">{btn}</Tooltip> : btn;
  };
  const search = (
    <button type="button" className="sh-nav sh-side-search" onClick={onSearch} aria-label={collapsed ? 'Search' : undefined} data-nav="search">
      <span className="sh-nav-icon"><Icon icon="SearchMd" size="var(--v-icon-md)" /></span>
      {!collapsed && <span className="sh-nav-label">Search</span>}
      {!collapsed && <kbd className="sh-side-kbd">Ctrl K</kbd>}
    </button>
  );
  return (
    <nav className={`sh-side${collapsed ? ' is-collapsed' : ''}`} aria-label="Admin sections">
      <Menu label="Account" align="start" items={menuItems}
        trigger={
          <button type="button" className="sh-side-user" aria-label="Account menu">
            <Avatar name={name} size="sm" />
            {!collapsed && <span className="sh-side-user-text"><strong>{name}</strong><span>Visualize Studio</span></span>}
          </button>
        } />
      <div className="sh-side-top">
        {collapsed ? <Tooltip label="Search (Ctrl K)" side="right">{search}</Tooltip> : search}
        {TAB_NAV.map(item)}
      </div>
      <div className="sh-side-groups">
        {groups.map(g => (
          <div key={g.id} role="group" aria-label={GROUP_LABEL[g.id] || 'Numbers and calendar'} className="sh-group-items" data-group={g.id}>
            {GROUP_LABEL[g.id] && !collapsed && <span className="sh-side-label">{GROUP_LABEL[g.id]}</span>}
            {(collapsed || !GROUP_LABEL[g.id]) && <span className="sh-side-rule" aria-hidden="true" />}
            {g.items.filter(n => n.id !== 'teamday' || knowsBilly() !== false).map(item)}{/* a studio with no caller has no such row, as on Home */}
          </div>
        ))}
      </div>
      <div className="sh-side-bottom">
        <div className="sh-group-items">{settings.map(item)}</div>
        {canToggle && (
          <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="top">
            <button type="button" className="sh-side-toggle" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
              {collapsed ? <ChevronRight width={16} height={16} /> : <ChevronLeft width={16} height={16} />}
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
  .sh-side-brand { display: flex; align-items: center; gap: var(--v-space-4); min-height: var(--v-tap); padding: 0 var(--v-space-2); margin-bottom: var(--v-space-2); border: 0; background: transparent; border-radius: var(--v-radius-md); color: var(--v-sidebar-text); cursor: pointer; }
  .sh-side-brand:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .sh-side.is-collapsed .sh-side-brand { justify-content: center; padding: 0; }
  /* Search and the four tabs, then what Home lists. */
  .sh-side-top { display: flex; flex-direction: column; gap: 2px; margin: var(--v-space-2) 0; }
  .sh-side.is-collapsed .sh-side-top { align-items: center; }
  .sh-side-groups { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: var(--v-space-3); scrollbar-width: none; }
  .sh-side-groups::-webkit-scrollbar { display: none; }
  .sh-group-items { display: flex; flex-direction: column; gap: 2px; }
  .sh-side.is-collapsed .sh-group-items { align-items: center; }
  .sh-side-label { margin: 0; padding: var(--v-space-1) var(--v-space-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  /* The drawer borrows the label; only inside the sidebar does it read the sidebar's own text token (light theme contrast). */
  .sh-side .sh-side-label { color: var(--v-sidebar-text-3); }
  .sh-side-rule { display: block; align-self: stretch; height: 1px; margin: var(--v-space-1) var(--v-space-3); background: var(--v-sidebar-border); }
  .sh-side.is-collapsed .sh-side-rule { align-self: center; width: 24px; margin: var(--v-space-1) 0; }
  .sh-nav-count { flex: 0 0 auto; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); font-weight: var(--v-weight-semibold); font-variant-numeric: tabular-nums; color: var(--v-sidebar-text-3); }
  .sh-nav-count.is-late { color: var(--v-sidebar-active); }
  .sh-nav.is-active .sh-nav-count:not(.is-late) { color: inherit; }
  .sh-side-kbd { flex: 0 0 auto; padding: 1px 6px; border: 1px solid var(--v-sidebar-border); border-radius: var(--v-radius-sm); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-sidebar-text-3); }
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
