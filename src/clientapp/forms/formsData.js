/* Custom forms, the client app's side (custom forms job, subagent C; docs/FORMS-CONTRACT.md). The pieces the Home card, Your
 * requests and the form screen share: the one read of the door's `form_get {}` (the open forms and the requests), the Due pill's
 * words, and the plain helpers over a group of answers. Nothing here decides what a client may see: the door does. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAutoSave, SAVE_CHIP_LABEL } from '../../lib/useAutoSave';
import { usePortal } from '../portal/parts';
import { previewPartUrl, previewGet } from '../previewApi';
import { memo } from '../memory';
import { newYorkDay } from '../../shared/portalNeeds';

/* The last answer per door, in memory: a tab change paints at once and only reads again when the portal reloaded or the
 * answer is older than half a minute (form_get is 120 an hour, and every tab change remounts the screen). */
const LIST = memo('forms');
const FRESH_MS = 30000;

/** The door's `form_get {}`: { status: 'loading' | 'ready' | 'failed', forms, requests, retry, refresh }. In Rob's preview
 *  (readOnly) the same answer comes from the admin read (`part=forms`, docs/PREVIEW-EXACT-DECISIONS.md), always fresh: no LIST
 *  cache there, and no POST. */
export function useFormsList() {
  const ctx = usePortal();
  const key = ctx?.api || '';
  const preview = !!ctx?.readOnly;
  const [state, setState] = useState(() => (!preview && LIST.has(key) ? { status: 'ready', ...LIST.get(key).body } : { status: 'loading', forms: [], requests: [] }));
  const [gen, setGen] = useState(0);
  /* The door's own answer, not the view with her tasks merged in: the tasks arriving must not read the forms a second time. */
  const post = ctx?.post; const data = ctx?.door ?? ctx?.data;
  useEffect(() => {
    if (!post) return undefined;
    const hit = preview ? null : LIST.get(key);
    if (hit && !gen && hit.data === data && Date.now() - hit.at < FRESH_MS) return undefined;
    let live = true;
    const read = preview ? previewGet(previewPartUrl(key, 'forms')) : post({ action: 'form_get' });
    read.then((r) => {
      if (!live) return;
      if (r.ok) {
        const body = { forms: Array.isArray(r.data?.forms) ? r.data.forms : [], requests: Array.isArray(r.data?.requests) ? r.data.requests : [] };
        if (!preview) LIST.set(key, { body, at: Date.now(), data });
        setState({ status: 'ready', ...body });
      } else if (r.status !== 401) setState(s => (s.status === 'ready' ? s : { status: 'failed', forms: [], requests: [] }));
    });
    return () => { live = false; };
  }, [key, preview, post, data, gen]);
  const retry = useCallback(() => { setState(s => ({ ...s, status: 'loading' })); setGen(g => g + 1); }, []);
  const refresh = useCallback(() => setGen(g => g + 1), []);
  return { ...state, retry, refresh };
}

/* One form's own read (form_get { id }) for the form drawn on her page (InlineForm.jsx, inline forms job), on the same half minute:
   a tab change paints it again without a read, and any save or send clears it with the list, so a read after typing is always
   fresh. Never in Rob's preview, which always reads fresh. */
const VIEWS = memo('form-views');
export const cachedView = (api, id) => { const hit = VIEWS.get(`${api}|${id}`); return hit && Date.now() - hit.at < FRESH_MS ? hit.data : null; };
export const keepView = (api, id, data) => { VIEWS.set(`${api}|${id}`, { data, at: Date.now() }); };

/** Drop the cached list and the cached forms (after a send, a save or a reply) so the next screen reads the door again. */
export const forgetFormsList = () => { LIST.clear(); VIEWS.clear(); };

/** The Due pill: { label, tone } or null. Past due, Due today, Due tomorrow, Due Fri within the week, else Due Dec 22. Both days are New
 *  York's, wherever the phone is, so a form says the same day as its row in Needs you (src/shared/portalNeeds.js). */
