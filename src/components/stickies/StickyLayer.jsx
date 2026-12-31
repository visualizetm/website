import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DESKTOP_QUERY, useMediaQuery, useToast } from '../../ui';
import { besidePx, cleanPlace, noteSize, pinnedOf, placeToPx, pxToPlace, tabPlace, tabSlots } from '../../lib/stickies';
import { saveBarStyles } from '../SaveBar';
import StickyComposer from '../StickyComposer';
import { COPY } from '../../shared/copy';
import EdgeTab, { ShowTab } from './EdgeTab';
import FloatNote from './FloatNote';
import { peekNote, setNextPlace, setNotesHidden, useScreen } from './screen';
import { stickyStyles } from './stickies.styles';
import useRoom from './useRoom';
import useStickyActions from './useStickyActions';

/* The notes on Rob's screen (desktop job, part 6), over every admin page and under every sheet, dialog, menu and toast. Mounted once, by
 * AdminApp, as the shell's overlay and nowhere else: the client's app, Rob's previews of it, the concepts page and its Present mode,
 * Billy's Call Room and the public site are other apps that never load this file, and print hides it.
 *   a computer   each pinned note floats where he left it, five at most, and the one he has open floats with them. The layer itself takes
 *                no pointer: only the notes do. A note keeps its frame from open to pinned, so the cursor never leaves it.
 *   a phone      each pinned note is a tab on the edge; the open one is the sheet (StickyComposer).
 * Where a note is: what he just did here, else its own `place`, else beside the others. One PATCH { place } when a move ends, one after
 * the arrow keys rest, in order for each note; nothing while it moves. */
const C = COPY.stickies;

