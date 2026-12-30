import { useEffect, useReducer, useRef } from 'react';
import { normalizeBrandColor, luminance } from '../shared/color.js';

/*
 * Opening the client app (portal next, docs/PORTAL-NEXT-PLAN-OPENING.md): the answers the page's own first script asked for.
 *
 * index.html asks the door who this is, and for the portal, before any of the app's code is here, and leaves the promises on
 * window.__vzOpen under their own address. readOnce() hands each of them out once, so the first screen waits for one round trip
 * and never asks twice. Everything after that is an ordinary read.
 *
 * Every answer has the app's one shape, { ok, status, data }. A read that takes 15 seconds is stopped and answers status 0, the
 * same as no connection, so no screen can wait for ever.
 */
export const SLOW_MS = 5000;
export const STOP_MS = 15000;

/** One GET: never from a cache, the session's cookie with it, stopped at 15 seconds. */
export async function get(url) {
  const stop = typeof AbortController === 'undefined' ? null : new AbortController();
  const timer = setTimeout(() => stop?.abort(), STOP_MS);
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'same-origin', signal: stop?.signal });
    try { return { ok: r.ok, status: r.status, data: await r.json() }; } catch { return { ok: false, status: r.ok ? 0 : r.status, data: {} }; }
  } catch { return { ok: false, status: 0, data: {} }; } finally { clearTimeout(timer); }
}

const HELD = new Map(); // address -> an answer asked for before anything on screen needed it
const LANDED = new Map(); // the ones of those that are here already
const FLIGHT = new Map(); // address -> the read under way, so two screens asking at once make one request
const hold = (url, p) => { HELD.set(url, p); p.then((r) => { if (r && HELD.get(url) === p) LANDED.set(url, r); }); };
if (typeof window !== 'undefined') for (const [url, p] of Object.entries(window.__vzOpen || {})) hold(url, p);

/** A read shared while it runs. The answer asked for early is given once; a second call after it asks again. */
export function readOnce(url) {
  if (FLIGHT.has(url)) return FLIGHT.get(url);
  const early = HELD.get(url);
  HELD.delete(url); LANDED.delete(url);
  const p = (early ? early.then(r => r || get(url)) : get(url)).finally(() => { if (FLIGHT.get(url) === p) FLIGHT.delete(url); });
  FLIGHT.set(url, p);
  return p;
}
/** The early answer for this address when it is here already, for a screen's first paint. The screen still takes it with readOnce. */
export const landed = (url) => LANDED.get(url) || null;
/** Ask now for what the next screen will need, and answer when it is here. */
export function warm(url) { if (!HELD.has(url)) hold(url, get(url)); return HELD.get(url); }
/** Forget what was asked for and not taken: it belongs to the person who was signed in. */
export function dropEarly() { HELD.clear(); LANDED.clear(); FLIGHT.clear(); }

/*
 * The frame: the only thing this device keeps between two opens. It is what the page looks like before anything is known, so the
 * next open draws it at once: a first name, the business's name, initials and colours, and the menu's words. Never an amount, a
 * post, a task, a message, a link, an id or a token. frameOf() is the whole of what may go in, readFrame() drops anything that is
 * not in that shape, and forget() (src/clientapp/memory.js) clears it on Sign out, on a 401, on a code reset and when another
 * person signs in. index.html reads the same key before this code is here.
 */
const FRAME_KEY = 'vz_app_frame';
const word = (v, n = 60) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const colour = (v) => normalizeBrandColor(v).hex || '';
const shape = (f) => {
  const color = colour(f?.color);
  return { v: 1, first: word(f?.first, 40), place: word(f?.place), initials: word(f?.initials, 3), color, light: !!color && luminance(color) > 0.18, brand: colour(f?.brand), main: f?.main === true, own: f?.own === true,
    tabs: (Array.isArray(f?.tabs) ? f.tabs : []).slice(0, 6).map(t => word(t, 24)).filter(Boolean) };
};
/** What the next open may be drawn from. first is the name the greeting uses; main is All businesses; own says the greeting is
 *  Rob's own words for this account, so the usual one is not drawn in their place (the words themselves are not kept). */