export function dueOf(dueAt, now = Date.now()) {
  if (Number.isNaN(Date.parse(dueAt || ''))) return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(dueAt) ? dueAt : newYorkDay(dueAt)); // the due day at midnight UTC, read back in UTC
  const diff = Math.round((t - Date.parse(newYorkDay(now))) / 864e5);
  if (diff < 0) return { label: 'Past due', tone: 'danger' };
  if (diff === 0) return { label: 'Due today', tone: 'callback' };
  if (diff === 1) return { label: 'Due tomorrow', tone: 'callback' };
  if (diff < 7) return { label: `Due ${new Date(t).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}`, tone: 'neutral' };
  return { label: `Due ${new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`, tone: 'neutral' };
}

/** A group with anything in it. */
export const groupFilled = (g) => Object.values(g || {}).some(v => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== ''));

/** A link typed without its scheme gets https:// (the door keeps only http and https links). */
export const linkOf = (v) => { const s = String(v ?? '').trim(); if (!s) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, '')}`; };

/** A failed write in plain words. */
export const failLine = (r) => (r.status === 429 ? 'That is a lot for one day. Try again tomorrow, or text me.'
  : r.status === 0 ? 'You look offline. Try again when you have a signal.' : 'That did not go through. Try again.');

/* Kept text (portal asks job, part 2): a save that failed keeps what she typed here, keyed by form id, and the next open of the
 * same form (or ask) starts from it, the way docSave's pendingFor keeps a doc's text. Memory only: a reload starts from the door,
 * and Sign out empties it (src/clientapp/memory.js). A 401 empties it too, before the save it stopped keeps its own text here. */
const KEPT = memo('form-drafts');
export const keptDraft = (id) => (KEPT.has(String(id)) ? KEPT.get(String(id)) : null);
export const keepDraft = (id, groups) => { KEPT.set(String(id), groups); };
export const dropDraft = (id) => { KEPT.delete(String(id)); };

/** A form's (or an ask's) draft saving itself through the door's form_save, on the shared rule of src/lib/useAutoSave.js (about a
 *  second and a half after the last change, retries at 2, 4, 8 and 15 seconds, one request at a time).
 *    id, groups   the form and what she has typed, already cleaned (the payload form_save takes)
 *    on           false in Rob's preview (typing saves nothing there), on a sent form she is looking over, and before the form
 *                 has loaded
 *    keepOnly     a sent form she is looking over: nothing saves to Rob until Send changes, but what she changed is kept on this
 *                 phone when she leaves, for the next open
 *    post         the door's write
 *    onRefused    a 400, 404 or 409: the door said no and retrying cannot change it (the screen decides what to say)
 *    onLeft       a save made as the screen closed has landed (the Home list reads again)
 *  Returns { status, changed, flush, base, settle, hold, release }: changed is whether what is typed differs from what the door holds,
 *  base(groups) says what the door already holds (nothing saves until it differs),
 *  flush() saves now and answers true when everything typed is stored ('signedout' when the session is gone: the door has
 *  already sent the device to Sign in with this form as its next path; 'refused' when the door said no and onRefused has chosen
 *  the screen), settle() marks the current text as handled (a send). */
export function useDraftSave({ id, groups, on, keepOnly = false, post, onRefused, onLeft }) {
  const key = JSON.stringify(groups);
  const [saved, setSaved] = useState(null); // the key the door holds; null until base() says
  const [saving, setSaving] = useState(false);
  const [halted, setHalted] = useState(''); // a key the door refused: not sent again until she changes it
  const [shown, setShown] = useState(false); // the chip stays quiet until the first change
  const savedRef = useRef(null);
  const inflight = useRef(null);
  const halted_ = useRef(''); // the key the door refused, for the way out (state is gone by then)
  const paused = useRef(false); // a send is going out: no save may land after it and make a draft of what was sent
  const signedOut = useRef(false); // a 401 sent the device to Sign in: no save on the way out (it would 401 again and lose the form's next path)
  const live = useRef({});
  live.current = { id, groups, key, post, onRefused, onLeft, on, keepOnly };
  const dirty = !!on && saved !== null && key !== saved && key !== halted;
  useEffect(() => { if (dirty) setShown(true); }, [dirty]);

  const save = useCallback(async () => {
    while (inflight.current) { try { await inflight.current; } catch { /* the next one tries */ } }
    const cur = live.current;
    if (cur.key === savedRef.current) return true;
    if (paused.current) return 'held'; // a send is out: release() saves these words if it fails
    const job = (async () => {
      setSaving(true);
      const r = await cur.post({ action: 'form_save', id: cur.id, groups: cur.groups });
      setSaving(false);
      if (r.ok) { savedRef.current = cur.key; setSaved(cur.key); if (live.current.key === cur.key) dropDraft(cur.id); forgetFormsList(); return true; } // Home's cached list holds the old answer
      if (r.status === 401 || r.status === 403) { keepDraft(cur.id, cur.groups); signedOut.current = true; return 'signedout'; }
      if (r.status === 400 || r.status === 404 || r.status === 409) {
        if (r.status === 409) dropDraft(cur.id); else keepDraft(cur.id, cur.groups); // a 404 can be a business hidden for a moment
        halted_.current = cur.key; setHalted(cur.key); live.current.onRefused?.(r); return 'refused';
      }
      keepDraft(cur.id, cur.groups);
      return false;
    })();
    inflight.current = job;
    try { return await job; } finally { if (inflight.current === job) inflight.current = null; }
  }, []);

  const auto = useAutoSave({ dirty, saving, save, watch: key });
  const status = !shown ? 'idle' : on && saved !== null && key === halted && key !== saved ? 'failed' : auto;

  const base = useCallback((g) => { const k = JSON.stringify(g); savedRef.current = k; setSaved(k); setHalted(''); }, []);
  const settle = useCallback(() => { const k = live.current.key; savedRef.current = k; setSaved(k); dropDraft(live.current.id); }, []);
  const flush = useCallback(async () => {
    const cur = live.current;
    if (!cur.on || savedRef.current === null || cur.key === savedRef.current) return true;
    const r = await save();
    return r === 'signedout' || r === 'refused' ? r : r === true;
  }, [save]);

  /* Leaving with text not yet stored (Back, the edge swipe): keep it here and save it on the way out. */
  useEffect(() => () => {
    const cur = live.current;
    if (!(cur.on || cur.keepOnly) || savedRef.current === null) return;
    if (cur.key === savedRef.current) { if (cur.keepOnly) dropDraft(cur.id); return; } // changed back to what she sent
    keepDraft(cur.id, cur.groups);
    if (cur.keepOnly || signedOut.current || paused.current || cur.key === halted_.current) return;
    save().then((ok) => { if (ok === true) { forgetFormsList(); cur.onLeft?.(); } });
  }, [save]);

  /* A send: hold() stops the autosave and waits for a save already out, so nothing lands after form_submit; release() after
     a send that failed lets it save again, and saves at once what came due while the send was out. */
  const hold = useCallback(async () => { paused.current = true; while (inflight.current) { try { await inflight.current; } catch { /* done */ } } }, []);
  const release = useCallback(() => {
    paused.current = false;
    const cur = live.current;
    if (cur.on && savedRef.current !== null && cur.key !== savedRef.current && cur.key !== halted_.current) save();
  }, [save]);
  return { status, changed: saved !== null && key !== saved, flush, base, settle, hold, release };
}

/** The chip's words: the editors' own (Saving..., Saved, Not saved, retrying); nothing before the first change. */
export const chipWord = (status) => (status === 'idle' ? '' : SAVE_CHIP_LABEL[status] || '');
