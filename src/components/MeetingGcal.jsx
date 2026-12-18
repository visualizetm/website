import { useEffect, useMemo, useState } from 'react';
import { Stack, Row, Button, Sheet, Textarea, ListRow, Avatar, EmptyState, ErrorState, SkeletonBlock, useToast } from '../ui';
import LeadPicker from './LeadPicker';
import { COPY } from '../shared/copy';
import { fmtWeekdayDateTime } from '../shared/dates';
import { meetingDate } from '../lib/booked';
import { normalizeStage } from '../shared/semantics';
import { formatPhone } from '../shared/phone';
import { gcalLine, OWED_LINE, firstNameOf, leadEmailOf, meetingAction, robOpenTimes, slotsByDay, meetingOfSlot } from '../lib/meetingGcal';
import { bookingKeepsStage } from '../lib/callOutcome';
import { useShell } from '../shell/ShellContext';

/* Google Calendar on the meeting card (the Google Calendar job). The record's Meeting section and the Calendar's meeting rows
 * use these: Open in Google, Invite <first name> (its own confirm sheet, the one door to an attendee), the one line Retry when
 * Google still owes the meeting something, and the notice sheet a move or a cancel of an invited meeting asks first. The
 * New meeting sheet books Rob's own meeting from the Calendar through the lead PATCH, so bookMeeting is the one write. */

/** The line under When: what Google holds of this meeting. */
export function MeetingGcalLine({ lead, readOnly = false }) {
  const shell = useShell();
  const toast = useToast();
  const C = COPY.meetingGcal;
  const line = gcalLine(lead);
  const [inviting, setInviting] = useState(false);
  const [busy, setBusy] = useState(false);
  const first = firstNameOf(lead) || C.them;
  const email = leadEmailOf(lead);
  if (line.state === 'none') return null;
  const retry = async () => {
    setBusy(true);
    const r = await meetingAction(lead._id, 'gcal-retry');
    setBusy(false);
    if (r.meeting !== undefined) shell?.leadOps?.applyLocal?.(lead._id, { meeting: r.meeting });
    if (r.ok) toast.success(C.retried); else toast.error(r.error);
  };
  return (
    <div className="mg" data-gcal={line.state}>
      {line.state === 'pending' && (
        <p className="mg-owed" role="status">{OWED_LINE[line.owed] || OWED_LINE.create} {!readOnly && <Button variant="ghost" size="md" loading={busy} onClick={retry} className="mg-retry">{C.retry}</Button>}</p>
      )}
      <Row gap={1} wrap className="mg-acts">
        {line.open && <Button variant="secondary" size="md" icon="LinkExternal01" onClick={() => window.open(line.open, '_blank', 'noopener')} className="mg-open">{C.open}</Button>}
        {line.state === 'on' && !readOnly && !line.invited && (email
          ? <Button variant="secondary" size="md" icon="Send01" onClick={() => setInviting(true)} className="mg-invite">{C.invite(first)}</Button>
          : <span className="mg-noemail">{C.noEmail}</span>)}
      </Row>
      {line.invited && <p className="mg-invited">{C.invited(first, line.invited)}</p>}
      {inviting && <InviteSheet lead={lead} onClose={() => setInviting(false)} />}
      <style>{mgStyles}</style>
    </div>
  );
}

/** Invite <first name>: who gets Google's invite, and when. Only its confirm button adds the attendee. */
export function InviteSheet({ lead, onClose }) {
  const shell = useShell();
  const toast = useToast();
  const C = COPY.meetingGcal;
  const [busy, setBusy] = useState(false);
  const first = firstNameOf(lead) || C.them;
  const email = leadEmailOf(lead);
  const when = meetingDate(lead);
  const send = async () => {
    setBusy(true);
    const r = await meetingAction(lead._id, 'gcal-invite');
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    shell?.leadOps?.applyLocal?.(lead._id, { meeting: { ...lead.meeting, gcal: { ...(lead.meeting?.gcal || {}), invitedAt: r.invitedAt } } });
    toast.success(C.inviteSent(first));
    onClose();
  };
  return (
    <Sheet open onClose={busy ? () => {} : onClose} title={C.invite(first)} description={lead.business} className="mg-sheet mg-invite-sheet" width={440}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>{C.notNow}</Button><Button icon="Send01" loading={busy} onClick={send} className="mg-invite-send">{C.sendInvite}</Button></>}>
      <Stack gap={2}>
        <p className="mg-sheet-line">{C.inviteWho}</p>
        <ListRow title={email} subtitle={when ? fmtWeekdayDateTime(when) : ''} chevron={false} className="mg-who" />
        <p className="dt-muted">{C.inviteNote}</p>
      </Stack>
    </Sheet>
  );
}

