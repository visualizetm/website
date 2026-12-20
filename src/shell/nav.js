/* ONE definition of every admin destination. The tab bar, the Home list, the sidebar, the command bar's "Jump to" group and the
 * top bar title all render from this array. Active state is derived from the path.
 *
 * Less Clutter: the phone has four tabs (Home, Pipeline, Clients, Today) and a round + beside them. There is no More page: Home lists
 * everything else, grouped (HOME_GROUPS). Analytics is its own page at /analytics. The Calls hub is the Pipeline tab; Deals is one of
 * its four segments and keeps its own route. The Next up queue (/tasks) is the Today tab, and the calendar sits behind it.
 *
 *   id         section id used by AdminApp's branching
 *   label      shown everywhere
 *   icon       Untitled UI icon name (resolved by src/ui/icons.jsx)
 *   path       relative to the admin base ('' = the home)
 *   href       where the entry really goes when that is not its path (a hub section, a filtered list)
 *   workspace  pipeline | clients | studio | system: the group the older sidebar reads (navWorkspace)
 *   group      the older grouping (Pipeline | Clients | Studio | System), still read by navGroups()
 *   pinned     'top' (Home) or 'bottom' (Settings) in the older sidebar
 *   badge      key into the counts object the shell receives (or null)
 *   late       true = the count is something overdue, drawn in red on the Home list and the sidebar
 *   tab        true = one of the phone's four tabs, in tabOrder
 *   home       the Home list's group (pipeline | clients | studio | system) and the row's order in it
 *   hubOnly    a section of the Pipeline hub or a page under Settings: no row of its own anywhere
 *   unlisted   a page that still resolves (a bookmark, a link from a card) but has no row
 */
