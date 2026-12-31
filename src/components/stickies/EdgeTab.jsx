import { useRef } from 'react';
import { Icon } from '../../ui';
import { TAB_H, TAB_W, colorOf, titleOf } from '../../lib/stickies';
import { COPY } from '../../shared/copy';
import useMove, { moveTo } from './useMove';

/* A pinned note on a phone (desktop job, part 6): a small coloured tab on the edge of the screen. It drags up and down and to the other
 * side and lands on the nearer edge with one write; a tap opens the note as the sheet it has always been. The arrow keys do what the
 * finger does. A swipe that starts on it moves it, never Back; the edge above and below it is Back's as ever. */
const STEP = 24;
export const tabX = (side, width) => (side === 'left' ? 0 : width - TAB_W);
export default function EdgeTab({ note, side, top, room, width, onOpen, onPlace }) {
  const ref = useRef(null);
  const at = { x: tabX(side, width), y: top };
  const hold = (y) => Math.min(Math.max(y, room.y), room.y + Math.max(0, room.h - TAB_H));
  const { grip, wasDrag } = useMove({
    boxRef: ref, at,
    clamp: (p) => ({ x: Math.min(Math.max(p.x, 0), width - TAB_W), y: hold(p.y) }),
    onEnd: (p) => {
      const to = p.x + TAB_W / 2 < width / 2 ? 'left' : 'right';
      if (ref.current) ref.current.style.transform = moveTo({ x: tabX(to, width), y: p.y });
      onPlace(to, p.y, {});
    },
  });
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') onPlace(side, hold(top + (e.key === 'ArrowUp' ? -STEP : STEP)), { after: 500 });
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onPlace(e.key === 'ArrowLeft' ? 'left' : 'right', top, { after: 500 });
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  return (
    <button ref={ref} type="button" className={`skt is-${colorOf(note)} is-${side}`} style={{ transform: moveTo(at) }} data-sticky="tab" data-sticky-note={String(note._id)}
      aria-label={COPY.stickies.tab(titleOf(note))} {...grip} onKeyDown={onKey} onClick={() => { if (!wasDrag()) onOpen(); }}>
      <span className="skt-in" data-v-enter="" aria-hidden="true"><Icon icon="StickerSquare" size="var(--v-icon-sm)" /></span>
    </button>
  );
}

/** The one tab there is while every note is hidden: it brings them back. A phone's, and a narrow computer's, whose top bar has no room. */
export function ShowTab({ n, room, width, onShow, className = '' }) {
  return (
    <button type="button" className={`skt is-right is-all ${className}`} style={{ transform: moveTo({ x: tabX('right', width), y: room.y + Math.max(0, room.h - TAB_H) }) }} data-sticky="show"
      aria-label={`${COPY.stickies.showAll}, ${COPY.stickies.hidden(n)}`} onClick={onShow}>
      <span className="skt-in" data-v-enter="" aria-hidden="true"><Icon icon="Eye" size="var(--v-icon-sm)" /></span>
    </button>
  );
}
