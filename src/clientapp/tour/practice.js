/*
 * The walkthrough's one store and the practice layer (portal next, docs/portal-approved/SPEC.md section 9;
 * docs/PORTAL-NEXT-PLAN-WALKTHROUGH.md). Pure, no React, nothing here talks to anybody: node tests load it.
 *
 *   One rule        an item is practice only by its id: id, itemId or postId starts with practice- (isPractice).
 *   One layer       answerPractice(body) is the FIRST line of the two doors out of the browser, the portal's `post`
 *                   (portal/PortalApp.jsx) and the planner's `write` (posts/usePosts.js), before the preview's check and before any
 *                   request. A practice body is answered right here, so nothing practice is ever written, pushed or counted.
 *   One store       memo('tour'): where they are, in this browser's memory. forget() empties it on Sign out and on a 401. What is done
 *                   for good lives on the home lead (portal.tour), never on the phone.
 *   One reducer     turn(state, event) is the whole walkthrough. An event that changes nothing answers the very same object.
 *
 * What is on screen is worked out from it: nextOf (the step to do), lineOf (what the bar says), ringOf (the control it rings) and
 * findPages (where payments and files are on a portal Rob arranged). useTour.js runs it, Tour.jsx draws it.
 */
import { CLIENT_COPY as COPY } from '../../shared/clientCopy.js';
import { CARD_TAB } from '../../shared/portalCards.js';
import { moreLine } from '../../shared/portalNeeds.js';
import { memo } from '../memory.js';

/** Every word of it. The other files here read the words from this one place. */
export const WORDS = COPY.clientApp.tour;

/* ── What is practice ── */
export const PRACTICE = { item: 'practice-item', task: 'practice-task', one: 'practice-1', two: 'practice-2', idea: 'practice-idea', message: 'practice-message' };
const OURS = 'practice-';
/** Whether a write is about a practice item. Only the id says so: a real task whose words are "practice-task" is real. */
export const isPractice = (b) => [b?.id, b?.itemId, b?.postId].some(v => typeof v === 'string' && v.startsWith(OURS));

const dayAfter = (today, n) => { const t = Date.parse(`${String(today || '').slice(0, 10)}T12:00:00Z`); return new Date((Number.isFinite(t) ? t : Date.now()) + n * 864e5).toISOString().slice(0, 10); };
/** The two posts to practise on, for tomorrow and the day after so they stand in this order. `shape` draws a neutral picture made from
 *  tokens (the planner's Media); there is no url of any kind in them. */
export const practicePosts = (today) => [[PRACTICE.one, 1, WORDS.post.one], [PRACTICE.two, 2, WORDS.post.two]].map(([id, shape, note]) => ({
  id, shape, note, kind: 'post', format: 'portrait', status: 'review', date: dayAfter(today, shape), time: '', caption: WORDS.post.caption, hashtags: '', slides: [], imageUrl: '',
}));

/* ── The store ──
 * plan     { steps, on } from the server: the steps they have, and the business each one runs on
 * done     the steps done, theirs or this visit's; saved  the ones the server has
 * step     the one running, '' for none, 'end' for the last screen;  at  how far into it;  learned  done, the reason is showing
 * key      the history entry a step was finished on when they got there by themselves (location.key)
 * task     the practice task they wrote, { text, who, done }
 * replay   Show me around again: nothing of it is saved;  over  not again in this visit;  owe  the server has not heard of the end
 * met      they answered the first welcome in this visit, so it does not come back while its one save has still to get through */
export const EMPTY = Object.freeze({ plan: null, done: Object.freeze(['code']), saved: Object.freeze(['code']), step: '', at: 0, learned: false, key: '', task: null, replay: false, over: false, owe: false, met: false });
const IDLE = { step: '', at: 0, learned: false, key: '', task: null };

