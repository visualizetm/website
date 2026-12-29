/* Every path of the client's portal, in one table (portal next, docs/portal-approved/SPEC.md sections 2, 5 and 7). PortalApp picks
 * the screen from it, the back tree (src/shell/backTree.js) its parent, the bar and the page title their words, and Rob's preview
 * the paths it lets through, so a new screen is one row here and nothing drifts. Pure and with no imports: node tests load it.
 *
 * A path is relative to the portal's own base: '' or /app for the account, /b/:biz under it for one business, the preview's own
 * path for Rob. A page is a place in the menu. Everything else opens over a page, focused: Back and a title, no menu. `up` is where
 * its Back goes when nothing in the app led to it (a push, a reload, an old link).
 *
 *   /  /project  /money  /files  /t/<id>  /posts                         pages. A page Rob built is /t/<id>, his first is /
 *   /needs  /approve/<id>  /task/<id>  /ask/<24 hex>  /call  /updates  /forms/<id>          over Home
 *   /posts/review  /posts/<24 hex>  /posts/ideas                                            over Posts
 *   /you, and /alerts  /prints  /refer  /review  /settings under it                         You
 *   /posts/practice, /all-set and /task/practice-item                    the walkthrough's own (src/clientapp/tour/). They open only
 *                                                                        from it: safeNext never lets one through, and with no
 *                                                                        walkthrough running the page goes Home (useTour.js)
 *   /tasks                                                               the old name of /needs */
const ID = '([A-Za-z0-9_-]{1,64})';
const TAB = '([A-Za-z0-9_-]{1,32})';
const HEX = '([0-9a-f]{24})';

/* title is what the bar and the browser say. own means the screen draws its own large heading, so a computer does not say it twice. */
const TABLE = [
  { path: '/', screen: 'home', page: 'home', title: 'Home' },
  { path: '/posts', screen: 'posts', page: 'posts', title: 'Posts' },
  { path: '/project', screen: 'project', page: 'project', title: 'Project' },
  { path: '/money', screen: 'money', page: 'money', title: 'Money' },
  { path: '/files', screen: 'files', page: 'files', title: 'Files' },
  { path: `/t/${TAB}`, screen: 'tab', page: '', title: '' },
  { path: '/needs', screen: 'needs', up: '/', title: 'Needs you' },
  { path: '/tasks', screen: 'needs', up: '/', title: 'Needs you', replace: '/needs' },
  { path: `/approve/${ID}`, screen: 'approve', up: '/', title: 'Approve', own: true },
  { path: `/task/${ID}`, screen: 'task', up: '/', title: 'Needs you', own: true },
  { path: `/ask/${HEX}`, screen: 'ask', up: '/', title: 'Needs you', own: true },
  { path: '/call', screen: 'call', up: '/', title: 'Our call' },
  { path: '/updates', screen: 'updates', up: '/', title: 'Latest from me' },
  { path: `/forms/${ID}`, screen: 'form', up: '/', title: 'Questions' },
  { path: '/posts/review', screen: 'posts-review', up: '/posts', title: 'Review' },
  { path: '/posts/ideas', screen: 'posts-ideas', up: '/posts', title: 'Your ideas' },
  { path: '/posts/practice', screen: 'posts-practice', up: '/posts', title: 'Practice' },
  { path: `/posts/${HEX}`, screen: 'post', up: '/posts', title: 'Post' },
  { path: '/you', screen: 'you', up: '/', title: 'You' },
  { path: '/alerts', screen: 'alerts', up: '/you', title: 'Alerts' },
  { path: '/prints', screen: 'prints', up: '/you', title: 'Order more prints' },
  { path: '/refer', screen: 'refer', up: '/you', title: 'Refer someone', own: true },
  { path: '/review', screen: 'review', up: '/you', title: 'Leave a review', own: true },
  { path: '/settings', screen: 'settings', up: '/you', title: 'Settings' },
  { path: '/all-set', screen: 'tour-end', up: '/', title: 'All done', own: true },
].map(r => ({ ...r, re: new RegExp(`^${r.path}$`) }));

