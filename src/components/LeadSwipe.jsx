import { useState } from 'react';
import { SwipeRow, HoldMenu, useToast } from '../ui';
import { COPY } from '../shared/copy';
import { normalizeStage } from '../shared/semantics';
import { telHref } from '../shared/phone';

/* A lead row with its quick actions: drag right to call, drag left to set a callback for tomorrow at nine (with an undo), and a
   long press for the hold menu (Less Clutter: the page blurs, the row lifts, five actions under it: Call, Text, Add to a list,
   Set a callback, Decline in red). Everything here is also in the row's own menu; this is the shortcut. `lead` is the record;
   `actions` is what the row's menu takes; `patch(id, set)` is the screen's own optimistic write. Text is the phone's own Messages
   (an sms: link with nothing filled in): nothing here sends. */
export function tomorrowNine() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; }
const smsTo = (phone) => `sms:${String(phone || '').replace(/[^\d+]/g, '')}`;

export default function LeadSwipe({ lead, actions, patch, enabled = true, extraItems = [], children }) {
  const toast = useToast();
  const [target, setTarget] = useState(null);
  const callback = async () => {
    const prev = { callStatus: lead.callStatus || 'not-called', callbackAt: lead.callbackAt || '' };
    const ok = await patch(lead._id, { callStatus: 'callback', callbackAt: tomorrowNine().toISOString() });
    if (ok) toast.undo(`${lead.business}: call back tomorrow at 9:00 AM.`, () => patch(lead._id, prev), { seconds: 6 });
    else toast.error(COPY.error.save);
  };
  const items = [
    ...(lead.phone ? [{ id: 'call', label: 'Call', icon: 'Phone', onSelect: () => { window.location.href = telHref(lead.phone); } }, { id: 'text', label: 'Text', icon: 'MessageTextSquare01', onSelect: () => { window.location.href = smsTo(lead.phone); } }] : []),
    ...(actions?.onAddToList && normalizeStage(lead) === 'lead' ? [{ id: 'list', label: lead.listId ? 'Move to another list' : 'Add to a list', icon: 'Rows01', onSelect: () => actions.onAddToList() }] : []),
    { id: 'callback', label: 'Set a callback', icon: 'Clock', onSelect: callback },
    ...extraItems,
    ...(actions?.onDecline && !['declined', 'client', 'won'].includes(lead.stage) ? [{ id: 'decline', label: 'Decline', icon: 'SlashCircle01', danger: true, onSelect: () => actions.onDecline() }] : []),
  ];
  return (
    <>
      <SwipeRow enabled={enabled}
        right={lead.phone ? { label: 'Call', icon: 'Phone', tone: 'primary', onCommit: () => { window.location.href = telHref(lead.phone); } } : undefined}
        left={{ label: 'Callback', icon: 'Clock', tone: 'callback', onCommit: callback }}
        onHold={setTarget}>
        {children}
      </SwipeRow>
      <HoldMenu target={target} label={`${lead.business} actions`} items={items} onClose={() => setTarget(null)} />
    </>
  );
}
