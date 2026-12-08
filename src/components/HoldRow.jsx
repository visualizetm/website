import { useState } from 'react';
import { SwipeRow, HoldMenu } from '../ui';

/* A row with only a long press (the client and project rows). A tap still opens the record; a long press is the phone's right click
   (Less Clutter, rule 8): the page blurs, the row lifts and its actions show under it (the kit's HoldMenu). `items` are the same
   shape the row's own menu takes, so the menu button stays the visible equivalent; dividers are dropped. */
export default function HoldRow({ title, items, enabled = true, children }) {
  const [target, setTarget] = useState(null);
  return (
    <>
      <SwipeRow enabled={enabled} onHold={setTarget}>{children}</SwipeRow>
      <HoldMenu target={target} label={`${title} actions`} items={(items || []).filter(i => i && i !== 'divider')} onClose={() => setTarget(null)} />
    </>
  );
}
