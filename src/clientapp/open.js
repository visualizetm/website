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