/** A move or a cancel of an invited meeting: tell them through Google, or change it here only. */
export function NoticeSheet({ lead, kind, onChoose, onClose }) {
  const C = COPY.meetingGcal;
  const [busy, setBusy] = useState('');
  const first = firstNameOf(lead) || C.them;
  const email = leadEmailOf(lead) || C.them;
  const go = async (notify) => { setBusy(notify ? 'tell' : 'quiet'); try { await onChoose(notify); } finally { setBusy(''); } };
  return (
    <Sheet open onClose={busy ? () => {} : onClose} title={kind === 'cancel' ? C.cancelTitle(first) : C.moveTitle(first)} description={lead.business} className="mg-sheet mg-notice-sheet" width={440}
      footer={<><Button variant="ghost" onClick={() => go(false)} loading={busy === 'quiet'} disabled={!!busy} className="mg-quiet">{kind === 'cancel' ? C.cancelQuiet : C.moveQuiet}</Button><Button loading={busy === 'tell'} disabled={!!busy} onClick={() => go(true)} className="mg-tell">{C.tell(first)}</Button></>}>
      <p className="mg-sheet-line">{kind === 'cancel' ? C.cancelLine(email) : C.moveLine(email)}</p>
    </Sheet>
  );
}

/** New meeting (the Calendar): a lead, one of Rob's open times, a note, Book. The write is the lead PATCH, so bookMeeting books it. */
export function NewMeetingSheet({ leads = [], onPatch, onClose }) {
  const toast = useToast();
  const C = COPY.meetingGcal;
  const [lead, setLead] = useState(null);
  const [open, setOpen] = useState(undefined); // undefined loading, null failed
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => { setOpen(undefined); setOpen(await robOpenTimes()); };
  useEffect(() => { if (lead) load(); }, [lead]);
  const days = useMemo(() => slotsByDay(open?.slots || []), [open]);
  if (!lead) return <LeadPicker leads={leads} onPick={setLead} onClose={onClose} title={C.newTitle} description={C.pickLead} filter={(l) => !['lost', 'declined'].includes(normalizeStage(l))} />;
  const book = async () => {
    if (!slot) return;
    setBusy(true);
    const before = normalizeStage(lead);
    const set = { meeting: meetingOfSlot(slot), ...((['triage', 'new', 'lead', 'nurture'].includes(before) || !before) && !bookingKeepsStage(lead) ? { stage: 'booked', callStatus: 'booked' } : {}), ...(note.trim() ? { prepNotes: [String(lead.prepNotes || '').trim(), note.trim()].filter(Boolean).join('\n\n').slice(0, 4000) } : {}) };
    const ok = await onPatch(lead._id, { ...set, checkSlot: true });
    setBusy(false);
    if (ok) { toast.success(C.booked(lead.business)); onClose(); } else toast.error(C.bookFailed);
  };
  return (
    <Sheet open onClose={busy ? () => {} : onClose} title={C.newTitle} description={lead.business} tall width={520} className="mg-sheet mg-new"
      footer={<><Button variant="ghost" onClick={() => setLead(null)} disabled={busy}>{C.otherLead}</Button><Button icon="CalendarCheck01" loading={busy} disabled={!slot} onClick={book} className="mg-book">{C.book}</Button></>}>
      <Stack gap={3}>
        <ListRow leading={<Avatar name={lead.business} size="sm" />} title={lead.business} subtitle={formatPhone(lead.phone) || lead.email || ''} chevron={false} className="mg-lead" />
        {open === undefined ? <Stack gap={2} aria-busy="true">{[1, 2, 3].map(i => <SkeletonBlock key={i} height={44} radius="var(--v-radius-md)" />)}</Stack>
          : open === null ? <ErrorState title={C.slotsErrorTitle} description={C.slotsErrorBody} onRetry={load} />
            : !days.length ? <EmptyState size="sm" icon="Calendar" title={C.noSlotsTitle} description={C.noSlotsBody} />
              : (
                <div className="mg-days" role="radiogroup" aria-label={C.pickTime}>
                  {open.google === 'not-checked' && <p className="dt-muted mg-notchecked" role="status">{COPY.gcal.notChecked}</p>}
                  {days.slice(0, 7).map(d => (
                    <div key={d.key} className="mg-day">
                      <p className="mg-day-h">{d.label}</p>
                      <Row gap={1} wrap>{d.slots.map(s => <button key={s.iso} type="button" role="radio" aria-checked={slot === s.iso} className={`mg-slot${slot === s.iso ? ' is-on' : ''}`} onClick={() => setSlot(s.iso)}>{s.time}</button>)}</Row>
                    </div>
                  ))}
                </div>
              )}
        <Textarea label={C.noteLabel} value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={3} placeholder={C.notePlaceholder} className="mg-note" />
      </Stack>
      <style>{mgStyles}</style>
    </Sheet>
  );
}

const mgStyles = `
  .mg { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .mg-owed { margin: 0; display: flex; align-items: center; flex-wrap: wrap; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-status-new-text); }
  .mg-noemail, .mg-invited { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .mg-invited { margin: 0; }
  .mg-noemail { display: inline-flex; align-items: center; min-height: var(--v-tap); }
  .mg-sheet-line { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); }
  .mg-days { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .mg-day { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .mg-day-h { margin: 0; font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .mg-slot { min-height: var(--v-tap); min-width: 88px; padding: 0 var(--v-space-3); border: 1px solid var(--v-border-1); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font: inherit; font-size: var(--v-text-sm); font-variant-numeric: tabular-nums; cursor: pointer; }
  .mg-slot.is-on { border-color: var(--v-red); background: var(--v-red-soft); font-weight: var(--v-weight-semibold); }
  .mg-slot:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
`;
