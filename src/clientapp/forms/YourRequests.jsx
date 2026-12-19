import { useState } from 'react';
import { Card, Button, Textarea, Pill, ErrorState } from '../../ui';
import { FORM_CAPS, REQUEST_STATUS_LABEL } from '../../shared/formFields';
import { shortDate } from '../../lib/portalApp';
import { usePortal } from '../portal/parts';
import { useFormsList, failLine, forgetFormsList } from './formsData';
import { formStyles } from './forms.styles';

/* Custom forms, Your requests at the top of the Project tab (custom forms job, subagent C; docs/FORMS-CONTRACT.md): every change
 * they sent through a form, newest first, the ones waiting on them on top. Each shows its title, its page and its status
 * (REQUEST_STATUS_LABEL); one in Need more info shows "Rob asked: {question}" and a reply box, sent through the door's
 * form_reply, which moves it to Working on it. Nothing renders while it loads or when there is no request. */
const TONE = { new: 'new', working: 'progress', need_info: 'callback', done: 'booked' };
const RANK = { need_info: 0, new: 1, working: 1, done: 2 };
const SHOW_DONE = 5;

function useReply(q) {
  const { post, toast } = usePortal();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (onDone) => {
    const t = text.trim();
    if (!t) { setError('Write your answer first.'); return; }
    setBusy(true); setError('');
    const r = await post({ action: 'form_reply', responseId: q.responseId, requestId: q.id, text: t.slice(0, FORM_CAPS.answer) });
    setBusy(false);
    if (r.preview) return; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { forgetFormsList(); toast.success(r.data?.line || 'Thanks. I will pick it up from here.'); setText(''); onDone(); return; }
    if (r.status === 400) { toast.info('That one is not waiting on you any more.'); onDone(); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  return { text, setText, busy, error, setError, send };
}

function Request({ q, onChanged }) {
  const reply = useReply(q);
  const waiting = q.status === 'need_info';
  const line = [q.page, q.formTitle, shortDate(q.createdAt)].filter(Boolean).join(', ');
  return (
    <li className={`fm-req-row${waiting ? ' is-waiting' : ''}`} data-request={q.id} data-status={q.status}>
      <div className="fm-req-top">
        <span className="pa-row-text">
          <span className="pa-row-title">{q.title}</span>
          {line && <span className="pa-row-line">{line}</span>}
        </span>
        <Pill tone={TONE[q.status] || 'neutral'} label={REQUEST_STATUS_LABEL[q.status] || 'New'} size="sm" icon={false} className="fm-req-status" />
      </div>
      {waiting && q.question && <p className="fm-asked"><span className="fm-asked-who">Rob asked:</span> {q.question}</p>}
      {!waiting && q.answer && <p className="pa-row-line fm-said">You said: {q.answer}</p>}
      {waiting && (
        <form className="fm-reply" onSubmit={(e) => { e.preventDefault(); reply.send(onChanged); }}>
          <Textarea label="Your answer" rows={3} maxLength={FORM_CAPS.answer} value={reply.text} error={reply.error || undefined}
            onChange={(e) => { reply.setText(e.target.value.slice(0, FORM_CAPS.answer)); if (reply.error) reply.setError(''); }} />
          <Button type="submit" icon="Send01" loading={reply.busy} className="fm-reply-send">Send my answer</Button>
        </form>
      )}
    </li>
  );
}

export default function YourRequests() {
  const { status, requests, retry, refresh } = useFormsList();
  const [all, setAll] = useState(false);
  if (status === 'failed') {
    return (
      <Card as="section" className="pa-sec fm-reqs" data-forms="your-requests" data-state="failed" aria-label="Your requests">
        <ErrorState title="I could not load your requests." description="Try again in a moment." onRetry={retry} className="fm-home-error" />
        <style>{formStyles}</style>
      </Card>
    );
  }
  if (status !== 'ready' || !requests.length) return null;
  const sorted = requests.slice().sort((a, b) => (RANK[a.status] ?? 1) - (RANK[b.status] ?? 1) || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  const open = sorted.filter(q => q.status !== 'done');
  const done = sorted.filter(q => q.status === 'done');
  const shown = all ? sorted : [...open, ...done.slice(0, SHOW_DONE)];
  const waiting = open.filter(q => q.status === 'need_info').length;
  return (
    <Card as="section" className="pa-sec fm-reqs" data-forms="your-requests" aria-labelledby="fm-reqs-h">
      <div className="pa-sec-head">
        <h2 className="pa-sec-h" id="fm-reqs-h">Your requests</h2>
        {waiting > 0 && <span className="pa-count" aria-label={`${waiting} waiting on you`}>{waiting}</span>}
      </div>
      <ul className="pa-list">{shown.map(q => <Request key={`${q.responseId}-${q.id}`} q={q} onChanged={refresh} />)}</ul>
      {!all && done.length > SHOW_DONE && <Button variant="ghost" onClick={() => setAll(true)} className="fm-more">Show {done.length - SHOW_DONE} more done</Button>}
      <style>{formStyles}</style>
    </Card>
  );
}