export default function StickyLayer({ api, leads = [] }) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const toast = useToast();
  const act = useStickyActions(api);
  const { hidden, peek } = useScreen();
  const { items, open, ops, closeSticky, openSticky } = api;
  const pinned = useMemo(() => pinnedOf(items), [items]);
  const room = useRoom(!desktop, pinned.length > 0 || !!open);

  /* ---- Frames: a key for life. A new note's frame is named before the note has an id; `made` is what it became. ---- */
  const keyOf = useRef(new Map());
  const made = useRef({ n: 0, id: null });
  const openId = open ? (open.id ? String(open.id) : made.current.n === open.n ? made.current.id : null) : null;
  const openPinned = !!openId && pinned.some(s => String(s._id) === openId);
  const frame = (id) => keyOf.current.get(id) || id;
  const cards = pinned.filter(s => !hidden || peek.includes(String(s._id))).map(s => ({ key: frame(String(s._id)), id: String(s._id), item: s, pinned: true, init: { id: String(s._id) } }));
  if (open && openId && !openPinned) keyOf.current.set(openId, `n${open.n}`); // pinned from here, it keeps this frame
  if (open && !openPinned) cards.push({ key: `n${open.n}`, id: openId, item: openId ? items.find(s => String(s._id) === openId) : null, pinned: false, init: openId ? { ...open, id: openId } : open });
  /* In the order they came, so a note never moves in the page and never loses the cursor. */
  const order = useRef([]);
  order.current = [...order.current.filter(k => cards.some(c => c.key === k)), ...cards.map(c => c.key).filter(k => !order.current.includes(k))];
  cards.sort((a, b) => order.current.indexOf(a.key) - order.current.indexOf(b.key));

  /* ---- Places ---- */
  const [local, setLocal] = useState({}); // key -> place, what he did here until the list has it
  const localRef = useRef(local); localRef.current = local;
  const auto = useRef(new Map()); // key -> place, where one without a place was put
  const placeOf = (c) => local[c.key] || c.item?.place || auto.current.get(c.key);
  if (room && desktop) {
    for (const k of auto.current.keys()) if (!cards.some(c => c.key === k)) auto.current.delete(k);
    const taken = cards.filter(placeOf).map(c => rectOf(placeOf(c), room));
    for (const c of cards) if (!placeOf(c)) { const p = beside(taken, room); auto.current.set(c.key, p); taken.push(rectOf(p, room)); }
  }
  const nextRef = useRef(null);
  nextRef.current = () => (desktop ? room && beside(cards.map(c => rectOf(placeOf(c), room)), room) : { x: 1, y: 1, folded: false });
  useEffect(() => { setNextPlace(() => nextRef.current()); return () => setNextPlace(null); }, []);

  const sends = useRef(new Map()); // id -> the write before this one
  const waits = useRef(new Map()); // key -> { t, go }, a move with the arrow keys that has not rested
  const write = useCallback((key, id, place) => {
    const before = sends.current.get(id) || Promise.resolve();
    const run = before.then(async () => {
      const r = await ops.patch(id, { place });
      if (!r.ok) toast.error(COPY.error.save);
      setLocal(l => (l[key] === place ? without(l, key) : l)); // saved, it is on the note now; not saved, it goes back to where it was
    });
    sends.current.set(id, run);
  }, [ops, toast]);
  const putPlace = (key, id, place, { after = 0 } = {}) => {
    setLocal(l => ({ ...l, [key]: place }));
    clearTimeout(waits.current.get(key)?.t); waits.current.delete(key);
    if (!id) return; // not written yet: its place goes with it
    if (!after) { write(key, id, place); return; }
    const go = () => { waits.current.delete(key); write(key, id, place); };
    waits.current.set(key, { t: setTimeout(go, after), go });
  };
  useEffect(() => { const w = waits.current; return () => { for (const { t, go } of [...w.values()]) { clearTimeout(t); go(); } }; }, []);

  /* ---- Opening ---- */
  const [front, setFront] = useState([]);
  const toFront = (key) => setFront(f => (f[f.length - 1] === key ? f : [...f.filter(k => k !== key), key]));
  const [cue, setCue] = useState(null); // { id, n, attach }: a note already on the screen that he opened from a list
  const shown = useRef(0);
  useEffect(() => {
    if (!open || !desktop) return;
    if (!openPinned) { shown.current = open.n; toFront(`n${open.n}`); return; }
    /* The open note is on the screen now: either he just pinned it, and its frame goes on as it is, or he opened one that was there. */
    if (shown.current !== open.n) { peekNote(openId); setCue({ id: openId, n: open.n, attach: !!open.attach }); toFront(frame(openId)); }
    closeSticky();
  }, [open, openPinned, desktop]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMade = (key, n) => (item) => {
    const id = String(item._id);
    keyOf.current.set(id, key);
    made.current = { n, id };
    const moved = localRef.current[key];
    if (moved && !sameSpot(moved, item.place)) write(key, id, moved); // moved again while it was being made
    else if (moved) setLocal(l => without(l, key));
    if (item.pinned) { peekNote(id); toast.success(C.kept); }
  };

  /* ---- Hide all ---- */
  const some = useRef(0); some.current = pinned.length;
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'h' || !some.current) return;
      e.preventDefault(); e.stopPropagation();
      setNotesHidden(!hiddenRef.current);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const hiddenRef = useRef(hidden); hiddenRef.current = hidden;
  /* Nothing left to hide: the next note he pins is not born hidden. */
  useEffect(() => { if (hidden && !api.loading && !api.error && !pinned.length) setNotesHidden(false); }, [hidden, pinned.length, api.loading, api.error]);
  const onHide = pinned.length ? () => setNotesHidden(true) : null;

  if (!pinned.length && !open) return null;
  const say = <span className="v-sr-only" role="status">{hidden && pinned.length ? C.hidden(pinned.length) : ''}</span>;

  if (!desktop) {
    const tabs = room && !hidden ? pinned.map(s => ({ s, id: String(s._id), place: cleanPlace(local[frame(String(s._id))] || s.place) })) : [];
    const slots = room ? tabSlots(tabs, room) : {};
    const width = room ? room.x * 2 + room.w : 0;
    return (
      <>
        {pinned.length > 0 && room && (
          <aside className="skl" aria-label={C.title} data-sticky-layer="">
            {hidden && <ShowTab n={pinned.length} room={room} width={width} onShow={() => setNotesHidden(false)} />}
            {tabs.map(({ s, id, place }) => (
              <EdgeTab key={id} note={s} side={slots[id].side} top={slots[id].top} room={room} width={width} onOpen={() => openSticky({ id })}
                onPlace={(side, top, opts) => putPlace(frame(id), id, tabPlace(place, side, top, room), opts)} />
            ))}
            {say}
          </aside>
        )}
        {open && <StickyComposer key={open.n} api={api} act={act} init={openId && !open.id ? { ...open, id: openId } : open} leads={leads} onMade={onMade(`n${open.n}`, open.n)} onHide={onHide} />}
        <style>{saveBarStyles}{stickyStyles}</style>
      </>
    );
  }
  return (
    <aside className="skl" aria-label={C.title} data-sticky-layer="">
      {hidden && pinned.length > 0 && room && <ShowTab n={pinned.length} room={room} width={room.x * 2 + room.w} onShow={() => setNotesHidden(false)} className="is-narrow" />}
      {room && cards.map(c => (
        <FloatNote key={c.key} api={api} act={act} leads={leads} init={c.init} pinned={c.pinned} place={cleanPlace(placeOf(c))} room={room} z={front.indexOf(c.key) + 1}
          cue={cue && cue.id === c.id ? cue : null} onCued={() => setCue(null)} onFront={() => toFront(c.key)} onPlace={(place, opts) => putPlace(c.key, c.id, place, opts)}
          onMade={onMade(c.key, open?.n)} onClose={closeSticky} onHide={onHide} />
      ))}
      {say}
      <style>{saveBarStyles}{stickyStyles}</style>
    </aside>
  );
}

const without = (map, key) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));
const sameSpot = (a, b) => !!b && Math.abs(a.x - b.x) < 1e-3 && Math.abs(a.y - b.y) < 1e-3 && !!a.folded === !!b.folded;
const rectOf = (place, room) => { const size = noteSize(room, place); return { ...placeToPx(place, size, room), ...size }; };
const beside = (taken, room) => { const size = noteSize(room); return pxToPlace(besidePx(taken, size, room, room.page), size, room); };
