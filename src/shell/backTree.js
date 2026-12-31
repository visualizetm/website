/* One back stack (email safety, one back stack, the shell: milestone 2).
 *
 * Back goes up exactly one level in a fixed tree, whatever brought the screen up:
 *
 *   Home, Pipeline, Clients, Today (the four tabs) > record > sub screen (planner, tasks, docs, concepts, quote, compose, showcase, portal, portal tasks, a new project) > the planner's post editor on a phone > sheet
 *   Home > a section list (Invoices, Quotes, Docs, Stickies, Settings and the rest) > its record or editor; Today > Calendar; Home > Analytics, Notifications, Search
 *   Home > Quotes > a quote (/quotes/:id; the old /leads/:id/quote redirects there, quoteRedirect)
 *   Calls > Queue > Room; Summary backs to Calls
 *   any list > its quick look (?look=<id>, the row open beside the list); a record opened from the quick look backs to it
 *   Settings > Design system, Recently Deleted, an emails or notifications tab
 *
 * A screen reached from inside the app carries an origin (nav-history.js) and Back pops the history entry. A
 * screen with no origin (a deep link, a reload, a push notification, a bookmark) backs to its parent here, by a
 * replace, so the stack never grows from a Back. `parentOf` is pure: a path relative to the admin base and its
 * search, to the parent's relative path (with the search it needs), or null at a tab root. A record is an entry's
 * open state on a root, not a path, so `backTarget` reads the entry: an open or a create on a root backs to the
 * root itself (keeping only the Calls hub's ?section=), everything else goes through parentOf.
 *
 * A record is its own path (/clients/:id, /leads/:id, /deals/:id; an older ?open= link still resolves) and backs to its
 * list; its sub screens back to it. AdminApp moves a record to the section that owns its stage when a link names the
 * wrong one (a client's concepts land on /clients/:id, not /leads/:id).
 * Leads, Lists and Triage are sections of the Calls hub (/calls?section=), so their roots read as Calls.
 * Tested by scripts/back-test.mjs on every nav path and every push deep link. */

/* Less Clutter. Two kinds of list screen keep the tab bar:
     TAB_ROOTS  the four tabs (Home, Pipeline at /calls, Clients, Today at /tasks) and Deals, the Pipeline tab's fourth segment with a
                route of its own. No Back: there is nothing above a tab.
     SECTIONS   every other list, one level in. Back goes to Home, where its row is (the calendar backs to Today, whose top bar opens it).
                /leads, /lists, /triage and /booked are older roots AdminApp redirects into the hub and to /deals.
   ROOTS is both: the screens whose chrome is tabs (src/shell/chrome.js). There is no More page; /more is one segment up, Home. */
export const TAB_ROOTS = ['', 'calls', 'clients', 'tasks', 'deals'];
export const SECTIONS = ['analytics', 'pipeline', 'calendar', 'stickies', 'overview', 'projects', 'docs', 'requests', 'drafts', 'invoices', 'quotes', 'orders', 'concepts', 'reviews', 'submissions', 'landing', 'settings', 'leads', 'lists', 'triage', 'booked'];
export const ROOTS = [...TAB_ROOTS, ...SECTIONS];
/* The hub's sections: a root of one of these is /calls?section=<it>. */
export const HUB_SECTIONS = ['triage', 'lists', 'leads'];

const norm = (rel) => { let p = String(rel || '/'); if (!p.startsWith('/')) p = `/${p}`; if (p.length > 1) p = p.replace(/\/+$/, ''); return p || '/'; };
const enc = (s) => encodeURIComponent(String(s));
const params = (search) => new URLSearchParams(String(search || '').replace(/^\?/, ''));

/* The quick look (the desktop job): ?look=<id> on a list's own path is the row open beside it, one level over the list. */
const searchOf = (q) => { const s = q.toString(); return s ? `?${s}` : ''; };
export const lookOf = (search) => params(search).get('look') || '';
export const withLook = (search, id) => { const q = params(search); q.set('look', String(id)); return searchOf(q); };
export const withoutLook = (search) => { const q = params(search); q.delete('look'); return searchOf(q); };

const oneOf = (rel, list) => { const p = norm(rel); if (p === '/') return list.includes(''); const segs = p.split('/').filter(Boolean); return segs.length === 1 && list.includes(segs[0]); };
/** A list screen that keeps the tab bar: a tab root or a section. */
export const isRoot = (rel) => oneOf(rel, ROOTS);
/** One of the tabs (or Deals): nothing above it, so no Back. */
export const isTabRoot = (rel) => oneOf(rel, TAB_ROOTS);

/* A record has its own path (prompt 1b): /clients/:id, /leads/:id, /deals/:id. The section in the path is the one that owns the
   record's stage; AdminApp moves a record to its owner when a link names the wrong one (a client's concepts back to /clients/:id). */
