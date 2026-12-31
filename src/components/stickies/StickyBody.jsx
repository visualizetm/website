import { useMemo, useRef, useState } from 'react';
import { Textarea, Icon, Pill, Menu } from '../../ui';
import ListSearch from '../ListSearch';
import { STICKY_COLORS, COLOR_LABEL, MAX_TEXT, attachedLine, meetingStartMs, meetingAtOf, meetingDay, meetingTime } from '../../lib/stickies';
import { matchesSearch } from '../../lib/leads';
import { normalizeStage } from '../../shared/semantics';
import { toMs } from '../../shared/dates';
import { COPY } from '../../shared/copy';

/* The inside of a note (stickies job; desktop job, part 6): the one editor, in every frame a note is drawn in. The words, the five paper
 * colours with the note's menu beside them, and one Attach row that opens the picker in place (None, an upcoming meeting in the next 14
 * days, a client or lead, recent first). It holds no state of the note: the draft is useStickyDraft's.
 * Test hooks: data-sticky="text|attach|picker", data-sticky-color, data-sticky-pick. */
const C = COPY.stickies;
const DAY = 864e5;
const recent = (l) => toMs(l.updatedAt) || toMs(l.createdAt) || 0;

export default function StickyBody({ d, leads = [], mode, onMode, textRef, rows = 6, menu }) {
  const { draft, set } = d;
  const lead = useMemo(() => (draft.leadId ? (leads || []).find(l => String(l._id) === draft.leadId) || null : null), [leads, draft.leadId]);
  const line = attachedLine(draft, lead) || C.attachNone;
  if (mode === 'pick') return <Picker leads={leads} draft={draft} onPick={(patch) => { set(patch); onMode('note'); }} />;
  return (
    <div className={`skc-note is-${draft.color}`}>
      <Textarea ref={textRef} aria-label={C.textLabel} placeholder={C.placeholder} value={draft.text} rows={rows} maxLength={MAX_TEXT}
        onChange={(e) => set({ text: e.target.value.slice(0, MAX_TEXT) })} onBlur={d.flush} data-sticky="text" data-autofocus className="skc-text" />
      <div className="skc-tools">
        <Colours value={draft.color} onChange={(c) => set({ color: c })} />
        <span className="skc-menu"><Menu label={C.actions(C.newNote)} items={menu} /></span>
      </div>
      <button type="button" className="skc-attach" data-sticky="attach" onClick={() => onMode('pick')} aria-label={`${C.attach}: ${line}`}>
        <Icon icon="Link01" size="var(--v-icon-sm)" />
        <span className="skc-attach-k">{C.attach}</span>
        <span className="skc-attach-v lay-truncate">{line}</span>
        <Icon icon="ChevronRight" size="var(--v-icon-sm)" />
      </button>
    </div>
  );
}

/** The note's own menu: Done, Hide notes while any are on the screen, Delete. */
export const noteMenu = ({ saved, onDone, onHide, onDelete }) => [
  { id: 'done', label: C.done, icon: 'CheckDone01', disabled: !saved, onSelect: onDone },
  ...(onHide ? [{ id: 'hide', label: C.hideAll, icon: 'EyeOff', onSelect: onHide }] : []),
  'divider',
  { id: 'del', label: C.del, icon: 'Trash01', danger: true, disabled: !saved, onSelect: onDelete },
];

/* Five paper colours as one radio group: arrows move and choose, each dot a 44px target. */
function Colours({ value, onChange }) {
  const refs = useRef([]);
  const move = (i) => { const n = (i + STICKY_COLORS.length) % STICKY_COLORS.length; onChange(STICKY_COLORS[n]); refs.current[n]?.focus(); };
  return (
    <div className="skc-colours" role="radiogroup" aria-label={C.colours}>
      {STICKY_COLORS.map((c, i) => (
        <button key={c} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === c} tabIndex={value === c ? 0 : -1}
          aria-label={C.colorLabel(COLOR_LABEL[c])} data-sticky-color={c} className={`skc-dot is-${c}${value === c ? ' is-on' : ''}`}
          onClick={() => onChange(c)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(i + 1); }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(i - 1); }
          }}>
          <span className="skc-dot-in" aria-hidden="true">{value === c && <Icon icon="Check" size="var(--v-icon-sm)" />}</span>
        </button>
      ))}
    </div>
  );
}

/* Attach to: None, the meetings of the next 14 days across every lead (by start, each naming the business; picking one sets
   the client and the meeting), then clients and leads, recent first. One search narrows both. */
function Picker({ leads, draft, onPick }) {
  const [q, setQ] = useState('');
  const now = Date.now();
  const live = useMemo(() => (leads || []).filter(l => l && !l.deleted), [leads]);
  const meetings = useMemo(() => live
    .map(l => ({ lead: l, at: meetingStartMs(l.meeting) }))
    .filter(m => Number.isFinite(m.at) && m.at + 3600e3 > now && m.at <= now + 14 * DAY && (!q.trim() || matchesSearch(m.lead, q)))
    .sort((a, b) => a.at - b.at), [live, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => live.filter(l => !q.trim() || matchesSearch(l, q)).sort((a, b) => recent(b) - recent(a)).slice(0, q.trim() ? 40 : 12), [live, q]);
  const isClient = (l) => ['won', 'client'].includes(normalizeStage(l));
  const opt = (key, on, title, sub, onClick, trailing = null) => (
    <button key={key} type="button" className={`skc-opt${on ? ' is-on' : ''}`} data-sticky-pick={key} aria-current={on || undefined} onClick={onClick}>
      <span className="skc-opt-main"><span className="skc-opt-t lay-truncate">{title}</span>{sub && <span className="skc-opt-s lay-truncate">{sub}</span>}</span>
      {trailing}
      {on && <Icon icon="Check" size="var(--v-icon-sm)" className="skc-opt-check" />}
    </button>
  );
  return (
    <div className="skc-pick" data-sticky="picker">
      {opt('none', !draft.leadId, C.none, C.attachNone, () => onPick({ leadId: '', meetingAt: '' }))}
      <ListSearch value={q} onChange={setQ} placeholder={C.pickSearch} label={C.pickSearch} />
      <section className="skc-group" aria-label={C.meeting}>
        <h3 className="skc-group-h">{C.meeting}</h3>
        {meetings.length === 0
          ? <p className="skc-hint">{q.trim() ? C.noLeads(q.trim()) : C.noMeetings}</p>
          : meetings.map(({ lead: l }) => {
            const at = meetingAtOf(l);
            return opt(`meeting:${l._id}`, draft.leadId === String(l._id) && draft.meetingAt === at, l.business || l.name || 'A client', C.meetingLine(meetingDay(at), meetingTime(at)), () => onPick({ leadId: String(l._id), meetingAt: at }));
          })}
      </section>
      <section className="skc-group" aria-label={C.clientOrLead}>
        <h3 className="skc-group-h">{C.clientOrLead}</h3>
        {people.length === 0
          ? <p className="skc-hint">{C.noLeads(q.trim())}</p>
          : people.map(l => opt(`lead:${l._id}`, draft.leadId === String(l._id) && !draft.meetingAt, l.business || l.name || 'A client', l.contact || l.askFor || '', () => onPick({ leadId: String(l._id), meetingAt: '' }),
            isClient(l) ? <Pill tone="booked" label="Client" size="sm" icon={false} variant="soft" /> : null))}
      </section>
    </div>
  );
}
