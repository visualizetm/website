import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { IconButton, Icon } from '../../ui';
import { durationMs } from '../../ui/motion';
import { SaveChip } from '../SaveBar';
import { clampPx, noteSize, placeToPx, pxToPlace, titleOf } from '../../lib/stickies';
import { COPY } from '../../shared/copy';
import StickyBody, { noteMenu } from './StickyBody';
import useStickyDraft from './useStickyDraft';
import useMove, { moveTo } from './useMove';

/* A note on a computer's screen (desktop job, part 6), pinned or just open: the bar (drag it, arrow keys, a double click to the corner,
 * a tap opens a folded one), the pin, the fold and, while it is only open, Close; under it the one editor. An open note is today's
 * composer: a dialog that is not modal, Escape saves and closes it. A pinned one is a part of the page: Escape in its words goes to its
 * bar, and Back stays Back. Neither takes the cursor unless Rob asked for the note.
 * The layer owns every place and hears of a new one through onPlace(place, { write }); this owns the draft and the pointer.
 * Test hooks: data-sticky="composer" (open) or "float" (pinned), "bar", "keep", "fold", "close"; data-sticky-note is its id. */
const C = COPY.stickies;
const STEP = 16;
const FAR = 64;
const REST_MS = 500; // the arrow keys have come to rest