export const RECORD_SECTIONS = ['clients', 'leads', 'deals'];
export const recordPathOf = (section, id) => `/${section}/${enc(id)}`;
/** { section, id } when the path is a record, else null. */
export function recordOf(rel) {
  const m = norm(rel).match(/^\/(clients|leads|deals)\/([^/]+)$/);
  return m ? { section: m[1], id: decodeURIComponent(m[2]) } : null;
}
/** The root a hub section lives at, for a section id (leads, lists, triage) or any other section. */
export const rootPathOf = (section) => (HUB_SECTIONS.includes(section) ? `/calls?section=${section}` : section === 'dashboard' || !section ? '/' : `/${section}`);

/** The parent of a path, one level up the tree; null at the home. */
export function parentOf(rel, search = '') {
  const p = norm(rel);
  const q = params(search);
  // A quick look is one level over its list, tab root or not.
  if (q.get('look')) return `${p}${withoutLook(search)}`;
  if (p === '/') return null;
  if (isTabRoot(p)) return null;
  // The calendar sits behind Today (its top bar opens it); every other section's row is on Home.
  if (p === '/calendar') return '/tasks';
  if (isRoot(p)) return '/';
  let m;
  // The call console: Calls > Queue > Room; Summary backs to Calls.
  if (/^\/calls\/room\/[^/]+$/.test(p)) return '/calls/queue';
  if (p === '/calls/queue' || p === '/calls/summary') return '/calls';
  if (p.startsWith('/calls/')) return '/calls';
  // A record's sub screens back to the record; the record backs to its list (Leads is a section of the Calls hub).
  if ((m = p.match(/^\/clients\/([^/]+)\/(planner|tasks|docs|showcase|requests|responses|portal|portal-tasks)$/))) return recordPathOf('clients', m[1]);
  // Custom forms: the builder (a new form or one form) backs to the record, whose Forms section lists them.
  if ((m = p.match(/^\/clients\/([^/]+)\/forms\/[^/]+$/))) return recordPathOf('clients', m[1]);
  // Planner v2: the editor on a phone is the planner's own sub screen, /clients/:id/planner/:postId, and backs to the planner.
  if ((m = p.match(/^\/clients\/([^/]+)\/planner\/[^/]+$/))) return `${recordPathOf('clients', m[1])}/planner`;
  if ((m = p.match(/^\/clients\/([^/]+)\/projects\/new$/))) return recordPathOf('clients', m[1]);
  if ((m = p.match(/^\/leads\/([^/]+)\/(concepts|quote)$/))) return recordPathOf('leads', m[1]);
  if ((m = p.match(/^\/lists\/([^/]+)\/fill$/))) return `/calls?section=lists&open=${enc(m[1])}`;
  if (p.startsWith('/email/compose')) { const r = q.get('record'); return r ? recordPathOf('leads', r) : '/'; }
  if (/^\/leads\/[^/]+$/.test(p)) return '/calls?section=leads';
  if (/^\/(clients|deals)\/[^/]+$/.test(p)) return `/${p.split('/')[1]}`;
  if (p === '/projects/new') return '/projects';
  if (/^\/docs\/[^/]+$/.test(p)) return '/docs';
  // A quote backs to Quotes, or to the record it was opened for (?lead=, which the old builder's path carries over).
  if (/^\/quotes\/[^/]+$/.test(p)) { const l = q.get('lead'); return l ? recordPathOf('leads', l) : '/quotes'; }
  // Settings holds the design system, Recently Deleted and its tabs.
  if (p === '/design') return '/settings';
  // Billy's day is a page under Settings > Team > Billy, so it backs to the Team group, not to the Settings list.
  if (p === '/settings/team/day') return '/settings/team';
  if (p.startsWith('/settings/')) return '/settings';
  if (p.startsWith('/booked/')) return '/deals';
  // Anything else: one segment up.
  const segs = p.split('/').filter(Boolean);
  return segs.length <= 1 ? '/' : `/${segs.slice(0, -1).join('/')}`;
}

/** The old quote builder's path, /leads/:id/quote, is the Quotes page now: that lead's newest quote when it has one (its id is passed
 *  in), else a new quote for that lead with the package from the link. Both carry ?lead= so Back still lands on the record. null for
 *  any other path. */
export function quoteRedirect(rel, search = '', newestQuoteId = '') {
  const m = norm(rel).match(/^\/leads\/([^/]+)\/quote$/);
  if (!m) return null;
  const lead = decodeURIComponent(m[1]);
  if (newestQuoteId) return `/quotes/${enc(newestQuoteId)}?lead=${enc(lead)}`;
  const pkg = params(search).get('pkg');
  return `/quotes/new?lead=${enc(lead)}${pkg ? `&pkg=${enc(pkg)}` : ''}`;
}

