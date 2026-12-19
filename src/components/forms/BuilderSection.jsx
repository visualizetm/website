import { useCallback, useEffect, useState } from 'react';
import { ListRow, IconTile, Pill, Button, ErrorState, Sheet } from '../../ui';
import { usePushRel } from '../../shell/nav-history';
import EmptyLine from '../record/EmptyLine';
import RequestOpenCard from './RequestOpenCard';
import AskField from './AskField';
import { formsApi } from '../../lib/formsApi';
import { responsesApi } from '../../lib/responsesApi';
import { COPY } from '../../shared/copy';
import { FORM_TEMPLATES } from '../../shared/formFields';
import { portalFirstName } from '../../shared/portalModules';
import { fmtDate } from '../../shared/dates';

/* Custom forms, the Forms section on the client record (a tab on a computer, a row on a phone; docs/FORMS-CONTRACT.md). The
 * Open requests card (RequestOpenCard.jsx) sits on top; under it the client's forms, newest edit first, one row each with one
 * status pill, and the row opens the form in the builder (/clients/:id/forms/:formId). New form opens a sheet of the seven
 * templates and a blank one; a pick goes to /clients/:id/forms/new(?template=), where the builder makes the draft.
 * Portal asks (docs/PORTAL-ASKS-DECISIONS.md): the Ask field sits at the top (one question, Ask them), and the Responses row
 * ("Responses n", n new) opens /clients/:id/responses, every answer of the client's account in one list.
 * Every read and write is src/lib/formsApi.js or src/lib/responsesApi.js; nothing here sends. */

export const MODE_LABEL = { change: 'Changes to the work', collect: 'Information I need' };
export const MODE_SHORT = { change: 'Changes', collect: 'Information' };
/** The one pill a form carries: Not sent, In their app (a draft a block on their portal places, open to them though never sent;
 *  the forms route's `placed`), Waiting, Answered (a change form), Answers only (an information form), Closed. */
export function formStatusOf(form) {
  const s = form?.status;
  if (s === 'draft' && form?.placed === true) return { id: 'placed', label: 'In their app', tone: 'callback' };
  if (s === 'sent') return { id: 'sent', label: 'Waiting', tone: 'callback' };
  if (s === 'answered') return form.mode === 'collect' ? { id: 'answers', label: 'Answers only', tone: 'progress' } : { id: 'answered', label: 'Answered', tone: 'booked' };
  if (s === 'closed') return { id: 'closed', label: 'Closed', tone: 'neutral' };
  return { id: 'draft', label: 'Not sent', tone: 'neutral' };
}
/** The client's first name for the buttons ("Send to Maria"); "them" when the record has none. */
export const firstNameFor = (lead) => portalFirstName(lead) || '';
/** The form's link in the client app. No token: the app's own sign in opens the door. */
/* The form's link lives in src/lib/formLink.js (formSendLink picks the setup link for a client with no code yet). */
export { formLink } from '../../lib/formLink';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The row's second line: what is waiting on whom, in a few words. */
export function formLine(f) {
  const bits = [MODE_SHORT[f.mode] || 'Form'];
  const n = Array.isArray(f.fields) ? f.fields.length : 0;
  if (f.status === 'draft') bits.push(n ? plural(n, 'question', 'questions') : 'No questions yet');
  if (f.status === 'sent' && f.sentAt) bits.push(`sent ${fmtDate(f.sentAt)}`);
  if ((f.status === 'sent' || f.status === 'draft') && f.dueAt) bits.push(`due ${fmtDate(f.dueAt)}`);
  if (f.status === 'answered' || f.status === 'closed') {
    if (f.mode === 'change' && (f.requestsOpen || f.answers)) bits.push(f.requestsOpen ? `${plural(f.requestsOpen, 'change', 'changes')} open` : 'every change done');
    else if (f.answers) bits.push(plural(f.answers, 'answer', 'answers'));
  }
  return bits.join(' · ');
}

/** The phone row's line, read from the record alone: the open requests are the open tasks a form or the portal made (ids fr and
 *  sc), the same tasks the Requests list holds. */
export function formsSummary(rec) {
  const lists = Array.isArray(rec?.lead?.checklists) ? rec.lead.checklists : [];
  const open = lists.flatMap(l => (Array.isArray(l?.items) ? l.items : [])).filter(t => t && !t.done && /^(fr|sc)/.test(String(t.id || ''))).length;
  return open ? `${plural(open, 'request', 'requests')} open` : 'Forms and requests';
}

function NewFormSheet({ open, onClose, onPick }) {
  return (
    <Sheet open={open} onClose={onClose} title="New form" description="Start from one of these, or from a blank form." className="fm-new-sheet">
      <ul className="fm-pick" data-forms="template-sheet">
        <li><ListRow leading={<IconTile icon="Plus" tone="neutral" size="sm" glow={false} />} title="Blank form" subtitle="No questions yet" onClick={() => onPick('')} className="fm-pick-row" data-template="blank" /></li>
        {FORM_TEMPLATES.map(t => (
          <li key={t.id}><ListRow leading={<IconTile icon={t.mode === 'change' ? 'Pencil01' : 'ClipboardCheck'} tone="neutral" size="sm" glow={false} />} title={t.title} subtitle={`${MODE_SHORT[t.mode]} · ${plural(t.fields.length, 'question', 'questions')}`} onClick={() => onPick(t.id)} className="fm-pick-row" data-template={t.id} /></li>
        ))}
      </ul>
    </Sheet>
  );
}

