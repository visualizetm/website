/* Custom forms, the client app's side (custom forms job, subagent C; docs/FORMS-CONTRACT.md). The pieces the Home card, Your
 * requests and the form screen share: the one read of the door's `form_get {}` (the open forms and the requests), the Due pill's
 * words, and the plain helpers over a group of answers. Nothing here decides what a client may see: the door does. */
import { useCallback, useEffect, useState } from 'react';
import { usePortal } from '../portal/parts';

/* The last answer per door, in memory: a tab change paints at once and only reads again when the portal reloaded or the
 * answer is older than half a minute (form_get is 120 an hour, and every tab change remounts the screen). */
const LIST = new Map();
const FRESH_MS = 30000;

/** The door's `form_get {}`: { status: 'loading' | 'ready' | 'failed' | 'off', forms, requests, retry, refresh }. 'off' is
 *  Rob's read only portal preview, where the door's POST is never made. */
export function useFormsList() {
  const ctx = usePortal();
  const key = ctx?.api || '';
  const off = !ctx || ctx.readOnly;
  const [state, setState] = useState(() => (LIST.has(key) ? { status: 'ready', ...LIST.get(key).body } : { status: off ? 'off' : 'loading', forms: [], requests: [] }));
  const [gen, setGen] = useState(0);
  const post = ctx?.post; const data = ctx?.data;
  useEffect(() => {
    if (off || !post) return undefined;
    const hit = LIST.get(key);
    if (hit && !gen && hit.data === data && Date.now() - hit.at < FRESH_MS) return undefined;
    let live = true;
    post({ action: 'form_get' }).then((r) => {
      if (!live) return;
      if (r.ok) {
        const body = { forms: Array.isArray(r.data?.forms) ? r.data.forms : [], requests: Array.isArray(r.data?.requests) ? r.data.requests : [] };
        LIST.set(key, { body, at: Date.now(), data });
        setState({ status: 'ready', ...body });
      } else if (r.status !== 401) setState(s => (s.status === 'ready' ? s : { status: 'failed', forms: [], requests: [] }));
    });
    return () => { live = false; };
  }, [key, off, post, data, gen]);
  const retry = useCallback(() => { setState(s => ({ ...s, status: 'loading' })); setGen(g => g + 1); }, []);
  const refresh = useCallback(() => setGen(g => g + 1), []);
  return { ...state, retry, refresh };
}

/** Drop the cached list (after a send, a save or a reply) so the next screen reads the door again. */
export const forgetFormsList = () => LIST.clear();

const dayOf = (ms) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
/** The Due pill: { label, tone } or null. Past due, Due today, Due tomorrow, Due Fri within the week, else Due Dec 22. */
export function dueOf(dueAt, now = Date.now()) {
  const t = Date.parse(dueAt || '');
  if (Number.isNaN(t)) return null;
  const diff = dayOf(t) - dayOf(now);
  if (diff < 0) return { label: 'Past due', tone: 'danger' };
  if (diff === 0) return { label: 'Due today', tone: 'callback' };
  if (diff === 1) return { label: 'Due tomorrow', tone: 'callback' };
  if (diff < 7) return { label: `Due ${new Date(t).toLocaleDateString(undefined, { weekday: 'short' })}`, tone: 'neutral' };
  return { label: `Due ${new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, tone: 'neutral' };
}

/** A group with anything in it. */
export const groupFilled = (g) => Object.values(g || {}).some(v => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== ''));

/** A link typed without its scheme gets https:// (the door keeps only http and https links). */
export const linkOf = (v) => { const s = String(v ?? '').trim(); if (!s) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`; };

/** A failed write in plain words. */
export const failLine = (r) => (r.status === 429 ? 'That is a lot for one day. Try again tomorrow, or text me.'
  : r.status === 0 ? 'You look offline. Try again when you have a signal.' : 'That did not go through. Try again.');