export const NAV = [
  /* The four tabs. */
  { id: 'dashboard',   label: 'Home',             icon: 'Home02',          path: '',            workspace: 'top',      group: 'Pipeline', badge: null,        tab: true, tabOrder: 0, pinned: 'top' },
  { id: 'calls',       label: 'Pipeline',         icon: 'PhoneCall01',     path: '/calls',      workspace: 'pipeline', group: 'Pipeline', badge: 'calls',     tab: true, tabOrder: 1 },
  { id: 'clients',     label: 'Clients',          icon: 'Briefcase01',     path: '/clients',    workspace: 'clients',  group: 'Clients',  badge: 'clients',   tab: true, tabOrder: 2 },
  { id: 'tasks',       label: 'Today',            icon: 'CheckDone01',     path: '/tasks',      workspace: 'clients',  group: 'Clients',  badge: 'tasks',     tab: true, tabOrder: 3, late: true },
  /* PIPELINE: the work of landing someone. Triage, Leads, Lists and Deals are the hub's four segments. */
  { id: 'triage',      label: 'Triage',           icon: 'Inbox01',         path: '/triage',     href: '/calls?section=triage', workspace: 'pipeline', group: 'Pipeline', badge: 'triage', hubOnly: true },
  { id: 'leads',       label: 'Leads',            icon: 'Users01',         path: '/leads',      href: '/calls?section=leads', workspace: 'pipeline', group: 'Pipeline', badge: 'leads', hubOnly: true },
  { id: 'lists',       label: 'Lists',            icon: 'Rows01',          path: '/lists',      href: '/calls?section=lists', workspace: 'pipeline', group: 'Pipeline', badge: 'lists', hubOnly: true },
  { id: 'analytics',   label: 'Analytics',        icon: 'BarChart01',      path: '/analytics',  workspace: 'pipeline', group: 'Pipeline', badge: null,        home: 'pipeline', homeOrder: 1 },
  { id: 'deals',       label: 'Deals',            icon: 'Zap',             path: '/deals',      workspace: 'pipeline', group: 'Pipeline', badge: 'deals',     home: 'pipeline', homeOrder: 2, late: true },
  { id: 'calendar',    label: 'Calendar',         icon: 'Calendar',        path: '/calendar',   workspace: 'pipeline', group: 'Pipeline', badge: 'calendar',  home: 'pipeline', homeOrder: 3 },
  /* Sticky notes (stickies job): Rob's private notes, after the Calendar since most ride on a meeting. */
  { id: 'stickies',    label: 'Stickies',         icon: 'StickerSquare',   path: '/stickies',   workspace: 'pipeline', group: 'Pipeline', badge: null,        home: 'pipeline', homeOrder: 3.5 },
  { id: 'teamday',     label: "Billy's day",      icon: 'Users01',         path: '/settings/team/day', workspace: 'pipeline', group: 'Pipeline', badge: null, home: 'pipeline', homeOrder: 4, deep: true },
  /* The two older dashboards still resolve (a bookmark, a link) but have no row: Analytics is the one numbers page now. */
  { id: 'pipeline',    label: 'Pipeline overview', icon: 'BarChartSquare01', path: '/pipeline', workspace: 'pipeline', group: 'Pipeline', badge: null,        unlisted: true },
  { id: 'overview',    label: 'Client overview',  icon: 'BarChartSquare01', path: '/overview',  workspace: 'clients',  group: 'Clients',  badge: null,        unlisted: true },
  /* CLIENTS: the work after they say yes. Planner is the Clients screen with a filter applied (href carries the query; path is what the active state matches on). */
  { id: 'projects',    label: 'Projects',         icon: 'Folder',          path: '/projects',   workspace: 'clients',  group: 'Clients',  badge: 'projects',  home: 'clients', homeOrder: 1 },
  { id: 'invoices',    label: 'Invoices',         icon: 'CurrencyDollarCircle', path: '/invoices', workspace: 'clients', group: 'Clients', badge: 'pastDue',  home: 'clients', homeOrder: 2, late: true },
  { id: 'quotes',      label: 'Quotes',           icon: 'Receipt',         path: '/quotes',     workspace: 'clients',  group: 'Clients',  badge: null,        home: 'clients', homeOrder: 3 },
  { id: 'planner',     label: 'Planner',          icon: 'Send01',          path: '/clients',    href: '/clients?filter=planner', search: 'filter=planner', workspace: 'clients', group: 'Clients', badge: 'planner', home: 'clients', homeOrder: 4 },
  { id: 'docs',        label: 'Docs',             icon: 'File02',          path: '/docs',       workspace: 'clients',  group: 'Clients',  badge: null,        home: 'clients', homeOrder: 5 },
  { id: 'requests',    label: 'Requests',         icon: 'ClipboardCheck',  path: '/requests',   workspace: 'clients',  group: 'Clients',  badge: null,        home: 'clients', homeOrder: 5.5 },
  { id: 'drafts',      label: 'Drafts',           icon: 'Mail01',          path: '/drafts',     workspace: 'clients',  group: 'Clients',  badge: 'drafts',    home: 'clients', homeOrder: 6 },
  /* STUDIO: what gets made and what comes in from the site. */
  { id: 'concepts',    label: 'Concepts',         icon: 'Image01',         path: '/concepts',   workspace: 'studio',   group: 'Studio',   badge: 'concepts',  home: 'studio', homeOrder: 1 },
  { id: 'orders',      label: 'Print orders',     icon: 'Package',         path: '/orders',     workspace: 'studio',   group: 'Studio',   badge: 'orders',    home: 'studio', homeOrder: 2 },
  { id: 'reviews',     label: 'Reviews',          icon: 'Star01',          path: '/reviews',    workspace: 'studio',   group: 'Studio',   badge: 'reviews',   home: 'studio', homeOrder: 3 },
  { id: 'submissions', label: 'Submissions',      icon: 'Inbox01',         path: '/submissions', workspace: 'studio',  group: 'System',   badge: 'submissions', home: 'studio', homeOrder: 4 },
  { id: 'landing',     label: 'Landing page',     icon: 'Browser',         path: '/landing',    workspace: 'studio',   group: 'Studio',   badge: null,        home: 'studio', homeOrder: 5 },
  /* SYSTEM. Design (the design system) and Recently Deleted live under Settings only: no row of their own, one level in for Back. */
  { id: 'settings',    label: 'Settings',         icon: 'Settings01',      path: '/settings',   workspace: 'system',   group: 'System',   badge: null,        home: 'system', homeOrder: 1, pinned: 'bottom' },
  { id: 'design',      label: 'Design',           icon: 'Palette',         path: '/design',     workspace: 'system',   group: 'System',   badge: null,        hubOnly: true },
  { id: 'deleted',     label: 'Recently Deleted', icon: 'Trash01',         path: '/settings/deleted', workspace: 'system', group: 'System', badge: null,     hubOnly: true, deep: true },
  /* The bell's page: a focused screen opened from Home, never a row. Search is not a path: it is the shell's one panel (CommandBar). */
  { id: 'notifications', label: 'Notifications',  icon: 'Bell01',          path: '/notifications', workspace: 'system', group: 'System',  badge: null,        hubOnly: true, deep: true },
  /* The Leads segment on its Declined pool: a filter now, kept as an entry so its path still resolves. */
  { id: 'declined',    label: 'Declined',         icon: 'SlashCircle01',   path: '/calls',      href: '/calls?section=leads&pool=declined', search: 'pool=declined', workspace: 'pipeline', group: 'Pipeline', badge: null, hubOnly: true },
];

