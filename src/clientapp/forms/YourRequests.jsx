import { useState } from 'react';
import { Card, Button, Textarea, Pill, ErrorState, Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { FORM_CAPS } from '../../shared/formFields';
import { usePortal, RowLink } from '../portal/parts';
import { FoldCard, FoldRow, QuietLink, shortDay } from '../portal/pageParts';
import { useFormsList, failLine, forgetFormsList } from './formsData';
import { formStyles } from './forms.styles';
import '../icons';

/* What they asked me for, and what they already sent (custom forms job; portal next, SPEC 6). Three cards, on Project and, where I
 * built the page myself, on Needs you:
 *   YourRequests      every change sent through a form, then the site changes they asked for and the work they sent back, the ones
 *                     waiting on them first. One in Need more info shows my question and a box, sent through the door's form_reply
 *                     exactly as before.
 *   ThingsYouApproved closed: what they said yes to, whatever its age (approvalsDone).
 *   YourAnswers       closed: the forms they sent, each opening its own screen, where Send changes is.
 * All three take `list`, the one useFormsList() of the screen, so form_get goes out once; without it each reads for itself.
 * Nothing renders while the first read is out, or when there is nothing to show. */
const P = COPY.clientApp.pages;
const TONE = { new: 'new', working: 'progress', need_info: 'callback', done: 'booked' };
const RANK = { need_info: 0, new: 1, working: 1, done: 2 };
const SHOW_DONE = 5;
const SENT_BACK_FRESH = 14 * 864e5; // work they sent back stays with the open ones this long, then goes under the done ones

/** The card, with the screen's own list when it was handed one, else its own read. */
const withList = (View) => {
  const Read = (props) => <View {...props} list={useFormsList()} />;
  return (props) => (props.list ? <View {...props} /> : <Read {...props} />);
};

function useReply(q) {
  const { post, toast } = usePortal();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (onDone) => {
    const t = text.trim();
    if (!t) { setError(P.answerFirst); return; }
    setBusy(true); setError('');
    const r = await post({ action: 'form_reply', responseId: q.responseId, requestId: q.id, text: t.slice(0, FORM_CAPS.answer) });
    setBusy(false);
    if (r.preview) return; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { forgetFormsList(); toast.success(P.answered); setText(''); onDone(); return; }
    if (r.status === 400) { toast.info(P.answeredGone); onDone(); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  return { text, setText, busy, error, setError, send };
}

function Request({ q, onChanged, primary }) {
  const reply = useReply(q);
  const waiting = q.status === 'need_info';
  return (
    <li className={`fm-req-row${waiting ? ' is-waiting' : ''}`} data-request={q.id} data-status={q.status} data-kind={q.kind}>
      <div className="fm-req-top">
        <span className="pa-row-text">
          <span className="pa-row-title">{q.title}</span>
          {q.line && <span className="pa-row-line">{q.line}</span>}
        </span>
        {q.pill && <Pill tone={TONE[q.status] || 'neutral'} label={q.pill} size="sm" icon={false} className="fm-req-status" />}
      </div>
      {waiting && q.question && <p className="fm-asked"><span className="fm-asked-who">{P.asked}</span> {q.question}</p>}
      {!waiting && q.answer && <p className="pa-row-line fm-said">{P.said(q.answer)}</p>}
      {waiting && (
        <form className="fm-reply" onSubmit={(e) => { e.preventDefault(); reply.send(onChanged); }}>
          <Textarea label={P.answer} rows={2} maxLength={FORM_CAPS.answer} value={reply.text} error={reply.error || undefined}
            onChange={(e) => { reply.setText(e.target.value.slice(0, FORM_CAPS.answer)); if (reply.error) reply.setError(''); }} />
          <Button type="submit" icon="Send01" full variant={primary ? 'primary' : 'secondary'} loading={reply.busy} disabled={!reply.text.trim()} className="fm-reply-send">{P.sendAnswer}</Button>
        </form>
      )}
    </li>
  );
}

const stampOf = (v) => Date.parse(v || '') || 0;
const join = (...parts) => parts.filter(Boolean).reduce((a, b) => `${a}${/[.?!]$/.test(a) ? '' : ','} ${b}`);
/* A change asked for on their site is kept twice, as a line on their record and as a request of mine (portalChangeRow names it so).
 * It is one thing to them: my request stands, since only it can carry a question, in the site change's own words. */
const SITE_ASK = 'Ask for a change';
/** Every row of Your requests in one shape, in reading order: { open, done }. */
export function requestRows({ requests = [], siteChanges = [], approvals = [], now = Date.now() } = {}) {
  const asked = new Set(requests.filter(q => q.formTitle === SITE_ASK).map(q => String(q.title).trim()));
  const rows = [
    ...requests.map(q => ({ ...q, kind: 'form', line: q.formTitle === SITE_ASK ? P.siteAsk(shortDay(q.createdAt), !!q.files?.length) : [q.page, q.formTitle, shortDay(q.createdAt)].filter(Boolean).join(', '), pill: P.reqStatus[q.status] || P.reqStatus.new, sort: stampOf(q.updatedAt || q.createdAt) })),
    ...siteChanges.filter(s => !asked.has(String(s.text).trim())).map(s => ({ id: s.id, kind: 'site', title: s.text, status: s.done ? 'done' : 'new', line: P.siteAsk(shortDay(s.at), !!s.image), pill: s.done ? P.reqStatus.done : P.siteOpen, sort: stampOf(s.at) })),
    ...approvals.map(a => ({ a, fresh: now - stampOf(a.at) < SENT_BACK_FRESH })).map(({ a, fresh }) => ({ id: a.id, kind: 'approval', title: a.label, status: fresh ? 'working' : 'done', line: join(P.sentBack(a.said), shortDay(a.at)), pill: fresh ? P.reqStatus.new : '', sort: stampOf(a.at) })),
  ].sort((a, b) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1) || b.sort - a.sort);
  return { open: rows.filter(q => q.status !== 'done'), done: rows.filter(q => q.status === 'done') };
}

/** Your requests. `primary` false when the screen already has its one filled button. */
const YourRequests = withList(function Requests({ list, primary = true }) {
  const { byId, data } = usePortal();
  const { status, requests, retry, refresh } = list;
  const [all, setAll] = useState(false);
  const rows = requestRows({ requests: status === 'ready' ? requests : [], siteChanges: byId.site_changes?.recent || [], approvals: (data?.approvalsDone || []).filter(a => a.status === 'changes') });
  const shown = all ? [...rows.open, ...rows.done] : [...rows.open, ...rows.done.slice(0, SHOW_DONE)];
  if (!shown.length && status !== 'failed') return null;
  const waiting = rows.open.filter(q => q.status === 'need_info');
  return (
    <Card as="section" className="pa-sec pa-pg fm-reqs" data-forms="your-requests" data-state={status} aria-labelledby="fm-reqs-h">
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id="fm-reqs-h">{P.requests}</h2>
      </div>
      {status === 'failed' && <ErrorState title={P.requestsFailed} description={COPY.clientApp.portal.failedLine} onRetry={retry} className="fm-home-error" />}
      {shown.length > 0 && <ul className="pa-list">{shown.map(q => <Request key={`${q.kind}-${q.responseId || ''}-${q.id}`} q={q} onChanged={refresh} primary={primary && q === waiting[0]} />)}</ul>}
      {!all && rows.done.length > SHOW_DONE && <QuietLink className="fm-more" onClick={() => setAll(true)}>{P.moreDone(rows.done.length - SHOW_DONE)}</QuietLink>}
      <style>{formStyles}</style>
    </Card>
  );
});
export default YourRequests;

/** Things you approved, closed: what they said yes to and the day they did, newest first. */
export function ThingsYouApproved() {
  const { data } = usePortal();
  const items = (data?.approvalsDone || []).filter(a => a.status === 'approved');
  if (!items.length) return null;
  return (
    <FoldCard label={P.approved} className="pa-pg" data-section="approved">
      <FoldRow title={P.approved} count={items.length}>
        <ul className="pa-list pa-infold">
          {items.map(a => (
            <li key={a.id} className="pa-row pa-row--static" data-approved={a.id}>
              <span className="pa-ftile is-ok" aria-hidden="true"><Icon icon="CheckCircle" size={18} /></span>
              <span className="pa-row-text"><span className="pa-row-title">{a.label}</span><span className="pa-row-line">{P.approvedOn(shortDay(a.at))}</span></span>
            </li>
          ))}
        </ul>
      </FoldRow>
    </FoldCard>
  );
}

/** The rows of Your answers: every form they sent once, whatever they do with it next. A second set they began and left says how far
 *  it is: the list on Home only holds forms never sent, so this row is their way back to it. */
export const answerRows = (forms = []) => forms.filter(f => f.kind !== 'ask' && f.status === 'answered')
  .map(f => ({ id: f.id, title: f.title, line: f.state === 'sent' ? P.lookOver : f.hasDraft ? P.halfDone(f.answered, f.total) : P.sendMore }));

/** Your answers, closed: the forms they sent. A row opens the form's own screen: their answers, and Send changes or another one. */
export const YourAnswers = withList(function Answers({ list }) {
  const { go } = usePortal();
  const forms = answerRows(list.status === 'ready' ? list.forms : []);
  if (!forms.length) return null;
  return (
    <FoldCard label={P.answers} className="pa-pg" data-section="answers">
      <FoldRow title={P.answers} count={forms.length}>
        <ul className="pa-list pa-infold">
          {forms.map(f => (
            <li key={f.id}><RowLink className="pa-trow" icon="ClipboardCheck" title={f.title} line={f.line} onClick={() => go(`/forms/${f.id}`)} trailing={<Icon icon="ChevronRight" size={18} className="pa-chev" />} /></li>
          ))}
        </ul>
      </FoldRow>
    </FoldCard>
  );
});
