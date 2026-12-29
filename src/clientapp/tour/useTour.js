/*
 * The walkthrough, running (portal next, SPEC section 9; docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md sections 2 and 3). PortalApp calls it
 * once and puts what it answers in the context as `tour`; Tour.jsx draws it. The state is practice.js's one store, so a business
 * switch, which draws the whole portal again, loses nothing.
 *
 * The step they are on travels in the history entry it opened (location.state.tour). The bar shows on that entry only, so whatever
 * they open by themselves has no bar and is real, and there is nothing to clean up behind them.
 *
 * What it writes is the door's `tour` action: a step once each, one finish, one skip, through the portal's own `post`. Rob's preview
 * and Show me around again run the same code and write nothing. A save that fails waits here and goes out with the next one, with the
 * finish, or on the next read; a finish that fails is sent again the next time the app is opened, and they do not see it in between.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { previewPartUrl, previewGet } from '../previewApi';
import { PRACTICE, WORDS as T, isPractice, tourNow, tell, onTour, nextOf, findPages, lineOf, listWay, ringOf } from './practice.js';

/* Where each step opens. Switching, what needs them and the message start at the app's own Home; the others inside the first business
   that has what they need (plan.on, empty with one business). */
const PATH = { switch: '/', needs: '/', task: '/needs', approve: '/posts/practice', idea: '/posts', find: '/money', message: '/' };
const placeOf = (biz) => (biz ? `/b/${biz}` : '');
const join = (place, path) => (path === '/' ? place || '/' : `${place}${path}`);
const pathOf = (s, step) => join(placeOf(s.plan?.on?.[step]), PATH[step] || '/');
const viewOf = (api) => `${api}${api.includes('?') ? '&' : '?'}view=tour`;

/* The address the browser is at already, when a move is still on its way to the screen: nothing below decides from an old page. */
const settled = (location) => typeof window === 'undefined' || window.location.pathname === location.pathname;

/* One save at a time for the whole app, whichever business is open: the first step done that the server has not heard of, until there
   is none or one fails. It is over the moment it returns: a step done in the same breath as a look that found nothing owed is sent. */
let saving = false;
const send = async (post) => {
  saving = true;
  try {
    for (;;) {
      const s = tourNow();
      const id = s.replay ? '' : s.done.find(x => !s.saved.includes(x));
      if (!id) return;
      const r = await post({ action: 'tour', step: id });
      if (!r?.ok) return;
      tell({ t: 'saved', id });
    }
  } finally { saving = false; }
};

/**
 * @param {object} o
 * @param {object|null} o.data     the door's own answer (its `tour` key is the server's half)
 * @param {string} o.state         'loading' | 'ready' | 'expired' | 'failed'
 * @param {object} o.route         matchPortal's answer, and `rel` the path under this portal's base
 * @param {string} o.tab           the page of the menu that is lit; `tabs` the menu; `layout` the portal Rob built, when he did
 * @param {string} o.bizId         the business open, '' at the app's own root
 * @param {boolean} o.readOnly     Rob's preview; `wide` a computer
 * @param {object} o.location      the router's
 * @param {Function} o.post        the portal's one write; `goApp(path, { replace, tour })` its way to any place in the app
 * @param {Function} o.reload      reads the portal again; `toast` the portal's messages; `api` the door's address
 */