export default function FormsSection({ rec }) {
  const { lead, readOnly } = rec;
  const leadId = String(lead._id);
  const push = usePushRel();
  const [state, setState] = useState({ forms: null, error: false });
  const [picking, setPicking] = useState(false);
  /* The Responses row's count: one read of the account's rows; a failed read leaves the row without a number. */
  const [resp, setResp] = useState(null);
  const loadResp = useCallback(async () => {
    const r = await responsesApi.list(leadId);
    const rows = r.ok && Array.isArray(r.data?.rows) ? r.data.rows : null;
    setResp(rows ? { total: rows.length, fresh: rows.filter(x => x?.status === 'sent' && !x.seenAt).length } : null);
  }, [leadId]);
  useEffect(() => { loadResp(); }, [loadResp, lead.updatedAt]);
  const openResponses = () => push(`/clients/${encodeURIComponent(leadId)}/responses`);
  const load = useCallback(async () => {
    setState(s => ({ ...s, error: false }));
    const r = await formsApi.list(leadId);
    setState(s => (r.ok ? { forms: Array.isArray(r.data?.forms) ? r.data.forms : [], error: false } : { forms: s.forms, error: true }));
  }, [leadId]);
  useEffect(() => { load(); }, [load, lead.updatedAt]);
  const openForm = (f) => push(`/clients/${encodeURIComponent(leadId)}/forms/${encodeURIComponent(f.id || f._id)}`);
  const pick = (templateId) => { setPicking(false); push(`/clients/${encodeURIComponent(leadId)}/forms/new${templateId ? `?template=${encodeURIComponent(templateId)}` : ''}`); };
  const newAction = readOnly ? null : { label: 'New form', icon: 'Plus', onClick: () => setPicking(true), className: 'fm-new' };

  let body;
  if (state.error && !state.forms) body = <ErrorState title="Forms did not load" description="Nothing was lost. Try again." onRetry={load} />;
  else if (!state.forms) body = <div className="fm-list" aria-busy="true">{[1, 2].map(i => <ListRow.Skeleton key={i} />)}</div>;
  else if (!state.forms.length) body = <EmptyLine text="No forms yet" action={newAction} className="fm-empty" />;
  else body = (
    <div className="fm-enter" data-v-enter>
      <div className="fm-head">
        <span className="fm-meta">{plural(state.forms.length, 'form', 'forms')}</span>
        {newAction && <Button variant="ghost" size="md" icon="Plus" onClick={newAction.onClick} className="fm-new">New form</Button>}
      </div>
      <ul className="fm-list">
        {state.forms.map(f => {
          const st = formStatusOf(f);
          const id = String(f.id || f._id);
          return (
            <li key={id}>
              <ListRow data-form-row={id} className="fm-row" leading={<IconTile icon={f.mode === 'change' ? 'Pencil01' : 'ClipboardCheck'} tone="neutral" size="sm" glow={false} />}
                title={f.title || 'Untitled form'} subtitle={formLine(f)} meta={<Pill tone={st.tone} label={st.label} size="sm" icon={false} />}
                onClick={() => openForm(f)} aria-label={`${f.title || 'Untitled form'}, ${st.label}`} />
            </li>
          );
        })}
      </ul>
      {state.error && <p className="fm-stale" role="status">The list may be out of date. <Button variant="ghost" size="sm" onClick={load}>Retry</Button></p>}
    </div>
  );
  return (
    <div className="fm-section" data-forms="section">
      {!readOnly && <AskField leadId={leadId} onAsked={() => { loadResp(); load(); }} className="fm-ask" />}
      <RequestOpenCard lead={lead} />
      <ListRow data-forms="responses-row" className="fm-responses" leading={<IconTile icon="Inbox01" tone="neutral" size="sm" glow={false} />}
        title={resp ? COPY.responses.row(resp.total) : COPY.responses.title} subtitle={resp && resp.fresh ? COPY.responses.rowNew(resp.fresh) : COPY.responses.rowLine}
        onClick={openResponses} aria-label={resp ? COPY.responses.rowLabel(resp.total, resp.fresh) : COPY.responses.title} />
      {body}
      <NewFormSheet open={picking} onClose={() => setPicking(false)} onPick={pick} />
      <style>{fmSectionStyles}</style>
    </div>
  );
}

const fmSectionStyles = `
  .fm-section { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .fm-enter { display: flex; flex-direction: column; gap: var(--v-space-2); animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .fm-enter { animation: none; } }
  .fm-head { display: flex; align-items: center; justify-content: space-between; gap: var(--v-space-2); min-height: var(--v-tap); }
  .fm-meta { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-variant-numeric: tabular-nums; }
  .fm-list, .fm-pick { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .fm-stale { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); flex-wrap: wrap; font-size: var(--v-text-sm); color: var(--v-text-2); }
`;
