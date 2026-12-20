import { useState } from 'react';
import Calendar from '@untitled-ui/icons-react/build/esm/Calendar';
import Download01 from '@untitled-ui/icons-react/build/esm/Download01';
import { Row, Grid, Button, IconButton, InlineEdit, Checkbox, Sheet, Input, Select, useConfirm } from '../../ui';
import LeadNotes from '../LeadNotes';
import { MEETING_TYPES } from '../../shared/semantics';
import { PACKAGES, RETAINERS, money } from '../../shared/pricing';
import { fmtWeekdayDateTime, countdownLabel } from '../../shared/dates';
import { meetingDate } from '../../lib/booked';
import { downloadIcs } from '../../lib/ics';
import BookedByCard from './BookedByCard';
import { MeetingGcalLine, NoticeSheet } from '../MeetingGcal';
import { isInvited } from '../../lib/meetingGcal';
import { meetingAtOf, stickiesOnMeeting } from '../../lib/stickies';
import { COPY } from '../../shared/copy';
import { StickyRows, STICKY_ICON } from './StickiesSection';

/* Meeting: When (with Reschedule and the .ics button), Where, the game
 * plan checklist and the prep notes. No sub cards, no call mode. */
const MEETING_SERVICES = [...PACKAGES.map(p => ({ id: p.id, label: p.label, price: p.price })), ...RETAINERS.map(r => ({ id: r.id, label: `${r.label} retainer`, price: r.price }))];
const typeLabel = (lead) => (lead.meeting?.type ? (MEETING_TYPES.find(t => t.id === lead.meeting.type)?.label || lead.meeting.type) : '');

export const meetingSummary = (rec) => {
  const { lead } = rec;
  const d = meetingDate(lead);
  if (d) return `${fmtWeekdayDateTime(d)}${typeLabel(lead) ? `, ${typeLabel(lead).toLowerCase()}` : ''}`;
  return lead.afterCall?.meeting ? `${lead.afterCall.meeting} (no date set)` : 'No date set';
};