export function useTour({ data, call, state, route, rel, tab, tabs, layout, bizId, readOnly, wide, location, api, post, goApp, reload, toast }) {
  const s = useSyncExternalStore(onTour, tourNow, tourNow);
  const find = useMemo(() => findPages(tabs, layout), [tabs, layout]);
  const way = listWay(data?.needs, layout, call);

  const live = !!s.step && s.step !== 'end' && state === 'ready';
  const active = live && (location.state?.tour === s.step || (s.learned && s.key === location.key));
  const rootHome = !route.focused && !bizId && tab === tabs[0]?.id;
  const left = nextOf(s);
  const card = !!s.plan && !s.over && rootHome && state === 'ready' && !active && !!left;
  const onItem = route.id === PRACTICE.item;
  const item = active && s.step === 'needs' && !s.learned && rootHome;

  /* What a tap needs to know about the screen it was made on. */
  const now = useRef({});
  now.current = { active, readOnly, post, focused: route.focused, here: join(placeOf(bizId), String(rel || '/').replace(/\/+$/, '') || '/') };
  const quiet = () => now.current.readOnly || tourNow().replay;
  const save = useCallback(() => { if (!quiet() && !saving) send((b) => now.current.post(b)); }, []);
  /* The finish does not wait for a step still on its way: the door takes them in either order, and this one must not be lost. */
  const finish = useCallback(async () => { if (quiet()) return; save(); const r = await now.current.post({ action: 'tour', finish: true }); tell({ t: 'owe', is: !r?.ok && r?.status !== 401 }); }, [save]);

  /* 1. Every answer of the door: what is done on any device. Everything done and never finished means the finish did not get through:
        it goes out again now, and nothing of it shows. */
  useEffect(() => {
    if (!data) return;
    tell({ t: 'read', tour: data.tour || null });
    const is = tourNow();
    if (is.owe && is.over) { finish(); return; } // the end that did not get through, now that something does
    if (is.plan && !is.over && !quiet() && !nextOf(is) && !now.current.active) { finish(); tell({ t: 'over' }); return; }
    save();
  }, [data, finish, save]);
  /* 2. A step that is done is saved. */
  useEffect(() => { save(); }, [s.done, save]);
  /* What did not get through goes out again when they open another page or the connection is back: they are never told, so nothing
     may wait for them to notice. Each is asked for once, so with nothing owed this says nothing. */
  const again = useCallback(() => { const is = tourNow(); if (is.owe && is.over) finish(); else save(); }, [finish, save]);
  useEffect(() => { again(); }, [location.key, again]);
  useEffect(() => { if (typeof window === 'undefined') return undefined; window.addEventListener('online', again); return () => window.removeEventListener('online', again); }, [again]);
  /* 3. The two steps that finish by getting there: into a business, and to the page with their files. */
  const sent = location.state?.tour === 'find';
  useEffect(() => {
    if (state !== 'ready' || s.learned || !settled(location)) return;
    if (s.step === 'switch') { if (bizId) tell({ t: 'arrive', key: location.key }); return; }
    if (s.step !== 'find' || route.focused || !find.from) return;
    if (sent && tab !== find.from.id) {
      const to = join(placeOf(bizId), find.from.path);
      if (to !== now.current.here) { goApp(to, { replace: true, tour: 'find' }); return; }
    }
    if (find.to ? tab === find.to.id : sent) tell({ t: 'arrive', key: location.key });
  }, [state, s.step, s.learned, location, sent, bizId, route.focused, find, tab, goApp]);
  /* 4. A page of the walkthrough with no walkthrough behind it (a reload, an old entry, a typed address) is Home. */
  useEffect(() => {
    if (state !== 'ready' || !settled(location)) return;
    const running = !!s.step && s.step !== 'end';
    const lost = route.screen === 'posts-practice' || isPractice({ id: route.id }) ? !running : route.screen === 'tour-end' && s.step !== 'end';
    if (lost) goApp('/', { replace: true });
  }, [state, location, route.screen, route.id, s.step, goApp]);
  /* 5. The second tap of a double tap lands on a screen that was not there for the first one, so it answers nothing: each time the
        walkthrough moves, the page takes no tap for 400ms. The keyboard always works. */
  const ran = useRef(false); const ending = route.screen === 'tour-end';
  useLayoutEffect(() => {
    if (!active && !ran.current) return undefined;
    ran.current = true;
    const page = document.querySelector('.pa-root'); if (!page) return undefined;
    page.style.pointerEvents = 'none'; const t = setTimeout(() => { page.style.pointerEvents = ''; }, 400);
    return () => { clearTimeout(t); page.style.pointerEvents = ''; };
  }, [active, ending, s.step, s.at, s.learned, onItem]);

  /** Their answer to the first welcome, saved as the walkthrough's first step. When it does not get through it waits here like any
   *  other step, and the welcome stays away meanwhile. */
  const meet = useCallback(() => { tell({ t: 'met' }); save(); }, [save]);
  /** Begin a step, the next one when none is named: always from its own beginning. */
  const start = useCallback((step) => {
    const is = tourNow(); const id = typeof step === 'string' && step ? step : nextOf(is);
    if (!is.plan || !id) return;
    const to = pathOf(is, id);
    tell({ t: 'start', step: id });
    goApp(to, { tour: id, replace: now.current.focused || to === now.current.here });
  }, [goApp]);
  /** Next step, or Finish on the last. */
  const next = useCallback(() => {
    if (nextOf(tourNow())) { start(); return; }
    finish();
    tell({ t: 'end' });
    goApp('/all-set', { replace: now.current.focused, tour: 'end' });
  }, [start, finish, goApp]);
  /** The X: the step waits for them, on this device or another. With nothing left to do it was the end. */
  const leave = useCallback(() => {
    if (nextOf(tourNow())) tell({ t: 'leave' }); else { finish(); tell({ t: 'over' }); }
    goApp('/', { replace: now.current.focused || now.current.here === '/' });
  }, [finish, goApp]);
  /** Skip it, for good. It stays when that did not go through, and says so. */
  const skip = useCallback(async () => {
    if (!quiet()) { const r = await now.current.post({ action: 'tour', skip: true }); if (!r.ok) { if (r.status !== 401) toast.error(T.skip.failed); return; } }
    tell({ t: 'over' });
  }, [toast]);
  /** Got it, on the practice item. */
  const got = useCallback(async () => { const r = await now.current.post({ action: 'practice', id: PRACTICE.item }); if (r?.practice) goApp('/', { replace: true, tour: 'needs' }); }, [goApp]);
  /** Show me around again. One that is still under way is simply there on Home; else its steps are asked for, and none of it is saved. */
  const replay = useCallback(async () => {
    const is = tourNow();
    if (is.plan && !is.over && nextOf(is)) { goApp('/'); return; }
    const r = await previewGet(readOnly ? previewPartUrl(api, 'tour') : viewOf(api));
    if (r.status === 401) { reload(); return; } // the portal's own read says who is signed out
    if (!r.ok || !Array.isArray(r.data?.steps)) { toast.error(T.replayFailed); return; }
    tell({ t: 'replay', tour: r.data });
    goApp('/');
  }, [api, readOnly, goApp, reload, toast]);
  /** Whether a sheet opened this very moment is the practice one: only from the step that asks for it, and the message only from the red
   *  button (any other one carries its own words, or says it is real). When unsure it is real. */
  const opens = useCallback((kind, opts = {}) => {
    const is = tourNow();
    if (!now.current.active || is.learned || opts.real) return false;
    return (kind === 'message' && is.step === 'message' && !opts.text) || (kind === 'task' && is.step === 'task' && is.at === 0) || (kind === 'idea' && is.step === 'idea');
  }, []);
  /** The nth practice post is on screen. */
  const look = useCallback((n) => tell({ t: 'look', n }), []);

  const steps = s.plan?.steps;
  return useMemo(() => {
    const list = steps || [];
    return {
      card, item, active, showing: card || active,
      filled: card || (active && s.learned), // its own button is then the screen's one filled button
      step: s.step, learned: s.learned, task: active ? s.task : null,
      line: active ? lineOf(s, { wide, onItem, find, way }) : '', ring: active ? ringOf(s, { onItem, find }) : '',
      n: Math.max(1, list.indexOf(s.step) + 1), of: list.length, last: !left,
      rows: list.map(id => ({ id, title: T.steps[id] || '', done: s.done.includes(id), now: id === left })),
      doneN: list.filter(id => s.done.includes(id)).length, started: list.some(id => id !== 'code' && s.done.includes(id)),
      met: s.met, meet, start, next, leave, skip, got, replay, opens, look,
    };
  }, [steps, s, card, item, active, wide, onItem, find, way, left, meet, start, next, leave, skip, got, replay, opens, look]);
}
