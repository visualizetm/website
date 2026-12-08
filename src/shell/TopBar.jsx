import Bell01 from '@untitled-ui/icons-react/build/esm/Bell01';
import { IconButton, Badge, Avatar, Menu, SkeletonBlock, PageHeader } from '../ui';
/**
 * Top bar (Less Clutter).
 *
 * On a phone it is part of the page, not a toolbar: the title is the page's own heading (30px Inter, sentence case, left
 * aligned), Back sits above it when the screen is deeper than a tab root, and the right side holds at most two icon buttons that
 * belong to the page (the screen declares them through useTopBar({ actions }); a third never renders). Nothing is global: there is
 * no search, no plus and no bell here. Search is the Home field and a swipe up on any list, the + is the round button beside the
 * tab bar, and the bell is one of Home's own two actions.
 *
 * On a computer the bar keeps the breadcrumb, the title, the overview strip, the command bar, quick add, the bell and the account
 * menu.
 *
 * actions: [{ id, label, icon, onClick, disabled, badge }] or, for a menu, { id, label, icon, menu: [...Menu items] }
 */
export const TOP_ACTIONS_MAX = 2;
export default function TopBar({ title, crumbs = [], onBack, focused = false, actions = null, commandBar, overview = null, notifCount, notifLoading, onOpenNotifications, quickAdd = null, menuItems }) {
  const shown = (actions || []).slice(0, TOP_ACTIONS_MAX);
  return (
    <header className={`sh-top${focused ? ' is-focused' : ''}${onBack ? ' has-back' : ''}${shown.length ? ' has-actions' : ''}`}>
      {/* The one page header every screen has (PageHeader): the breadcrumb, the title, Back. */}
      <div className="sh-top-left" key={focused ? 'left-f' : 'left-t'}>
        <PageHeader crumbs={crumbs} title={title} onBack={onBack} />
      </div>
      <div className="sh-top-center">{overview}{commandBar}</div>
      <div className="sh-top-right" key={focused ? 'right-f' : 'right-t'}>
        {shown.map(a => (a.menu
          ? <Menu key={a.id} label={a.label} align="end" items={a.menu} trigger={<IconButton icon={a.icon} label={a.label} tooltip={false} className="sh-top-action" aria-haspopup="menu" data-action={a.id} />} />
          : <IconButton key={a.id} icon={a.icon} label={a.label} onClick={a.onClick} disabled={a.disabled} badge={a.badge || undefined} tooltip={false} className="sh-top-action" data-action={a.id} />))}
        <span className="sh-top-add">{quickAdd}</span>
        <span className="sh-top-bell">
          <IconButton icon={Bell01} label="Notifications" onClick={onOpenNotifications} tooltip={false} className="sh-bell" />
          {notifLoading ? <SkeletonBlock width={16} height={16} radius="var(--v-radius-pill)" className="sh-bell-skel" /> : <Badge count={notifCount} className="sh-bell-badge" />}
        </span>
        <span className="sh-top-avatar">
          <Menu label="Account" align="end" items={menuItems} trigger={<button type="button" className="sh-top-avatarbtn" aria-label="Account menu"><Avatar name="Rob" size="sm" /></button>} />
        </span>
      </div>
    </header>
  );
}

export const topBarStyles = `
  .sh-top {
    position: sticky; top: 0; z-index: var(--v-z-sticky); flex-shrink: 0;
    display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: var(--v-space-3);
    min-height: calc(var(--v-control-h) + var(--v-space-4));
    padding: var(--v-space-2) var(--v-gutter-r) var(--v-space-2) var(--v-gutter-l);
    padding-top: calc(var(--v-space-2) + var(--v-inset-top));
    background: var(--v-surface-1); border-bottom: 1px solid var(--v-border);
  }
  @media (min-width: 768px) { .sh-top { grid-template-columns: minmax(180px, 1fr) minmax(0, 2fr) auto; padding-top: var(--v-space-2); } }
  @keyframes sh-top-in { from { opacity: 0; transform: translateX(8px); } to { opacity: 1; transform: none; } }
  .sh-top-left, .sh-top-right { animation: sh-top-in var(--v-dur-base) var(--v-ease-out) both; }
  /* A phone: the bar is the top of the page, not a toolbar. Back (when the screen is deeper than a tab root) and the title share the
     left; the title is the page's heading (30px, up to two lines); the right holds the page's own actions, at most two. The computer's
     global controls (quick add, the bell, the account menu) are not drawn at all. */
  @media (max-width: 767px) {
    .sh-top { background: var(--v-ground); border-bottom: 0; align-items: start; padding-bottom: var(--v-space-1); }
    .sh-top .v-ph-left { align-items: flex-start; }
    .sh-top .sh-top-title { font-size: var(--v-text-3xl); line-height: var(--v-lh-3xl); letter-spacing: var(--v-ls-3xl); white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; padding: var(--v-space-1) 0; }
    .sh-top .sh-top-add, .sh-top .sh-top-bell { display: none; }
    .sh-top .sh-top-right { min-height: var(--v-tap); }
  }
  .sh-top-left { display: flex; align-items: center; gap: var(--v-space-1); min-width: 0; }
  .sh-top-back { margin-left: calc(-1 * var(--v-space-2)); }
  .sh-top-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); letter-spacing: var(--v-ls-2xl); text-transform: var(--v-title-case, uppercase); font-weight: var(--v-weight-bold); color: var(--v-text); min-width: 0; }
  .sh-top-center { display: none; min-width: 0; justify-content: center; }
  @media (min-width: 768px) { .sh-top-center { display: flex; align-items: center; gap: var(--v-space-3); container-type: inline-size; container-name: topbar; } }
  /* The search always keeps a usable width (180px) and the overview strip (the nav revamp), left of it, gives way first, by the room the
     centre really has (the sidebar takes its share, so the viewport is the wrong ruler): under 700px it drops its labels, and when even the
     three bare pills do not fit beside the search it wraps onto a second line. Never the search, never the title. */
  .sh-top-center .sh-cmd { flex: 1 1 180px; min-width: 180px; }
  .sh-top-center .v-ov { flex: 0 1 auto; min-width: 0; flex-wrap: wrap; justify-content: flex-end; }
  @container topbar (max-width: 699px) { .sh-top-center .v-ov .v-ov-label, .sh-top-center .v-ov .v-ov-extra { display: none; } .sh-top-center .v-ov .v-ov-pill { padding: 0 var(--v-space-2); } }
  .sh-top-right { display: flex; align-items: center; gap: var(--v-space-1); flex-shrink: 0; }
  .sh-top-bell { position: relative; display: inline-flex; }
  .sh-bell-badge { top: 4px; right: 4px; pointer-events: none; }
  .sh-bell-skel { position: absolute; top: 6px; right: 6px; }
  .sh-top-avatar { display: none; }
  @media (min-width: 768px) { .sh-top-avatar { display: inline-flex; margin-left: var(--v-space-1); } }
  .sh-top-avatarbtn { display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); border: 0; border-radius: var(--v-radius-pill); background: transparent; cursor: pointer; }
  .sh-top-avatarbtn:hover { background: var(--v-surface-2); }
  .sh-top-avatarbtn:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
`;