export default function MeetingSection({ rec }) {
  const { lead, readOnly, patch, onPatch, toast, shell } = rec;
  const mDate = meetingDate(lead);
  /* Stickies on this meeting (stickies job): the notes whose meetingAt is this meeting's start as it stands now, and Add a sticky on it. */
  const stk = shell?.stickiesApi;
  const meetingAt = mDate ? meetingAtOf(lead) : '';
  const onMeeting = meetingAt ? stickiesOnMeeting(stk?.items, lead._id, meetingAt) : [];
  const legacy = !lead.meeting?.date && lead.afterCall?.meeting;
  const [resched, setResched] = useState(false);
  const [notice, setNotice] = useState(null); // { kind: 'move' | 'cancel', meeting? }: an invited meeting asks before Google tells them
  const [confirm, confirmDialog] = useConfirm();
  const saveMeeting = (m, extra = {}) => patch({ meeting: { date: '', time: '', type: 'call', location: '', ...(lead.meeting || {}), ...m }, ...extra });
  /* The Google Calendar job: a move of an invited meeting asks first whether Google tells them; anything else saves as before. */
  const moveTo = async (m) => {
    const moved = String(m.date || '') !== String(lead.meeting?.date || '') || String(m.time || '') !== String(lead.meeting?.time || '');
    if (moved && isInvited(lead)) { setResched(false); setNotice({ kind: 'move', meeting: m }); return; }
    const ok = await saveMeeting(m); if (ok) { setResched(false); toast.success('Meeting updated.'); }
  };
  const cancelMeeting = async () => {
    if (isInvited(lead)) { setNotice({ kind: 'cancel' }); return; }
    if (!(await confirm({ title: 'Cancel this meeting?', body: lead.meeting?.gcal?.eventId ? 'It comes off your Google Calendar too. Nobody is told.' : 'The meeting comes off the record. Nobody is told.', confirmLabel: 'Cancel meeting', danger: true }))) return;
    if (await patch({ meeting: null })) toast.success('Meeting cancelled.');
  };
  const chooseNotice = async (notify) => {
    const ok = notice.kind === 'cancel' ? await patch({ meeting: null, notify }) : await saveMeeting(notice.meeting, { notify });
    if (ok) { toast.success(notice.kind === 'cancel' ? 'Meeting cancelled.' : 'Meeting updated.'); setNotice(null); }
  };
  /* A no show (the email system, milestone 5): once the time has passed, one button stamps it, and the missed call email becomes the suggestion. */
  const passed = !!mDate && mDate.getTime() < Date.now();
  const noShowAt = lead.meeting?.noShowAt || '';
  const logNoShow = async () => { const ok = await saveMeeting({ noShowAt: new Date().toISOString() }); if (ok) toast.success('Logged as a no show. The missed call email is ready when you are.'); };
  const gamePlan = lead.gamePlan || [];
  const gp = (id) => gamePlan.find(g => g.serviceId === id) || { serviceId: id, checked: false, note: '' };
  const setGp = (id, next) => patch({ gamePlan: gamePlan.some(g => g.serviceId === id) ? gamePlan.map(g => (g.serviceId === id ? { ...g, ...next } : g)) : [...gamePlan, { ...gp(id), ...next }] });
  return (
    <div className="rc-meeting">
      <BookedByCard lead={lead} />
      <div className="rc-fact rc-fact--wide rc-fact--stack">
        <span className="rc-fact-label">When</span>
        <span className="rc-fact-val">{mDate ? <><span className="dt-when">{fmtWeekdayDateTime(mDate)}</span><span className="rc-muted"> · {countdownLabel(mDate)}{typeLabel(lead) ? ` · ${typeLabel(lead).toLowerCase()}` : ''}</span></> : <span className="rc-fact-ro">{legacy ? `Logged as "${lead.afterCall.meeting}". Set the date to get a countdown and a calendar file.` : 'No date yet'}</span>}</span>
        {noShowAt && <span className="rc-line rc-line--danger">No show logged {fmtWeekdayDateTime(new Date(noShowAt))}.{!readOnly && <> <Button variant="ghost" size="md" onClick={() => saveMeeting({ noShowAt: '' })} className="dt-noshow-undo">Undo</Button></>}</span>}
        {!readOnly && <Row gap={1} wrap className="rc-fact-act"><Button variant="secondary" size="md" icon={Calendar} onClick={() => setResched(true)} className="dt-resched">{mDate ? 'Reschedule' : 'Set date'}</Button>{passed && !noShowAt && <Button variant="secondary" size="md" icon="PhoneX01" onClick={logNoShow} className="dt-noshow">No show</Button>}{mDate && <IconButton icon={Download01} label="Add to calendar (.ics)" variant="secondary" onClick={() => { if (!downloadIcs(lead)) toast.error('Set a date first.'); }} />}{mDate && <Button variant="ghost" size="md" icon="XClose" onClick={cancelMeeting} className="dt-cancel-meeting">Cancel meeting</Button>}</Row>}
        <MeetingGcalLine lead={lead} readOnly={readOnly} />
      </div>
      <div className="rc-fact"><span className="rc-fact-label">Where</span>{readOnly ? <span className="rc-fact-ro lay-truncate">{lead.meeting?.location || 'None'}</span> : <InlineEdit value={lead.meeting?.location || ''} onSave={(v) => saveMeeting({ location: v })} placeholder="Zoom link, cafe, their shop" label="Where or link" className="rc-fact-edit" />}</div>
      {meetingAt && (onMeeting.length > 0 || (!readOnly && stk?.openSticky)) && (
        <div className="rc-group rc-meet-stk">
          {onMeeting.length > 0 && <p className="rc-label" data-meeting-stickies={onMeeting.length}>{COPY.stickies.onMeeting(onMeeting.length)}</p>}
          <StickyRows notes={onMeeting} lead={lead} onOpen={(s) => stk?.openSticky?.({ id: s._id })} />
          {!readOnly && stk?.openSticky && <Row gap={1}><Button variant="ghost" size="md" icon={STICKY_ICON} onClick={() => stk.openSticky({ leadId: lead._id, meetingAt })} className="rc-meet-stk-add" data-sticky="add-meeting">{COPY.stickies.addSticky}</Button></Row>}
        </div>
      )}
      <div className="rc-group">
        <p className="rc-label">Game plan</p>
        {MEETING_SERVICES.map(s => { const g = gp(s.id); return (
          <div key={s.id} className="dt-gp">
            <Checkbox checked={g.checked} onChange={(v) => setGp(s.id, { checked: v })} label={`${s.label} (${money(s.price)})`} disabled={readOnly} />
            {g.checked && <InlineEdit value={g.note || ''} onSave={(v) => setGp(s.id, { note: v })} placeholder="Note for the meeting" label={`${s.label} note`} className="dt-gp-note" />}
          </div>
        ); })}
      </div>
      <div className="rc-group">
        <p className="rc-label">Prep notes</p>
        <LeadNotes lead={lead} field="prepNotes" onSave={(id, v) => onPatch(id, { prepNotes: v })} placeholder="What to show, what to ask, what to avoid." />
      </div>
      {resched && <RescheduleSheet lead={lead} onClose={() => setResched(false)} onSave={moveTo} />}
      {notice && <NoticeSheet lead={lead} kind={notice.kind} onChoose={chooseNotice} onClose={() => setNotice(null)} />}
      {confirmDialog}
    </div>
  );
}

export function RescheduleSheet({ lead, onClose, onSave }) {
  const m = lead.meeting || {};
  const [date, setDate] = useState(m.date || '');
  const [time, setTime] = useState(m.time || '09:00');
  const [type, setType] = useState(m.type || 'call');
  const [location, setLocation] = useState(m.location || '');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title={m.date ? 'Reschedule' : 'Set the meeting'} description={lead.business} className="dt-resched-sheet"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={async () => { setBusy(true); try { await onSave({ date, time, type, location }); } finally { setBusy(false); } }} disabled={!date}>Save</Button></>}>
      <Grid minColumnWidth={140} gap={2}><Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-autofocus /><Input label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Grid>
      <Select label="Type" value={type} onChange={(e) => setType(e.target.value)} options={MEETING_TYPES.map(t => ({ id: t.id, label: t.label }))} />
      <Input label="Where or link" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Zoom link, cafe, their shop" />
    </Sheet>
  );
}
