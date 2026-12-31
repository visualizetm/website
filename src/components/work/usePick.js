import { useCallback, useEffect, useRef, useState } from 'react';
import { useLook } from '../../shell/nav-history';
import { useMediaQuery, PANE_INLINE } from '../../ui';

/* The picked row of a list and pane page (Triage, Docs, Drafts, Print orders, Reviews; desktop job). From 1024px the pane is never empty:
 * with nothing picked it is the first row, held in memory only, so the page opens with no history entry and no moved focus. A click picks a
 * row in the URL (useLook: one level over the list, a reload keeps it), and Back or Escape goes back to the first. When the picked row
 * leaves the list (an answer, a send, a delete) the one that took its place is picked.
 *   rows    what the list shows, in order; idOf (row) => its id
 *   ready   the list has loaded; total: how many rows there are with no search or filter on
 *   view    the segment, the filters and the search as one string: a new view starts at its first row
 *   from    the row a link or another screen opened this page on (useSelection's selId)
 *   find    (id) => a row of the page that this view does not show: a write that moves the picked one to another view (an order delivered,
 *           an ask logged) leaves it beside the list, and a link to one that is not in the view still opens it
 * Returns { pane (the width has one), current, curId, isOn(row), pick(id), move(id) }: move is the arrow keys' pick, in the URL only when
 * a row already is. */
export default function usePick(rows, { idOf = (r) => String(r._id), ready = true, total = rows.length, view = '', from = '', find = null } = {}) {
  const pane = useMediaQuery(PANE_INLINE);
  const { id: urlId, look, close } = useLook();
  const [mem, setMem] = useState('');
  const last = useRef(0);
  const seen = useRef({ id: '', view: '' }); // the row that was beside the list, and the view it was picked in
  const ids = rows.map(idOf);
  const want = String(urlId || from || mem || '');
  const same = seen.current.view === view;
  let i = want ? ids.indexOf(want) : 0;
  const away = want && i < 0 && find && (same || seen.current.id !== want) ? find(want) || null : null;
  if (i < 0) i = same ? Math.min(last.current, rows.length - 1) : 0;
  const current = pane ? away || rows[i] || null : null;
  const curId = current ? idOf(current) : '';
  useEffect(() => { if (curId) { last.current = Math.max(0, i); seen.current = { id: curId, view }; } }, [i, curId, view]);
  /* The URL follows: a row that is gone hands its place on, and an empty list has nothing to look at. Where a write can move the row to
     another view, the first one is remembered too, so it does not leave under his hand. */
  useEffect(() => {
    if (!pane || !ready) return;
    if (urlId) { if (urlId !== curId) { if (curId) look(curId); else if (!total) close(); } } else if (find && curId && curId !== want) setMem(curId);
  }, [pane, ready, urlId, curId, want, total, look, close, find]);
  const move = useCallback((id) => { if (urlId) look(id); else setMem(String(id)); }, [urlId, look]);
  return { pane, current, curId, isOn: (row) => !!current && idOf(row) === curId, pick: look, move };
}
