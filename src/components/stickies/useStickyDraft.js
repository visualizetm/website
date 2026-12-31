import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../../ui';
import { useAutoSave, EDIT_AUTOSAVE_MS } from '../../lib/useAutoSave';
import { colorOf } from '../../lib/stickies';
import { COPY } from '../../shared/copy';

/* One note being written (stickies job; desktop job, part 6): the draft, its autosave and how it is left, for every frame a note is
 * drawn in (the floating note, the phone's sheet). There is no other editor and no Save button. The note is created on the first text,
 * never an empty note on the server, then patched with only what changed, one request at a time. Leaving saves first; a note emptied
 * and closed goes to Recently Deleted; a save that fails keeps the note open once, with its text.
 *   init     { id } edits that note, { leadId, meetingAt } starts a new one attached, {} a loose one
 *   extra    () => fields the create carries beside the text (pinned and place, when he pinned it before typing)
 *   onMade   (item) called before the list takes the new note, so the layer keeps it in the same frame
 *   keep     true while the note is on the screen for good: an empty one is not removed when it goes away with the page */
export const FIRST_SAVE_MS = 400; // the first text makes the note almost at once; edits after it wait the editors' pause
const snap = (d) => ({ text: d.text || '', color: colorOf(d), leadId: d.leadId ? String(d.leadId) : '', meetingAt: d.leadId && d.meetingAt ? String(d.meetingAt) : '' });
const same = (a, b) => a.text === b.text && a.color === b.color && a.leadId === b.leadId && a.meetingAt === b.meetingAt;

export default function useStickyDraft({ api, init, extra, onMade, keep = false }) {
  const toast = useToast();
  const { ops } = api;
  const start = useMemo(() => {
    const item = init?.id ? (api.items || []).find(s => String(s._id) === String(init.id)) : null;
    return item ? { id: String(item._id), draft: snap(item) } : { id: null, draft: snap({ leadId: init?.leadId, meetingAt: init?.meetingAt }) };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(start.draft);
  const [saved, setSaved] = useState(start.draft);
  const [saving, setSaving] = useState(false);
  const [id, setId] = useState(start.id);
  const idRef = useRef(start.id);
  const draftRef = useRef(draft); draftRef.current = draft;
  const savedRef = useRef(saved);
  const inflight = useRef(null);
  const failedOnce = useRef(false);
  const gone = useRef(false);
  const live = useRef(null); live.current = { extra, onMade, keep };

  /* One request at a time: a save waits for the one in flight, then writes what the draft is by then. */
  const saveOnce = useCallback(async () => {
    const d = draftRef.current;
    if (!idRef.current) {
      if (!d.text.trim()) return true; // never an empty note on the server
      const note = { text: d.text, color: d.color, leadId: d.leadId || null, meetingAt: d.meetingAt || null };
      const more = live.current.extra?.() || {};
      const made = (item) => { idRef.current = String(item._id); live.current.onMade?.(item); };
      setSaving(true);
      let r = await ops.create({ ...note, ...more }, made);
      if (!r.ok && r.status === 409 && more.pinned) r = await ops.create(note, made); // the screen filled up elsewhere: the words still save
      setSaving(false);
      if (!r.ok) return false;
      setId(idRef.current);
      savedRef.current = d; setSaved(d);
      return true;
    }
    const was = savedRef.current;
    const set = {};
    if (d.text !== was.text) set.text = d.text;
    if (d.color !== was.color) set.color = d.color;
    if (d.leadId !== was.leadId || d.meetingAt !== was.meetingAt) { set.leadId = d.leadId || null; set.meetingAt = d.meetingAt || null; }
    if (!Object.keys(set).length) return true;
    setSaving(true);
    const r = await ops.patch(idRef.current, set);
    setSaving(false);
    if (!r.ok) return false;
    savedRef.current = d; setSaved(d);
    return true;
  }, [ops]);
  const save = useCallback(async () => {
    while (inflight.current) await inflight.current;
    const p = saveOnce();
    inflight.current = p;
    try { return await p; } finally { inflight.current = null; }
  }, [saveOnce]);

  const dirty = id ? !same(draft, saved) : !!draft.text.trim();
  const status = useAutoSave({ dirty, saving, save, watch: draft, delay: id ? EDIT_AUTOSAVE_MS : FIRST_SAVE_MS });
  const set = useCallback((patch) => setDraft(d => ({ ...d, ...patch })), []);

  /* A note that stays on the screen for hours takes what changed elsewhere (the list read again, a restore), never over words of his:
     only while nothing here is unsaved. The server trims, so a trailing space is not a change. */
  const item = id ? (api.items || []).find(s => String(s._id) === id) : null;
  const sig = item ? JSON.stringify([snap(item).text.trim(), snap(item).color, snap(item).leadId, snap(item).meetingAt]) : '';
  useEffect(() => {
    if (!item || inflight.current || !same(draftRef.current, savedRef.current)) return;
    const next = snap(item); const cur = savedRef.current;
    if (same({ ...next, text: next.text.trim() }, { ...cur, text: cur.text.trim() })) return;
    savedRef.current = next; setSaved(next); setDraft(next);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Leaving: true when it may go. */
  const leave = useCallback(async () => {
    const empty = !draftRef.current.text.trim();
    let ok = true;
    if (empty) { while (inflight.current) await inflight.current; if (idRef.current) ok = await ops.remove(idRef.current); } else ok = await save();
    if (!ok && !failedOnce.current) { failedOnce.current = true; toast.error(COPY.stickies.notSaved); return false; }
    gone.current = true;
    return true;
  }, [ops, save, toast]);
  /** Its last write has gone (done, deleted): the unmount sends nothing more. */
  const drop = useCallback(() => { gone.current = true; }, []);
  /* Gone some other way (opened again over itself, hidden, signed out): whatever is unsaved still goes out. */
  const last = useRef(null); last.current = { save, ops, dirty };
  useEffect(() => () => {
    if (gone.current) return;
    const { save: s, ops: o, dirty: d } = last.current;
    if (!draftRef.current.text.trim() && !live.current.keep) { if (idRef.current) o.remove(idRef.current); return; }
    if (d) s();
  }, []);

  const flush = useCallback(() => { if (last.current.dirty) save(); }, [save]);
  return { draft, set, id, item, status, save, flush, leave, drop, isEmpty: !draft.text.trim() };
}