/** The path as the table reads it: one leading slash, none at the end. */
export const cleanRel = (rel) => { const p = `/${String(rel || '')}`.replace(/^\/+/, '/'); return p.length > 1 ? p.replace(/\/$/, '') : p; };
const rowOf = (p) => { for (const r of TABLE) { const m = r.re.exec(p); if (m) return { r, id: m[1] || '' }; } return null; };
const pageIn = (up) => (up === '/posts' ? 'posts' : 'home');

/** What a path shows: { screen, id, page, focused, parent, title, own, replace, known }.
 *    screen   the row's name, 'tab' for a page Rob built     id  the part of the path that names one thing, or ''
 *    page     the menu's page it belongs to, lit while it is open. On a portal Rob built that is a page of his own, or 'posts'
 *    focused  Back and a title instead of the menu           parent  where Back goes with nothing before it; '' on a page
 *    replace  the path to go to instead, or ''               known  false for a path nobody has, which shows the first page
 *  `layout` is the portal Rob built ({ tabs: [{ id }] }), when he did: / is his first page, and /project, /money and /files open
 *  his page of that name when he kept one, else his first. */
export function matchPortal(rel, { layout = null } = {}) {
  const tabs = Array.isArray(layout?.tabs) ? layout.tabs.filter(t => t && t.id) : [];
  const first = tabs.length ? tabs[0].id : 'home';
  const hit = rowOf(cleanRel(rel));
  const { r, id } = hit || { r: TABLE[0], id: '' };
  const out = { screen: r.screen, id, page: '', focused: !r.page && r.screen !== 'tab', parent: r.up || '', title: r.title, own: !!r.own, replace: r.replace || '', known: !!hit };
  if (out.focused) { const p = pageIn(r.up); out.page = p === 'posts' ? p : first; return out; }
  if (r.page === 'posts') { out.page = 'posts'; return out; }
  if (tabs.length) {
    const want = r.screen === 'tab' ? id : r.screen === 'home' ? first : r.page;
    const own = tabs.find(t => t.id === want) || tabs[0];
    return { ...out, screen: 'tab', id: own.id, page: own.id, title: own.name || '' };
  }
  /* A built page's path before its portal has been read, or on a portal nobody built: the read decides, Home until then. */
  if (r.screen === 'tab') return { ...out, page: id };
  return { ...out, page: r.page };
}

/* ── The back tree's four questions (src/shell/backTree.js re-exports them; scripts/back-test.mjs holds them) ── */
/** A page of the menu: it has nothing above it. */
export const isPortalRoot = (rel) => { const hit = rowOf(cleanRel(rel)); return !!hit && !hit.r.up; };
/** The parent of a path, one level up; null on a page. A path nobody has backs to Home, never nowhere. */
export const portalParentOf = (rel) => { const hit = rowOf(cleanRel(rel)); return hit ? hit.r.up || null : '/'; };
/** The chrome mode: tabs on a page, focused on everything that opens over one. */
export const portalChromeOf = (rel) => (isPortalRoot(rel) ? 'tabs' : 'focused');
/** The page of today's menu a path lights. A page Rob built is his own; without his portal in hand it reads as Home. */
export const portalTabOf = (rel) => { const m = matchPortal(rel); return m.screen === 'tab' ? 'home' : m.page; };

/** You and what is under it: You's own row in the side menu is the lit one then, not a page. */
export const YOU_SCREENS = ['you', 'alerts', 'prints', 'refer', 'review', 'settings'];

/** Every path but Home as one pattern without its slash, for the paths Rob's frame page takes from its own address
 *  (src/clientapp/PreviewFrame.jsx). Its groups are not captured. */
export const PORTAL_SUBPATHS = TABLE.filter(r => r.path !== '/').map(r => r.path.slice(1).replace(/\((?!\?)/g, '(?:')).join('|');
/** Whether a path is one the portal has. */
export const isPortalPath = (rel) => !!rowOf(cleanRel(rel));
