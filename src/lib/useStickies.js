import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchStickies, createSticky, patchSticky, removeSticky, restoreSticky } from './stickies';

/* The stickies list at the shell (stickies job), loaded once like docs so the Stickies page, the composer, the record's
 * section, the Calendar's meeting rows and Home's Next up read one list. `ops` is the one place a sticky is written from a
 * screen: create, patch (the list moves on success only, so the composer keeps its own text on a failure), remove (to
 * Recently Deleted, with restore as its Undo) and restore. `deleted` is Recently Deleted, read only when asked for. Every
 * list here is live notes, done ones included; a deleted note leaves `items` at once. */
export default function useStickies({ authed }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [deleted, setDeleted] = useState(null);
  const reload = useCallback(async () => {
    const r = await fetchStickies('all');
    if (r.ok) { setItems(r.data?.items || []); setError(false); } else setError(true);
    setLoading(false);
  }, []);
  useEffect(() => { if (authed) reload(); }, [authed, reload]);

  const loadDeleted = useCallback(async () => {
    const r = await fetchStickies('deleted');
    if (r.ok) setDeleted(r.data?.items || []);
    return r.ok;
  }, []);
  /** { ok, status, item }: the status tells a full screen (409) from a save that failed. `before` hears of the note before the list has it. */
  const create = useCallback(async (note, before) => {
    const r = await createSticky(note);
    if (!r.ok || !r.data?.item) return { ok: false, status: r.status, item: null };
    before?.(r.data.item);
    setItems(xs => [r.data.item, ...xs]);
    return { ok: true, status: r.status, item: r.data.item };
  }, []);
  /** Saves and returns { ok, error }; the list takes what the server wrote (its stamps and the resolved attach). */
  const patch = useCallback(async (id, set) => {
    const r = await patchSticky(id, set);
    if (!r.ok) return { ok: false, status: r.status, error: r.data?.error };
    const wrote = r.data?.set || set;
    setItems(xs => xs.map(s => (String(s._id) === String(id) ? { ...s, ...wrote } : s)));
    return { ok: true };
  }, []);
  const remove = useCallback(async (id) => {
    const r = await removeSticky(id);
    if (!r.ok) return false;
    setItems(xs => xs.filter(s => String(s._id) !== String(id)));
    return true;
  }, []);
  /** `set` { pinned, place } puts it back where it was on the screen as well, in the one write. */
  const restore = useCallback(async (id, set) => {
    const r = await restoreSticky(id, set);
    if (r.ok) { setDeleted(ds => (ds ? ds.filter(s => String(s._id) !== String(id)) : ds)); await reload(); }
    return r.ok;
  }, [reload]);
  const ops = useMemo(() => ({ create, patch, remove, restore, loadDeleted }), [create, patch, remove, restore, loadDeleted]);
  return useMemo(() => ({ items, loading, error, reload, deleted, ops }), [items, loading, error, reload, deleted, ops]);
}
