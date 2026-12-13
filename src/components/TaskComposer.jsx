import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, Stack, Row, Chip, Input, Toggle } from '../ui';
import { gcalConnectedNow } from '../lib/meetingGcal';
import { quickTaskDues } from '../lib/calls';
import ClientPickSheet from './docs/ClientPickSheet';

/* The task composer (Less Clutter: what the + opens on the Today tab). One field with the keyboard already up, then three chips:
 * Today (5 PM, offered while it is still ahead), Tomorrow 9 AM (the start) and the client the task is for. A task is a line on a
 * record's checklist and nothing else, so it needs a client before the check in the header enables; the write is the one the
 * New task sheet makes (`addTask` through `checklistsPatch`, in AdminApp's saveNewTask), with the reminder at the due time.
 * States: empty (the check is off), picking a client (the Which client sheet, then back here with the text kept), saving. */
export default function TaskComposer({ leads = [], lead: startLead = null, onSave, onClose }) {
  const [text, setText] = useState('');
  const chips = useMemo(() => quickTaskDues(new Date()).filter(c => c.id !== 'monday9'), []);
  const [when, setWhen] = useState('tomorrow9');
  const [lead, setLead] = useState(startLead);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  /* Task to Google (Calendar job): a task Rob types himself goes on his Google Calendar by default; the switch shows only when Google is connected. */
  const [gcalOn, setGcalOn] = useState(false);
  const [toGoogle, setToGoogle] = useState(true);
  useEffect(() => { let on = true; gcalConnectedNow().then(v => { if (on) setGcalOn(v); }); return () => { on = false; }; }, []);
  useEffect(() => { if (picking) return undefined; const t = setTimeout(() => inputRef.current?.focus(), 60); return () => clearTimeout(t); }, [picking]);
  const valid = !!text.trim() && !!lead;
  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const at = (chips.find(c => c.id === when) || chips[0]).at.toISOString();
      const ok = await onSave(lead, { text: text.trim().slice(0, 300), due: at, remindAt: at, note: '', listId: '', gcal: gcalOn && toGoogle });
      if (ok) onClose();
    } finally { setBusy(false); }
  };
  if (picking) return <ClientPickSheet leads={leads} title="Which client?" label="Pick a client for the new task" onPick={setLead} onClose={() => setPicking(false)} />;
  return (
    <Sheet open onClose={onClose} title="New task" label="New task" confirm={{ label: 'Add the task', onClick: save, disabled: !valid || busy }} className="tc-sheet">
      <Stack gap={3}>
        <Input ref={inputRef} aria-label="Task" placeholder="What needs doing?" value={text} onChange={(e) => setText(e.target.value.slice(0, 300))} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} data-autofocus enterKeyHint="done" className="tc-text" />
        <Row gap={2} wrap role="group" aria-label="When and who">
          {chips.map(c => <Chip key={c.id} label={c.id === 'today5' ? 'Today' : c.label} selected={when === c.id} onClick={() => setWhen(c.id)} data-when={c.id} />)}
          <Chip label={lead ? lead.business : 'Pick a client'} icon="Briefcase01" selected={!!lead} onClick={() => setPicking(true)} className="tc-client" />
        </Row>
        {!lead && <p className="tc-hint">A task sits on a client's list, so pick who it is for.</p>}
        {gcalOn && <Toggle checked={toGoogle} onChange={setToGoogle} label="Add to Google Calendar" className="tc-gcal" />}
      </Stack>
      <style>{`.tc-hint { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); } .tc-client .v-chip-label { max-width: 16ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`}</style>
    </Sheet>
  );
}
