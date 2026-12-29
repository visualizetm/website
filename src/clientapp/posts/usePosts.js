import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { memo } from '../memory';
import { answerPractice } from '../tour/practice';
import { mergeItems, reviewQueue, thisMonth, todayKey, shiftMonth, whenOf, isPostId } from '../../lib/plannerView';

/*
 * Posts' one door (portal next, milestone 3): every read and every write of a client's posts goes through here, for the screens
 * inside the portal (src/clientapp/posts/) and for the standalone page (src/pages/Planner.jsx).
 *
 * What it keeps lives in memo('posts') under the door's own address, so the portal can remount a page on every path and the month,
 * the segment, the day and the ticks are still there; forget() empties it on Sign out and on a 401. Nothing is stored.
 *
 * One read per month, shared: two screens asking at once make one request. Beside the month the door answers `waiting` (every post
 * in review, any month) and `near` (Monday of this week to 45 days on), so Review, Ready to post and This week are right at a
 * month's edge. A door that sends neither leaves the month on view, which is what the planner always read.
 *
 * One answer shape, the portal's own: { ok, status, data }. (The planner's old `send` answered { ok, status, json }.)
 */
const STALE_MS = 60 * 1000; // a page opened again within a minute draws what it has and asks nothing
const EMPTY = Object.freeze({ state: 'loading', month: '', months: {}, monthAt: {}, failed: {}, gone: {}, client: null, suggestions: [], waiting: null, near: null, rev: 0, ui: {} });
const SUBS = new Map(); // door -> the screens listening
/* What belongs to the person signed in now. forget() empties it with everything else, so a read that comes back after they signed out
 * finds another key (or none) and is dropped, and the next person never joins a request the last one started. */
const whose = () => { const m = memo('posts'); if (!m.has(WHO)) m.set(WHO, { flight: new Map() }); return m.get(WHO); };
const WHO = Symbol('who');

const snap = (door) => memo('posts').get(door) || EMPTY;
const put = (door, patch) => {
  const was = snap(door);
  memo('posts').set(door, { ...was, ...(typeof patch === 'function' ? patch(was) : patch) });
  for (const fn of SUBS.get(door) || []) fn();
};
const join = (url, q) => `${url}${url.includes('?') ? '&' : '?'}${q}`;
/** The door's address with the business on it once: the root's own (no biz) stays bare. */
export const doorOf = (api, biz) => (biz && !/[?&]biz=/.test(api) ? join(api, `biz=${encodeURIComponent(biz)}`) : api);

const DECIDED = {
  approve: () => ({ status: 'approved' }),
  'request-change': (x) => ({ status: 'making', clientNote: x.note || '', changeReason: x.reason || '' }),
  posted: () => ({ status: 'posted', postedBy: 'client', postedAt: new Date().toISOString() }),
};
const swap = (list, id, set) => (Array.isArray(list) ? list.map(p => (p.id === id ? { ...p, ...set } : p)) : list);

/**
 * @param {object} o
 * @param {string} o.api      the planner's door: '/api/planner', or the read Rob's preview makes
 * @param {string} [o.biz]    the business, '' for the account's own
 * @param {boolean} [o.readOnly] Rob's preview: nothing is ever written
 * @param {Function} [o.inert]   what a write says in the preview (the portal's own toast), given the door action
 * @param {Function} [o.onSignIn] this device is not signed in any more
 * @param {Function} [o.onChange] a decision landed: the counts elsewhere should follow
 * @param {string} [o.post]      the post a link opened: read with its own month when nothing here has it
 */