/** Custom forms: /clients/:id/forms (the contract's list path) is the record, where the Forms section lives. */
export function formsRedirect(rel) {
  const m = norm(rel).match(/^\/clients\/([^/]+)\/forms$/);
  return m ? `/clients/${m[1]}` : null;
}

/** Where Back lands for an entry with no origin: { rel, search, state } (rel relative to the base) to a relative path, or null at a root with nothing open. */
export function backTarget(rel, search = '', state = null) {
  const p = norm(rel);
  if (state?.open || state?.create) {
    if (isRoot(p)) {
      const section = params(search).get('section');
      return p === '/' ? '/' : (p === '/calls' && section && HUB_SECTIONS.includes(section) ? `/calls?section=${section}` : p);
    }
    return parentOf(p, search);
  }
  return parentOf(p, search);
}

/** The console mode a path names: builder at /calls, queue, room or summary under it. */
export function callsModeOf(rel) {
  const p = norm(rel);
  if (p === '/calls/queue') return 'queue';
  if (/^\/calls\/room\/[^/]+$/.test(p)) return 'room';
  if (p === '/calls/summary') return 'summary';
  return 'builder';
}
/** The path of a console mode (the room needs the current lead's id). */
export const callsPathOf = (mode, id = '') => (mode === 'queue' ? '/calls/queue' : mode === 'room' ? `/calls/room/${enc(id || 'current')}` : mode === 'summary' ? '/calls/summary' : '/calls');

/* ── Billy's Call Room (/room on the admin host): its own small tree ────────────────────────────────────────────────
 *
 *   Calls (Today | Triage | Leads | Lists)   Callbacks   Me      three roots, each a tab; the hub's segment is ?section=
 *   Calls > a lead > the call room                               the lead card backs to where it was opened from, the call room to its lead
 *   Calls > a lead > booking                                     booking backs to the lead; once booked, the Booked screen backs to Calls
 *   Calls > the session summary                                  backs to Calls
 *
 * Paths are relative to the room's base. A root has no Back (roomParentOf answers null); every other screen is focused
 * (the tab bar hides). Tested by scripts/back-test.mjs. */
export const ROOM_ROOTS = ['', 'callbacks', 'me'];
export const ROOM_SECTIONS = ['today', 'triage', 'leads', 'lists'];
export function isRoomRoot(rel) {
  const segs = norm(rel).split('/').filter(Boolean);
  return segs.length === 0 || (segs.length === 1 && ROOM_ROOTS.includes(segs[0]));
}
/** The parent of a Call Room path, one level up; null at a root. `search` carries ?from= (the place a lead card was opened from). */
export function roomParentOf(rel, search = '') {
  const p = norm(rel);
  if (isRoomRoot(p)) return null;
  let m;
  if ((m = p.match(/^\/(call|book)\/([^/]+)$/))) return `/lead/${m[2]}`;
  if (/^\/lead\/[^/]+$/.test(p)) {
    const from = params(search).get('from');
    if (from === 'callbacks') return '/callbacks';
    return ROOM_SECTIONS.includes(from) && from !== 'today' ? `/?section=${from}` : '/';
  }
  return '/';
}
/** The chrome mode of a Call Room path: tabs on a root, focused everywhere else (the lead card, the call room, booking, the summary). */
export const roomChromeOf = (rel) => (isRoomRoot(rel) ? 'tabs' : 'focused');
/** The tab a Call Room path belongs to. */
export const roomTabOf = (rel) => { const seg = norm(rel).split('/').filter(Boolean)[0] || ''; return seg === 'callbacks' ? 'callbacks' : seg === 'me' ? 'me' : 'calls'; };

/* ── The client portal (the client app at app.visualizeclients.com): its own small tree ────────────────
 *
 *   Home   Posts   Project   Money   Files      the menu's pages, and /t/:id, a page Rob built: nothing above them
 *   Home > Needs you, an approval, a task, an ask, Our call, Latest from me, a form
 *   Home > You > Alerts, Order more prints, Refer someone, Leave a review, Settings
 *   Posts > Review, one post, Your ideas
 *   /b/:id/...                                  a business on a Main portal is its own portal with its own base, so the same tree
 *
 * Paths are relative to the app's base (APP_BASE, /app on localhost). The table is src/clientapp/portal/routes.js, the one the app
 * itself reads, so a screen and its Back can never disagree. A focused screen hides the menu and the round button. Back is one step
 * back when the app opened the screen, so a review opened from Home backs to Home; these are the parents for when nothing led there
 * (a push, a reload). The sheets (Message Rob, Ask for a change, Ask for a time, Pay) are never entries. Tested by
 * scripts/back-test.mjs. */
export { isPortalRoot, portalParentOf, portalChromeOf, portalTabOf } from '../clientapp/portal/routes.js';
