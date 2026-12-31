import { useRef } from 'react';

/* A drag with the pointer (desktop job, part 6), for a floating note's bar and a phone's edge tab. The box follows the pointer by its
 * transform alone, written straight on the element: nothing renders and nothing is sent until it lands, and `onEnd` then hears once
 * where. `clamp(at)` keeps it in its room. A press that never moved is a tap, left to the control's own click; a drag swallows the
 * click that follows it. A pointer taken away (a call coming in, the browser's own gesture) puts it back.
 * Spread `grip` on the control that is dragged; it needs touch-action none, and nothing else in the box does. */
const SLOP = 4;
export const moveTo = (at) => `translate3d(${Math.round(at.x)}px, ${Math.round(at.y)}px, 0)`;
export default function useMove({ boxRef, at, clamp, onEnd }) {
  const live = useRef(null); live.current = { at, clamp, onEnd };
  const g = useRef(null);
  const dragged = useRef(false);
  const land = (e, ok) => {
    const d = g.current;
    if (!d || e.pointerId !== d.id) return;
    g.current = null;
    const el = boxRef.current;
    if (!d.moved || !el) return;
    delete el.dataset.drag;
    if (!ok) { el.style.transform = moveTo(live.current.at); return; }
    dragged.current = true; setTimeout(() => { dragged.current = false; }, 0);
    live.current.onEnd(d.to);
  };
  const grip = {
    onPointerDown: (e) => {
      if (e.button || (g.current && g.current.id !== e.pointerId)) return; // a second finger never takes over; the same one starts over
      g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: live.current.at, to: live.current.at, moved: false };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer already gone */ }
    },
    onPointerMove: (e) => {
      const d = g.current; const el = boxRef.current;
      if (!d || !el || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x; const dy = e.clientY - d.y;
      if (!d.moved) { if (Math.hypot(dx, dy) < SLOP) return; d.moved = true; delete el.dataset.glide; el.dataset.drag = ''; }
      d.to = live.current.clamp({ x: d.from.x + dx, y: d.from.y + dy });
      el.style.transform = moveTo(d.to);
    },
    onPointerUp: (e) => land(e, true),
    onPointerCancel: (e) => land(e, false),
    onLostPointerCapture: (e) => land(e, false),
    /* The edge swipe Back listens on the document for a touch near the edge: one that starts here moves this instead. */
    onTouchStart: (e) => e.stopPropagation(),
    onDragStart: (e) => e.preventDefault(),
  };
  return { grip, wasDrag: () => dragged.current };
}