export default function usePosts({ api = '/api/planner', biz = '', readOnly = false, inert, onSignIn, onChange, post = '' }) {
  const door = doorOf(api, biz);
  const now = useRef({}); // the newest callbacks, so a read or a write under way calls the ones on screen now
  now.current = { inert, onSignIn, onChange };

  const subscribe = useCallback((fn) => {
    if (!SUBS.has(door)) SUBS.set(door, new Set());
    SUBS.get(door).add(fn);
    return () => { SUBS.get(door)?.delete(fn); };
  }, [door]);
  const s = useSyncExternalStore(subscribe, () => snap(door), () => snap(door));
  const month = s.month || thisMonth();

  /** One GET, shared while it runs: { ok, status, data }. */
  const ask = useCallback((q) => {
    const key = `${door} ${q}`;
    const me = whose(); const { flight } = me;
    if (!flight.has(key)) {
      flight.set(key, (async () => {
        try {
          const r = await fetch(join(door, q), { cache: 'no-store', credentials: 'same-origin' });
          return { ok: r.ok, status: r.status, data: r.ok ? await r.json() : null };
        } catch { return { ok: false, status: 0, data: null }; }
      })().then(r => { flight.delete(key); return whose() === me ? r : { ok: false, status: 0, data: null, gone: true }; }));
    }
    return flight.get(key);
  }, [door]);
  /* An answer into memory. A decision made while it was on its way wins: that answer is older than what they just did. */
  const keep = useCallback((d, m) => put(door, (was) => ({
    state: 'ready', client: d.client || null, suggestions: Array.isArray(d.suggestions) ? d.suggestions : [],
    waiting: Array.isArray(d.waiting) ? d.waiting : null, near: Array.isArray(d.near) ? d.near : null,
    months: { ...was.months, [d.month || m]: Array.isArray(d.posts) ? d.posts : [] },
    monthAt: { ...was.monthAt, [d.month || m]: Date.now() }, failed: { ...was.failed, [d.month || m]: false },
  })), [door]);
  const load = useCallback(async (m = '') => {
    const want = m || snap(door).month || thisMonth();
    const rev = snap(door).rev;
    if (snap(door).state !== 'ready') put(door, { state: 'loading' });
    const r = await ask(`month=${encodeURIComponent(want)}`);
    if (r.gone) return r;
    if (r.status === 401) { now.current.onSignIn?.(); return r; }
    if (r.ok && r.data) {
      if (snap(door).rev !== rev) return load(want);
      keep(r.data, want);
      return r;
    }
    if (r.status === 404) { put(door, { state: 'dead' }); now.current.onChange?.('off'); } // the planner itself is off (a month is never missing on its own): the portal reads again and Posts leaves the menu
    else if (snap(door).state !== 'ready') put(door, { state: 'error' });
    else put(door, (was) => ({ failed: { ...was.failed, [want]: true } }));
    return r;
  }, [door, ask, keep]);
  /** One post nothing here has (a link from a push, any month): its own month comes with it. Gone is a line, never a dead page. */
  const find = useCallback(async (id) => {
    const r = await ask(`post=${encodeURIComponent(id)}`);
    if (r.gone) return;
    if (r.status === 401) { now.current.onSignIn?.(); return; }
    if (r.ok && r.data) { keep(r.data, String(r.data.month || '')); if (!mergeItems(r.data.posts, r.data.waiting, r.data.near).some(p => p.id === id)) put(door, (was) => ({ gone: { ...was.gone, [id]: true } })); return; }
    if (r.status !== 404) { put(door, (was) => ({ state: was.state === 'ready' ? 'ready' : 'error', failed: { ...was.failed, [`post ${id}`]: true } })); return; }
    put(door, (was) => ({ gone: { ...was.gone, [id]: true } }));
    if (snap(door).state !== 'ready') load();
  }, [door, ask, keep, load]);

  /* What is here, each item once: the month on view first, then the two lists that reach past its edges, then every other month read. */
  const all = useMemo(() => mergeItems(s.months[month], s.near, s.waiting, ...Object.keys(s.months).filter(m => m !== month).map(m => s.months[m])), [s.months, s.near, s.waiting, month]);
  /* The month on view: its own read, or while that is on its way the part of it that `near` already carries. */
  const loaded = !!s.months[month];
  const items = useMemo(() => s.months[month] || all.filter(i => whenOf(i).startsWith(month)), [s.months, all, month]);
  const item = useMemo(() => (post ? all.find(i => i.id === post) || null : null), [all, post]);

  /* The reads a screen makes on its own. A post's page with nothing in memory asks for that post first, so the link opens on it
     whatever month it is in; every other screen asks for the month on view, again only once it is a minute old. */
  const wantPost = !!post && isPostId(post) && !item && !s.gone[post];
  const at = s.monthAt[month] || 0;
  const failed = !!s.failed[month];
  useEffect(() => {
    if (wantPost) { find(post); return; }
    if (post && s.state === 'ready') return; // a post's page has all it needs
    if (Date.now() - at > STALE_MS) load(month); // a read that failed last time is asked again: one bad minute never keeps old posts up
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [door, month, post, wantPost]);

  /** Try again: the post when it was the post that failed, else the month on view. */
  const retry = useCallback(() => {
    put(door, (was) => ({ state: was.state === 'ready' ? 'ready' : 'loading', failed: { ...was.failed, [`post ${post}`]: false, [month]: false } }));
    return wantPost ? find(post) : load(month);
  }, [door, post, month, wantPost, find, load]);

  /** Every write goes through this one function: the walkthrough's practice is answered first, right here, and never leaves the
   *  browser; Rob's preview answers with its toast; anything else goes to the door with the business on it. */
  const write = useCallback(async (body) => {
    const mine = answerPractice(body); if (mine) return mine;
    if (readOnly) { now.current.inert?.(body?.action); return { ok: false, status: 0, data: {}, preview: true }; }
    try {
      const r = await fetch(door, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(biz ? { ...body, biz } : body) });
      const data = await r.json().catch(() => ({}));
      if (r.status === 401) now.current.onSignIn?.();
      return { ok: r.ok, status: r.status, data: data || {} };
    } catch { return { ok: false, status: 0, data: {} }; }
  }, [door, biz, readOnly]);
  /** One decision on a post: 'ok', or why it did not land: 'stale' (it is not waiting any more, or it is gone; the list is read
   *  again), 'limit', 'invalid', 'preview', 'failed'. */
  const decide = useCallback(async (it, action, extra = {}) => {
    const me = whose();
    const r = await write({ postId: it.id, action, ...extra });
    if (whose() !== me) return 'failed';
    if (r.preview) return 'preview';
    if (r.practice) return 'ok'; // nothing of it is in memory to change, and no count follows it
    if (r.ok) {
      const set = DECIDED[action]?.(extra) || {};
      put(door, (was) => ({ rev: was.rev + 1, waiting: swap(was.waiting, it.id, set), near: swap(was.near, it.id, set), months: Object.fromEntries(Object.entries(was.months).map(([m, list]) => [m, swap(list, it.id, set)])) }));
      now.current.onChange?.(action);
      return 'ok';
    }
    if (r.status === 409 || r.status === 404) { load(); return 'stale'; }
    return r.status === 429 ? 'limit' : r.status === 400 ? 'invalid' : 'failed';
  }, [door, write, load]);
  /** An idea: true once it is in, 'preview' in Rob's preview, 'practice' for the walkthrough's, else the status it failed with. */
  const suggest = useCallback(async (fields) => {
    const me = whose();
    const r = await write({ action: 'suggest', ...fields });
    if (whose() !== me) return 401;
    if (r.preview) return 'preview';
    if (r.practice) return 'practice';
    if (!r.ok) return r.status || 500;
    const idea = r.data?.suggestion || { id: `tmp${Date.now()}`, kind: fields.kind, subject: fields.subject, goal: fields.goal, status: 'new', note: '', createdAt: new Date().toISOString(), seen: false, made: false };
    put(door, (was) => ({ rev: was.rev + 1, suggestions: [idea, ...was.suggestions] }));
    return true;
  }, [door, write]);

  const setMonth = useCallback((m) => put(door, { month: m }), [door]);
  const shift = useCallback((by) => put(door, (was) => ({ month: shiftMonth(was.month || thisMonth(), by) })), [door]);
  const setUi = useCallback((patch) => put(door, (was) => ({ ui: { ...was.ui, ...(typeof patch === 'function' ? patch(was.ui) : patch) } })), [door]);
  const setAlerts = useCallback((alerts) => put(door, (was) => ({ client: was.client ? { ...was.client, alerts } : was.client })), [door]);

  const queue = useMemo(() => reviewQueue(all), [all]);
  return {
    state: s.state, client: s.client, suggestions: s.suggestions, all, items, item, queue, today: todayKey(), ui: s.ui,
    month, monthState: loaded ? 'ready' : failed ? 'error' : 'loading',
    fresh: failed || Date.now() - at <= STALE_MS, // false while a page opened on older memory is reading again
    itemState: item ? 'ready' : !post ? '' : s.gone[post] || (!isPostId(post) && s.state === 'ready') ? 'gone' : s.failed[`post ${post}`] ? 'error' : 'loading',
    load, retry, write, decide, suggest, shift, setMonth, setUi, setAlerts,
  };
}