const with_ = (list, more) => { const add = more.filter(x => !list.includes(x)); return add.length ? [...list, ...add] : list; };
const learn = (s, more = {}) => ({ ...s, ...more, learned: true, done: with_(s.done, [s.step]) });
const planOf = (tour) => ({ steps: Array.isArray(tour?.steps) ? tour.steps : ['code'], on: tour?.on && typeof tour.on === 'object' ? tour.on : {} });
const doneOf = (tour) => (Array.isArray(tour?.done) && tour.done.length ? tour.done : ['code']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* What a practice write moves. A step that is done already takes no more from it: they may play on, nothing changes but the task's own box. */
function practised(s, b) {
  const post = b?.postId; const ticked = s.step === 'task' && s.at === 1 && b?.action === 'task_done' && b.itemId === PRACTICE.task;
  if (ticked) {
    const done = b.done !== false;
    if (s.learned) return s.task?.done === done ? s : { ...s, task: { ...s.task, done } };
    return done ? learn(s, { task: { ...s.task, done } }) : s;
  }
  if (s.learned) return s;
  if (s.step === 'needs' && b?.id === PRACTICE.item) return learn(s);
  if (s.step === 'task' && s.at === 0 && b?.action === 'task_add') return { ...s, at: 1, task: { text: String(b.title || '').trim(), who: b.who === 'rob' ? 'rob' : 'me', done: false } };
  if (s.step === 'approve' && post === PRACTICE.one && s.at === 0) return { ...s, at: 1 };
  if (s.step === 'approve' && post === PRACTICE.two) return learn(s);
  if ((s.step === 'idea' && b?.id === PRACTICE.idea) || (s.step === 'message' && b?.id === PRACTICE.message)) return learn(s);
  return s;
}

/** The next state after one event, or the very same object when nothing changed.
 *   read {tour}      the portal's answer: their plan and what is done, or null once it is finished
 *   start {step}     begin a step at its beginning           leave     the X, or away from it: the step waits
 *   practice {body}  a practice write                        look {n}  the nth practice post is on screen
 *   met              the first welcome was answered: its step, the code, is to be saved now (nobody began means it was not)
 *   arrive {key}     they got where the step wanted          saved {id} the server has it
 *   end              the last screen                         over      not again in this visit
 *   owe {is}         whether the end still has to reach the server
 *   replay {tour}    Show me around again, from the first step */
export function turn(s, ev) {
  switch (ev?.t) {
    case 'read': {
      if (s.replay || s.over) return s;
      if (!ev.tour) return s.plan ? { ...EMPTY, over: true } : s; // finished on another phone, or never shown here
      const plan = planOf(ev.tour); const had = doneOf(ev.tour);
      const kept = s.met && ev.tour.started === false ? had.filter(x => x !== 'code') : had; // the door counts the code as done before it was ever told
      const next = { plan: same(plan, s.plan) ? s.plan : plan, saved: with_(s.saved, kept), done: with_(s.done, had) };
      return next.plan === s.plan && next.saved === s.saved && next.done === s.done ? s : { ...s, ...next };
    }
    case 'met': return s.met ? s : { ...s, met: true, saved: s.saved.filter(x => x !== 'code') };
    case 'start': return { ...s, ...IDLE, step: ev.step };
    case 'leave': return s.step ? { ...s, ...IDLE } : s;
    case 'practice': return practised(s, ev.body);
    case 'look': return s.step === 'approve' && s.at === 1 && !s.learned && ev.n === 2 ? { ...s, at: 2 } : s;
    case 'arrive': return (s.step === 'switch' || s.step === 'find') && !s.learned ? learn(s, { key: String(ev.key || '') }) : s;
    case 'saved': return s.plan && ev.id && !s.saved.includes(ev.id) ? { ...s, saved: with_(s.saved, [ev.id]) } : s;
    case 'end': return { ...EMPTY, over: true, owe: s.owe, met: s.met, step: 'end' };
    case 'over': return { ...EMPTY, over: true, owe: s.owe, met: s.met };
    case 'owe': return s.owe === !!ev.is ? s : { ...s, owe: !!ev.is };
    case 'replay': return ev.tour ? { ...EMPTY, plan: planOf(ev.tour), done: doneOf(ev.tour), saved: doneOf(ev.tour), replay: true, met: s.met } : s;
    default: return s;
  }
}

const MEM = memo('tour');
const HEAR = new Set();
export const tourNow = () => MEM.get('t') || EMPTY;
/** One event into the store. Nothing is said when nothing changed. */
export function tell(ev) {
  const was = tourNow(); const next = turn(was, ev);
  if (next === was) return;
  MEM.set('t', next);
  HEAR.forEach(f => f());
}
/** Hear every change: for useSyncExternalStore. Answers the way to stop. */
export const onTour = (f) => { HEAR.add(f); return () => { HEAR.delete(f); }; };

/** The first line of both doors: a practice write is answered here, in the shape the doors answer, and goes nowhere. null for a real
 *  one, which then goes on its way. It is answered even with no step running, so a late tap can never slip out. */
export function answerPractice(body) {
  if (!isPractice(body)) return null;
  tell({ t: 'practice', body });
  return { ok: true, status: 200, data: {}, practice: true };
}

/* ── What it comes to on screen ── */
/** The step to do next, or '' when every one is done. */
export const nextOf = (s) => s?.plan?.steps.find(id => !s.done.includes(id)) || '';

const holds = (tab, word) => (tab?.blocks || []).some(b => b?.type === 'card' && CARD_TAB[b.ref] === word);
/** Where payments and files are: { from, to, go, why }. from is the page the step opens, to the one it then asks for (null when there is
 *  nothing more to open: they have arrived), go what the bar says on the way and why what it says at the end. `tabs` is the menu
 *  ({ id, label, path }) and `layout` the portal Rob built, when he did: a page is the one with that id, else his first page with a
 *  card of it. */
export function findPages(tabs, layout) {
  const list = Array.isArray(tabs) ? tabs.filter(t => t?.id) : [];
  const rob = Array.isArray(layout?.tabs) ? layout.tabs : [];
  const page = (word) => list.find(t => t.id === word) || list.find(t => t.id === rob.find(r => holds(r, word))?.id) || null;
  const money = page('money'); const files = page('files'); const F = WORDS.say.find;
  if (money && files && money !== files) return { from: money, to: files, go: F.go(files.label || files.name), why: F.why };
  if (money && files) return { from: money, to: null, go: F.both, why: F.both };
  if (money) return { from: money, to: null, go: F.pay, why: F.pay };
  if (files) return { from: files, to: null, go: F.why, why: F.why };
  return { from: list[0] || null, to: null, go: F.none, why: F.none };
}

/** The way to Needs you, where their own list is, said by the row they will see: the last one of the first card on Home, or on a portal
 *  Rob built, whose Home may have no such card, the row on You. `needs` is the door's list; call is true while our call is the card itself,
 *  so all of the list is under it (NextThing.jsx). */
export const listWay = (needs, layout, call = false) => (layout ? WORDS.way.you : WORDS.way.home(moreLine((Array.isArray(needs) ? needs.length : 0) - (call ? 0 : 1)) || COPY.clientApp.now.yourTasks));

/** What the bar says this moment: the one thing to do, or what it was for once it is done. wide is a computer, where Message Rob is a
 *  button with its name; onItem is the practice item's own screen; find is findPages's; way is listWay's. */
export function lineOf(s, { wide = false, onItem = false, find = null, way = '' } = {}) {
  const L = WORDS.say[s?.step];
  if (!L) return '';
  if (s.step === 'find') return (s.learned ? find?.why : find?.go) || (s.learned ? L.why : L.pay);
  if (s.learned) return s.step === 'task' ? L.why(way || WORDS.way.you) : L.why;
  if (s.step === 'needs') return onItem ? L.item : L.go;
  if (s.step === 'task') return s.at === 1 ? L.tick : L.go;
  if (s.step === 'approve') return [L.go, L.next, L.ask][s.at] || L.go;
  if (s.step === 'message') return wide ? L.wide : L.go;
  return L.go;
}

/** The control it rings: a name in RINGS, { tab } for a page of the menu, or '' for none. */
export function ringOf(s, { onItem = false, find = null } = {}) {
  if (!s?.step || s.learned) return '';
  if (s.step === 'needs') return onItem ? 'gotit' : 'open';
  if (s.step === 'task') return s.at === 1 ? 'tick' : 'add';
  if (s.step === 'approve') return ['approve', 'next', 'ask'][s.at] || '';
  if (s.step === 'find') return find?.to ? { tab: find.to.id } : '';
  return { switch: 'switch', idea: 'suggest', message: 'message' }[s.step] || '';
}

/** Each ringed control, by the hook it already carries. */
export const RINGS = {
  switch: 'button.pa-top-switch, button.pa-side-switch',
  open: '.tw-open', gotit: '.tw-got',
  add: '[data-action="task-add"]', tick: `[data-task="${PRACTICE.task}"] .pa-task-box`,
  approve: '.pl-approve', next: '.pl-next', ask: '.pl-ask',
  suggest: '.pl-suggest',
  message: '.pa-fab, .pa-side-msg',
};
/** A ring as one selector, or ''. A tab's id is checked: it goes into a stylesheet. */
export function selectorOf(ring) {
  if (!ring) return '';
  if (typeof ring === 'string') return Object.prototype.hasOwnProperty.call(RINGS, ring) ? RINGS[ring] : '';
  return /^[A-Za-z0-9_-]{1,64}$/.test(String(ring.tab || '')) ? `.sh-tab[data-tab="${ring.tab}"], .pa-side-tab[data-tab="${ring.tab}"]` : '';
}