/* The two workspaces the older sidebar's switcher offers, in order. Studio rides under Clients; system is pinned. */
export const WORKSPACES = [
  { id: 'pipeline', label: 'Pipeline', icon: 'PhoneCall01', blurb: 'cold calling: the work of landing someone' },
  { id: 'clients',  label: 'Clients',  icon: 'Briefcase01', blurb: 'client management: the work after they say yes' },
];
export const WORKSPACE_IDS = WORKSPACES.map(w => w.id);

/* One line per group: the icon the collapsed rail shows and the sentence under the group name. */
export const NAV_GROUP_META = {
  Pipeline: { icon: 'PhoneCall01',  blurb: 'the work of landing someone' },
  Clients:  { icon: 'Briefcase01',  blurb: 'the work after they say yes' },
  Studio:   { icon: 'Palette',      blurb: 'what gets made' },
  System:   { icon: 'Settings01',   blurb: 'the app itself' },
};

export const NAV_GROUPS = ['Pipeline', 'Clients', 'Studio', 'System'];

const listed = (n) => !n.hubOnly && !n.unlisted;

/** Entries grouped in display order (the older sidebar). */
export const navGroups = () => NAV_GROUPS.map(g => ({ group: g, items: NAV.filter(n => n.group === g && listed(n)) }));

/** The items of one workspace, and the Studio rows that ride under Clients. */
export const navWorkspace = (ws) => ({
  items: NAV.filter(n => n.workspace === ws && listed(n) && !n.pinned),
  studio: ws === 'clients' ? NAV.filter(n => n.workspace === 'studio' && listed(n)) : [],
});
export const PINNED_TOP = () => NAV.filter(n => n.pinned === 'top');
export const PINNED_BOTTOM = () => NAV.filter(n => n.pinned === 'bottom');

/** The workspace an entry belongs to, for the switcher that follows the route: studio reads as clients; the pinned entries keep the current one (null). */
export function workspaceOf(id) {
  const n = navById(id);
  if (!n) return null;
  if (n.workspace === 'pipeline') return 'pipeline';
  if (n.workspace === 'clients' || n.workspace === 'studio') return 'clients';
  return null;
}

/** The phone's four tabs, in order. */
export const TAB_NAV = NAV.filter(n => n.tab).sort((a, b) => (a.tabOrder ?? 99) - (b.tabOrder ?? 99));
export const TAB_IDS = TAB_NAV.map(n => n.id);

/** The tab that is lit for an entry: the hub's sections and Deals light Pipeline, the planner filter lights Clients, the calendar
 *  lights Today, and everything Home lists (and Home itself) lights Home. */
export function tabOf(id) {
  if (['calls', 'triage', 'leads', 'lists', 'deals', 'declined'].includes(id)) return 'calls';
  if (id === 'clients' || id === 'planner') return 'clients';
  if (id === 'tasks' || id === 'calendar') return 'tasks';
  return 'dashboard';
}

/** Home's "Everything" list: Pipeline, Clients, Studio, then Settings on its own, each in homeOrder. Nothing a tab already holds. */
const homeRows = (g) => NAV.filter(n => n.home === g).sort((a, b) => (a.homeOrder ?? 99) - (b.homeOrder ?? 99));
export const HOME_GROUPS = [
  { id: 'pipeline', label: 'Pipeline', items: homeRows('pipeline') },
  { id: 'clients',  label: 'Clients',  items: homeRows('clients') },
  { id: 'studio',   label: 'Studio',   items: homeRows('studio') },
  { id: 'system',   label: '',         items: homeRows('system') },
];
/** Every entry the Home list holds (the tab bar's Home badge is none of them: Home shows each count on its own row). */
export const HOME_NAV = HOME_GROUPS.flatMap(g => g.items);

/** Active entry for a path relative to the admin base. Longest path wins so
 *  '/settings/deleted' resolves to Recently Deleted, not Settings. */
export function navForPath(rel, search = '') {
  const p = rel || '/';
  const q = String(search || '').replace(/^\?/, '');
  let best = NAV[0];
  for (const n of NAV) {
    if (!n.path) continue;
    if (p === n.path || p.startsWith(n.path + '/')) {
      // an entry with a search part only matches when the query carries it; among equals the longer path wins
      if (n.search && !q.split('&').includes(n.search)) continue;
      if (!best.path || n.path.length > best.path.length || (n.path.length === best.path.length && n.search)) best = n;
    }
  }
  if (p === '/' || p === '') return NAV[0];
  return best;
}

/** Section id AdminApp branches on for a nav entry. */
export const sectionOf = (entry) => (entry.id === 'deleted' ? 'settings' : entry.id === 'planner' ? 'clients' : entry.id === 'declined' ? 'leads' : entry.id);

/* 'home' is the older name other code may still use for the first screen. */
const ALIASES = { home: 'dashboard' };
export const navById = (id) => NAV.find(n => n.id === (ALIASES[id] || id)) || null;
