import { useMemo, useRef } from 'react';
import { useToast } from '../../ui';
import { isDone, roomForPin } from '../../lib/stickies';
import { COPY } from '../../shared/copy';
import { notesHidden, peekNote, suggestPlace } from './screen';

/* What a note's buttons do, once, for the note on the screen, the phone's sheet and the Stickies page (desktop job, part 6): each is one
 * write through stickiesApi.ops and one toast. Pinned means it stays on the screen: a pin carries its place in the same write, five is
 * the most, and a note marked done or deleted lets go of the screen with an Undo that brings back its place too. */
const C = COPY.stickies;
export default function useStickyActions(api) {
  const toast = useToast();
  const live = useRef(null);
  live.current = { api, toast };
  return useMemo(() => {
    const ops = () => live.current.api.ops;
    const say = () => live.current.toast;
    const failed = (r) => { if (r?.status === 409) say().info(C.full); else say().error(COPY.error.save); return false; };
    const full = (id) => { if (roomForPin(live.current.api.items, id)) return false; say().info(C.full); return true; };
    const pin = async (s, place, quiet = false) => {
      if (full(s._id)) return false;
      const at = place || s.place || suggestPlace();
      if (notesHidden()) peekNote(s._id); // before the list has it, so an open note never blinks out
      const r = await ops().patch(s._id, { pinned: true, ...(at ? { place: at } : {}) });
      if (!r.ok) return failed(r);
      if (!quiet) say().success(C.kept);
      return true;
    };
    const unpin = async (s) => {
      const r = await ops().patch(s._id, { pinned: false });
      if (!r.ok) return failed(r);
      say().undo(C.gone, () => pin(s, s.place, true));
      return true;
    };
    const finish = async (s) => {
      const r = await ops().patch(s._id, { done: true });
      if (!r.ok) return failed(r);
      say().undo(C.markedDone, async () => {
        const back = await ops().patch(s._id, { done: false, ...(s.pinned ? { pinned: true, ...(s.place ? { place: s.place } : {}) } : {}) });
        if (back.ok) return;
        failed(back);
        if (back.status === 409) ops().patch(s._id, { done: false }); // five others took the screen since: open again, off it
      });
      return true;
    };
    const reopen = async (s) => { const r = await ops().patch(s._id, { done: false }); if (!r.ok) return failed(r); say().success(C.markedOpen); return true; };
    const remove = async (s) => {
      if (!(await ops().remove(s._id))) return failed();
      say().undo(C.deleted, async () => { if (!(await ops().restore(s._id, s.pinned ? { pinned: true, ...(s.place ? { place: s.place } : {}) } : undefined))) failed(); }, { seconds: 6 });
      return true;
    };
    return { pin, unpin, full, finish, reopen, remove, toggleDone: (s) => (isDone(s) ? reopen(s) : finish(s)) };
  }, []);
}
