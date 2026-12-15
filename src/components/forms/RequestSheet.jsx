import { useEffect, useRef, useState } from 'react';
import { Sheet, Button, Pill, Textarea } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { relativeTime } from '../../shared/dates';
import { STATUS_BUTTONS, REQUEST_TONE, statusOfRequest, statusLabel, priorityLabel, requestTitleOf, rowMeta, askName, askLabel, isImageUrl, fileName } from '../../lib/formRequests';

/* Custom forms, the request sheet (docs/FORMS-CONTRACT.md): what they wrote (the text, the page, the priority), the files they
 * sent (an image as a thumbnail, anything else a link, every one through safeHref), Rob's question and their answer, and the
 * four statuses. New, Working on it and Done apply on the tap; Need more info opens the Ask box and goes out with the question
 * (the server pushes the client once, with no text). The screen owns every write (onStatus); this sheet only asks for one.
 * Props: { request, lead, forClient, open, onClose, onStatus(status, question) => Promise<boolean>, busy } */
export default function RequestSheet({ request, lead = null, forClient = false, open, onClose, onStatus, busy = '' }) {
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState('');
  const rid = request?.id || '';
  /* A new request, a fresh sheet: the Ask box closed and empty. */
  useEffect(() => { setAsking(false); setQuestion(''); }, [rid]);
  /* A write disables the status buttons and Ask closes its box, so focus would fall to the page and Escape (the sheet's focus
     trap) would stop closing the sheet: once the write is done, focus comes back to the status now pressed. */
  const statusRef = useRef(null);
  useEffect(() => {
    if (!open || busy || asking) return;
    const el = document.activeElement;
    if (el && el !== document.body && document.contains(el)) return;
    const g = statusRef.current;
    (g?.querySelector('[aria-pressed="true"]') || g?.querySelector('button'))?.focus();
  }, [open, busy, asking, request?.status]);
  if (!request) return <Sheet open={false} onClose={onClose} label="Request" />;
  const st = statusOfRequest(request);
  const name = askName(request, lead);
  const files = (Array.isArray(request.files) ? request.files : []).map(safeHref).filter(Boolean);
  const images = files.filter(isImageUrl);
  const others = files.filter(f => !isImageUrl(f));
  const text = String(request.text || '').trim();
  const q = String(request.question || '').trim();
  const a = String(request.answer || '').trim();
  const pick = async (id) => {
    if (id === 'need_info') { setAsking(true); return; }
    if (id === st) return;
    setAsking(false);
    await onStatus(id);
  };
  const ask = async () => {
    const t = question.trim();
    if (!t) return;
    if (await onStatus('need_info', t)) { setQuestion(''); setAsking(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={requestTitleOf(request)} description={rowMeta(request, { forClient })} width={460}>
      <div className="rqs" data-forms="request-sheet" data-request-open={request.id}>
        <section className="rqs-sec" aria-label="What they wrote">
          <div className="rqs-facts">
            <Pill tone={REQUEST_TONE[st]} label={statusLabel(request)} size="sm" icon={false} />
            <span className="rqs-fact"><span className="rqs-k">Priority</span> {priorityLabel(request)}</span>
            {request.page && <span className="rqs-fact"><span className="rqs-k">Page</span> {request.page}</span>}
            {(request.createdAt || request.submittedAt) && <span className="rqs-fact rqs-when">Sent {relativeTime(request.createdAt || request.submittedAt)}</span>}
          </div>
          {text ? <p className="rqs-text">{text}</p> : <p className="rqs-text rqs-text--none">They did not add more than the title.</p>}
        </section>
        {files.length > 0 && (
          <section className="rqs-sec" aria-label="Files they sent">
            <h3 className="rqs-h">Files</h3>
            {images.length > 0 && (
              <ul className="rqs-thumbs">
                {images.map((f, i) => (
                  <li key={f}><a href={f} target="_blank" rel="noopener noreferrer" className="rqs-thumb" aria-label={`Open picture ${i + 1} of ${images.length}, ${fileName(f)}`}>
                    <img src={f} alt="" width={88} height={88} loading="lazy" decoding="async" />
                  </a></li>
                ))}
              </ul>
            )}
            {others.length > 0 && (
              <ul className="rqs-links">
                {others.map(f => <li key={f}><a href={f} target="_blank" rel="noopener noreferrer" className="rqs-link lay-truncate">{fileName(f)}</a></li>)}
              </ul>
            )}
          </section>
        )}
        {q && (
          <section className="rqs-sec rqs-thread" aria-label="Your question">
            <div className="rqs-msg rqs-msg--rob"><span className="rqs-k">You asked</span><p>{q}</p></div>
            {a
              ? <div className="rqs-msg rqs-msg--them"><span className="rqs-k">{name} answered</span><p>{a}</p></div>
              : <p className="rqs-wait">{name} has not answered yet.</p>}
          </section>
        )}
        <section className="rqs-sec" aria-label="Status">
          <h3 className="rqs-h" id={`rqs-st-${request.id}`}>Status</h3>
          <div className="rqs-status" ref={statusRef} role="group" aria-labelledby={`rqs-st-${request.id}`}>
            {STATUS_BUTTONS.map(b => (
              <Button key={b.id} variant={(asking ? b.id === 'need_info' : b.id === st) ? 'primary' : 'secondary'} aria-pressed={b.id === st} onClick={() => pick(b.id)}
                loading={busy === b.id} disabled={!!busy} className="rqs-st">{b.label}</Button>
            ))}
          </div>
          {asking && (
            <div className="rqs-ask">
              <Textarea label={`Your question for ${name}`} rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={600}
                hint="They get a push with no text and answer it in their app." data-autofocus />
              <div className="rqs-ask-row">
                <Button variant="ghost" onClick={() => { setAsking(false); setQuestion(''); }} disabled={!!busy}>Cancel</Button>
                <Button icon="MessageQuestionCircle" onClick={ask} disabled={!question.trim() || !!busy} loading={busy === 'need_info'}>{askLabel(name)}</Button>
              </div>
            </div>
          )}
        </section>
      </div>
      <style>{rqsStyles}</style>
    </Sheet>
  );
}

const rqsStyles = `
  .rqs { display: flex; flex-direction: column; gap: var(--v-space-5); min-width: 0; }
  .rqs-sec { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .rqs-h { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .rqs-facts { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2) var(--v-space-3); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .rqs-k { color: var(--v-text-3); }
  .rqs-when { color: var(--v-text-3); }
  .rqs-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--v-text-md); line-height: var(--v-lh-md); color: var(--v-text); }
  .rqs-text--none { color: var(--v-text-3); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .rqs-thumbs { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .rqs-thumb { display: block; width: 88px; height: 88px; border-radius: var(--v-radius-md); overflow: hidden; border: 1px solid var(--v-border); background: var(--v-surface-2); }
  .rqs-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .rqs-thumb:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .rqs-links { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .rqs-link { display: flex; align-items: center; min-height: var(--v-tap); color: var(--v-text); text-decoration: underline; text-underline-offset: 2px; overflow-wrap: anywhere; }
  .rqs-thread { gap: var(--v-space-3); }
  .rqs-msg { display: flex; flex-direction: column; gap: var(--v-space-1); padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .rqs-msg p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--v-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .rqs-msg .rqs-k { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); }
  .rqs-msg--them { border-left: 3px solid var(--v-status-callback-solid); }
  .rqs-wait { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .rqs-status { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-2); }
  .rqs-st { width: 100%; min-height: var(--v-tap); }
  .rqs-ask { display: flex; flex-direction: column; gap: var(--v-space-2); padding-top: var(--v-space-2); }
  .rqs-ask-row { display: flex; justify-content: flex-end; gap: var(--v-space-2); flex-wrap: wrap; }
`;