export const frameOf = ({ first, place, initials, color, brand, main, own, tabs }) => shape({ first, place, initials, color, brand, main, own, tabs: (tabs || []).map(t => t?.label) });
export function readFrame() { try { const f = JSON.parse(localStorage.getItem(FRAME_KEY) || 'null'); return f?.v === 1 && typeof f.first === 'string' && Array.isArray(f.tabs) ? shape(f) : null; } catch { return null; } }
export function keepFrame(f) { try { localStorage.setItem(FRAME_KEY, JSON.stringify(f)); } catch { /* storage off: the next open waits for the door */ } }
/* What this device keeps about tips and what they have done (portal/tipRule.js) says a business by its id, so it goes with the names; so does what they went to pay (portal/paying.js). */
const dropTips = () => { try { Object.keys(localStorage).filter(k => /^vz-(tip|did|paying)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch { /* storage off */ } };
/** Gone from the device and from this page: the words index.html wrote on it before the app was here, and a hello still standing. */
export function clearFrame() {
  try { localStorage.removeItem(FRAME_KEY); } catch { /* storage off */ }
  dropTips();
  welcome.stop();
  ['hi', 'you', 'place', 'in', 'mark', 'ink'].forEach(n => page()?.style.removeProperty(`--vz-${n}`));
}
/** Another tab of this browser signed out, or signed someone else in: what it keeps changed under this one. Returns the way to stop. */
export function onFrameChange(fn) {
  if (typeof window === 'undefined') return undefined;
  const heard = (e) => { if (e.key === FRAME_KEY || e.key === null) fn(); };
  window.addEventListener('storage', heard);
  return () => window.removeEventListener('storage', heard);
}

/** What a wait looks like after this long: nothing new, then the page's own shape, then a line about the connection, then what to do. */
export const waitPhase = (ms) => (ms < 500 ? 'quiet' : ms < SLOW_MS ? 'skeleton' : ms < STOP_MS ? 'slow' : 'late');
const HOLD_MS = 300; // a skeleton that shows stays this long, so it never blinks
let opened = false; // the first wait of all began when the page did, unless something of the app stood first
export const drew = () => { opened = true; };
/* and the page's own markup has drawn its skeleton since then, the same boxes (src/clientapp/appBoot.js), so it is not held twice. */
let boxes = typeof document !== 'undefined' && document.documentElement.dataset.vzApp === 'frame';
let standing = null; // when the door's wait began, while it stands: the page that takes over from it goes on with it, it does not start over
let lead = 0; // how long a tap already waited for this page before it was opened
export const waited = (ms) => { lead = ms; };
/** One wait: 'done' when nothing is pending, else waitPhase of how long it has been. `key` names the wait: a new one starts over. */
export function useWait(pending, key = '') {
  const [, again] = useReducer(n => n + 1, 0);
  const w = useRef({ key: null, since: 0, drawn: 0 }).current;
  const now = performance.now();
  if (pending && w.key !== key) { w.since = !opened ? 0 : w.key === null && standing !== null ? standing : now - lead; w.key = key; w.drawn = 0; opened = true; lead = 0; }
  if (!pending && !(w.drawn && now - w.drawn < HOLD_MS)) { w.key = null; boxes = false; }
  const phase = w.key === null ? 'done' : waitPhase(now - w.since);
  if (phase !== 'done' && phase !== 'quiet' && !w.drawn) { w.drawn = boxes ? w.since + 500 : now; boxes = false; }
  const next = phase === 'done' ? 0 : !pending ? HOLD_MS - (now - w.drawn) : phase === 'quiet' ? 500 - (now - w.since) : phase === 'skeleton' ? SLOW_MS - (now - w.since) : phase === 'slow' ? STOP_MS - (now - w.since) : 0;
  useEffect(() => { if (!next) return undefined; const t = setTimeout(again, Math.max(1, Math.ceil(next))); return () => clearTimeout(t); }, [next]);
  useEffect(() => { if (!pending || key !== 'door') return undefined; standing = w.since; return () => { standing = null; }; }, [pending, key, w]);
  return phase;
}

/*
 * The welcome (SPEC section 8): the full page hello when Home is opened, once for each part of the day on this device. index.html
 * starts it before any of this is here and its CSS animation (vz-up, src/clientapp/appBoot.js) is the only clock: 1200ms, then up in
 * 320. Here it is told the one line, that the page behind it can be read (so it goes from 700ms on), or that they tapped.
 */
const PART_KEY = 'vz_app_part';
const page = () => (typeof document === 'undefined' ? null : document.documentElement);
const motion = () => (document.getAnimations?.() || []).find(a => a.animationName === 'vz-up') || null;
const UP_AT = 1200;
const LEAST = 700;
const TAPS = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
/* What my preview frame can play (SPEC section 11): the hello of a part of the day, said at that hour of today, or the first welcome. */
const PLAYS = { morning: 8, afternoon: 14, evening: 19, first: -1 };
export const cleanPlay = (v) => (Object.prototype.hasOwnProperty.call(PLAYS, String(v)) ? String(v) : '');
/** The moment the page greets them at: the hour picked in the preview, else now. */
export const playedAt = (play, now = new Date()) => { const h = PLAYS[cleanPlay(play)]; const d = new Date(now); if (h >= 0) d.setHours(h, 0, 0, 0); return d; };
const write = (sel, text) => { const el = document.querySelector(sel); if (el && el.textContent !== text) el.textContent = text; };
export const welcome = {
  on: () => page()?.dataset.vzWel === '1',
  /** Its words: the hello as the page itself will say it, and the line, which stays empty until it is known to be true. */
  say({ hi = '', line = '' }) { if (!this.on()) return; if (hi) write('.vz-wel-h', hi); write('.vz-wel-l', line); },
  skip() { const a = motion(); if (a && a.currentTime < UP_AT) a.currentTime = UP_AT; },
  /** It is not theirs any more: gone at once, and its words with it. */
  stop() { if (!page()) return; if (this.on()) delete page().dataset.vzWel; write('.vz-wel-h', ''); write('.vz-wel-l', ''); },
  /** The page behind it is ready. With no animation there is nothing to let go. */
  ready() { const a = motion(); if (a) setTimeout(() => this.skip(), Math.max(0, LEAST - a.currentTime)); },
  /** They have been welcomed in this part of the day, whichever way it was. True when it is the first time. */
  mark(part) { try { if (localStorage.getItem(PART_KEY) === part) return false; localStorage.setItem(PART_KEY, part); } catch { /* storage off */ } return true; },
  /** After Sign in on Home, where the page was never opened anew. */
  play({ hi, part }) {
    if (!page() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !this.mark(part)) return;
    write('.vz-wel-h', hi); write('.vz-wel-l', ''); page().dataset.vzWel = '1';
  },
  /** The one I picked in the preview. It is on my own address, where index.html does not run the welcome, so the tap that ends it and
   *  its end are heard here, and this device neither asks nor keeps whether it has played. */
  show(hi) {
    if (!page() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    write('.vz-wel-h', hi); write('.vz-wel-l', ''); page().dataset.vzWel = '1';
    const skip = () => this.skip();
    const end = (e) => { if (e.animationName !== 'vz-up') return; delete page().dataset.vzWel; window.removeEventListener('animationend', end); TAPS.forEach(n => window.removeEventListener(n, skip)); };
    TAPS.forEach(n => window.addEventListener(n, skip, { passive: true })); window.addEventListener('animationend', end);
  },
};