export default function FloatNote({ api, act, leads, init, pinned, place, room, z, cue, onCued, onFront, onPlace, onMade, onClose, onHide }) {
  const boxRef = useRef(null);
  const textRef = useRef(null);
  const barRef = useRef(null);
  const hint = useId();
  const [mode, setMode] = useState(init?.attach && init?.id ? 'pick' : 'note'); // 'note' | 'pick'
  const [wants, setWants] = useState(false); // pinned before its first word: it is made pinned
  const wantsRef = useRef(wants); wantsRef.current = wants;
  const [closing, setClosing] = useState(false);
  const folded = !!place.folded;
  const picking = mode === 'pick' && !folded;

  /* Where it is: its place by its everyday size; the picker is taller, so it may only have to move up a little while it is open. */
  const rest = noteSize(room, { folded });
  const size = picking ? noteSize(room, { picking }) : rest;
  const at = picking ? clampPx(placeToPx(place, rest, room), size, room) : placeToPx(place, rest, room);
  const live = useRef(null); live.current = { at, rest, room, folded, place, onPlace, onClose, mode };
  const moved = useRef(false);
  const put = useCallback((px, opts) => { const l = live.current; moved.current = true; l.onPlace(pxToPlace(px, l.rest, l.room, l.folded), opts); }, []);

  const d = useStickyDraft({
    api, init, keep: pinned,
    extra: () => ({ ...(wants ? { pinned: true } : {}), ...(wants || moved.current ? { place: live.current.place } : {}) }),
    onMade: (item) => {
      onMade(item);
      if (wantsRef.current && !item.pinned) act.pin(item, live.current.place); // pinned while it was on its way, or the screen was full by then
      setWants(false);
    },
  });

  /* The cursor: in the note when Rob opened it, unfolded it or came back from the picker; in the picker, its search. */
  const timer = useRef(0);
  const focusSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (live.current.mode === 'pick') boxRef.current?.querySelector('[data-sticky="picker"] input')?.focus({ preventScroll: true });
      else textRef.current?.focus({ preventScroll: true });
    }, 60);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const toMode = (m) => { setMode(m); focusSoon(); };
  /* What had focus when it opened: a menu that opened it has handed focus back to its own button by the time the effects run. */
  const opener = useRef(null);
  useEffect(() => {
    if (pinned) return;
    const a = document.activeElement; opener.current = a && a !== document.body && !boxRef.current?.contains(a) ? a : null;
    focusSoon();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* Opened again from a list while it is already here: this one, unfolded, in front. */
  useEffect(() => {
    if (!cue) return;
    if (live.current.folded) fold(false, false);
    setMode(cue.attach ? 'pick' : 'note'); focusSoon(); onCued();
  }, [cue?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Folding keeps the bar where it is, under the pointer, and goes with the place in the one write. */
  const fold = (to, focus = true) => {
    const l = live.current;
    const from = placeToPx(l.place, noteSize(l.room, { folded: !to }), l.room);
    l.onPlace(pxToPlace(from, noteSize(l.room, { folded: to }), l.room, to), {});
    if (!to && focus) focusSoon();
  };

  const { grip, wasDrag } = useMove({ boxRef, at, clamp: (p) => clampPx(p, size, room), onEnd: (p) => put(p) });
  const onBarKey = (e) => {
    const by = e.shiftKey ? FAR : STEP;
    const to = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
    if (!to || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    put(clampPx({ x: at.x + to[0], y: at.y + to[1] }, size, room), { after: REST_MS });
  };
  const toCorner = () => {
    const el = boxRef.current; const ms = durationMs('--v-dur-base');
    if (el && ms) { el.dataset.glide = ''; setTimeout(() => { delete el.dataset.glide; }, ms + 40); }
    moved.current = true;
    onPlace({ x: 1, y: 1, folded }, {});
  };

  const close = async () => {
    if (closing) return;
    setClosing(true);
    if (!(await d.leave())) { setClosing(false); return; }
    onClose();
    const o = opener.current; setTimeout(() => { if (o && document.contains(o)) o.focus?.({ preventScroll: true }); }, 0);
  };
  const note = () => ({ _id: d.id, pinned, place });
  const keep = async () => {
    if (pinned) {
      await d.save();
      if (d.isEmpty) { d.drop(); api.ops.remove(d.id); return; } // an emptied note let go is gone, the rule a closed one has
      act.unpin(note());
      return;
    }
    if (!d.id) { if (!wants && act.full(null)) return; setWants(!wants); if (!wants && !d.isEmpty) setTimeout(() => d.save(), 0); return; }
    if (await d.save()) act.pin(note(), place);
  };
  const away = (write) => async () => { if (!(await d.save())) return; if (await write(note())) { d.drop(); if (!pinned) onClose(); } };

  const onKey = (e) => {
    if (e.key !== 'Escape' || !boxRef.current?.contains(e.target)) return; // the note's menu is a layer of its own and closes itself
    const inWords = e.target.closest('input, textarea');
    if (mode === 'pick') toMode('note');
    else if (!pinned) close();
    else if (inWords) barRef.current?.focus();
    else return;
    e.preventDefault(); e.stopPropagation();
  };

  const words = titleOf(d.draft);
  const on = pinned || wants;
  return (
    <div ref={boxRef} className={`skc skf is-${d.draft.color}${folded ? ' is-folded' : ''}${pinned ? '' : ' skc-float'}`} style={{ width: size.w, height: size.h, zIndex: z, transform: moveTo(at) }}
      role={pinned ? 'group' : 'dialog'} aria-modal={pinned ? undefined : 'false'} aria-label={pinned ? C.tab(words) : C.newNote}
      data-sticky={pinned ? 'float' : 'composer'} data-sticky-note={d.id || ''} onKeyDown={onKey} onPointerDownCapture={onFront} onFocusCapture={onFront}>
      <div className="skf-paper" data-v-enter="">
        <div className="skf-head">
          {picking && <IconButton icon="ArrowLeft" label={C.pickBack} onClick={() => toMode('note')} tooltip={false} className="skc-back" />}
          <button type="button" ref={barRef} className="skf-bar" data-sticky="bar" aria-label={folded ? `${C.move}: ${words}` : C.move} aria-describedby={hint} {...grip}
            onKeyDown={onBarKey} onClick={() => { if (!wasDrag() && folded) fold(false); }} onDoubleClick={toCorner}>
            {folded ? <span className="skf-words lay-truncate">{words}</span> : picking ? <span className="skf-words lay-truncate">{C.attachTitle}</span> : <Icon icon="DotsGrid" size="var(--v-icon-md)" />}
          </button>
          <span id={hint} hidden>{C.moveHint}</span>
          <div className="skc-chip"><SaveChip status={d.status} /></div>
          {!picking && <IconButton icon="Pin01" label={on ? C.letGo : C.keep} active={on} onClick={keep} tooltip={false} title={on ? C.letGo : C.keep} data-sticky="keep" className="skf-pin" />}
          {!picking && <IconButton icon={folded ? 'ChevronDown' : 'ChevronUp'} label={folded ? C.unfold : C.fold} aria-expanded={!folded} onClick={() => fold(!folded)} tooltip={false} title={folded ? C.unfold : C.fold} data-sticky="fold" />}
          {!pinned && <IconButton icon="XClose" label={C.close} onClick={close} tooltip={false} data-sticky="close" className="skc-x" />}
        </div>
        {!folded && (
          <div className="skf-in">
            {picking && <h2 className="v-sr-only">{C.attachTitle}</h2>}
            <StickyBody d={d} leads={leads} mode={mode} onMode={toMode} textRef={textRef} rows={4}
              menu={noteMenu({ saved: !!d.id, onDone: away(act.finish), onHide, onDelete: away(act.remove) })} />
          </div>
        )}
      </div>
    </div>
  );
}
