import { useEffect, useRef, useState } from 'react';
import { Sheet, IconButton } from '../ui';
import { SaveChip } from './SaveBar';
import { COPY } from '../shared/copy';
import StickyBody, { noteMenu } from './stickies/StickyBody';
import useStickyDraft from './stickies/useStickyDraft';

/* The sticky composer on a phone (stickies job; desktop job, part 6): the bottom sheet a note opens in, new or from a list or its tab on
 * the edge. Under 768px only; on a computer the note floats (src/components/stickies/FloatNote.jsx) and both draw the one editor,
 * StickyBody, over the one draft, useStickyDraft. Mounted by StickyLayer while stickiesApi.open is set.
 * Opened with { leadId } or { leadId, meetingAt } it starts attached; with { id } it edits that note ({ id, attach: true } opens on the
 * picker, the Stickies page's Attach). No Save button: it saves itself, and closing saves first.
 * Keep on screen makes it a tab on the edge; a note pinned before its first word is made pinned.
 * Test hooks: data-sticky="composer|text|attach|picker|keep|close", data-sticky-color, data-sticky-pick. */
const C = COPY.stickies;
const CORNER = { x: 1, y: 1, folded: false };

export default function StickyComposer({ api, act, init, leads = [], onMade, onHide }) {
  const boxRef = useRef(null);
  const textRef = useRef(null);
  const [mode, setMode] = useState(init?.attach && init?.id ? 'pick' : 'note'); // 'note' | 'pick'
  const [closing, setClosing] = useState(false);
  const [wants, setWants] = useState(false);
  const wantsRef = useRef(wants); wantsRef.current = wants;
  const d = useStickyDraft({
    api, init,
    extra: () => (wants ? { pinned: true, place: CORNER } : {}),
    onMade: (item) => { onMade(item); if (wantsRef.current && !item.pinned) act.pin(item, CORNER); setWants(false); },
  });
  const pinned = !!d.item?.pinned;
  const on = pinned || wants;

  const close = async () => {
    if (closing) return;
    setClosing(true);
    if (!(await d.leave())) { setClosing(false); return; }
    api.closeSticky();
  };
  /* The cursor is in the note on open and on the way back from the picker. In the picker it goes to None, so the keyboard drops and
     the meetings are in view. */
  useEffect(() => {
    const t = setTimeout(() => {
      if (mode === 'note') textRef.current?.focus({ preventScroll: true });
      else boxRef.current?.querySelector('[data-sticky-pick="none"]')?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [mode]);
  /* Back is one level: the picker back to the note, the note closed (after it saves). */
  const onBack = () => { if (mode === 'pick') setMode('note'); else close(); };

  const keep = async () => {
    if (!d.id) { if (!wants && act.full(null)) return; setWants(!wants); if (!wants && !d.isEmpty) setTimeout(() => d.save(), 0); return; }
    if (!(await d.save())) return;
    if (pinned) act.unpin(d.item); else act.pin(d.item || { _id: d.id });
  };
  const away = (write) => async () => { if (!(await d.save())) return; if (await write(d.item || { _id: d.id })) { d.drop(); api.closeSticky(); } };

  return (
    <Sheet open onClose={onBack} label={C.newNote} className="skc-sheet">
      <div ref={boxRef} className="skc" data-sticky="composer">
        <div className="skc-head">
          {mode === 'pick' && <IconButton icon="ArrowLeft" label={C.pickBack} onClick={() => setMode('note')} tooltip={false} className="skc-back" />}
          <h2 className="skc-title">{mode === 'pick' ? C.attachTitle : C.newNote}</h2>
          <div className="skc-chip"><SaveChip status={d.status} /></div>
          <IconButton icon="Pin01" label={on ? C.letGo : C.keep} active={on} onClick={keep} tooltip={false} data-sticky="keep" className="skc-pin" />
          <IconButton icon="XClose" label={C.close} onClick={close} tooltip={false} data-sticky="close" className="skc-x" />
        </div>
        <StickyBody d={d} leads={leads} mode={mode} onMode={setMode} textRef={textRef} rows={6}
          menu={noteMenu({ saved: !!d.id, onDone: away(act.finish), onHide: onHide && (async () => { if (await d.leave()) { api.closeSticky(); onHide(); } }), onDelete: away(act.remove) })} />
      </div>
    </Sheet>
  );
}
