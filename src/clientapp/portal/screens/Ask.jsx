import { useState } from 'react';
import { Button, ErrorState, Textarea } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { FORM_CAPS } from '../../../shared/formFields';
import { usePortal, ScreenSkeleton } from '../parts';
import { useFormsList, dueOf } from '../../forms/formsData';
import { formStyles } from '../../forms/forms.styles';
import { useAsk, AskChip } from '../AskCard';
import ScreenBar from '../ScreenBar';
import DoneScreen from '../DoneScreen';
import Tip from '../Tip';
import { Gone } from './Gone';

/* One question from Rob (/ask/<24 hex>, over the page they were on; docs/PORTAL-NEXT-DECISIONS.md, decision 24): the question as the
 * screen's heading, one box that saves as they type, Send to Rob in the frame's bar, then the Done screen. An ask that is not there
 * any more (answered on another phone, or taken back) says so in one line. */
const IF = COPY.clientApp.inlineForm;
const A = COPY.clientApp.asks;
const B = COPY.clientApp.built;

export default function Ask({ id }) {
  const { client, go } = usePortal();
  const list = useFormsList();
  const [done, setDone] = useState(null); // the door's line, once it is in: the ask is gone from the list by then
  if (done !== null) return <DoneScreen title={B.thanks(client?.firstName)} line={done} icon="Check" onHome={() => go('/', { replace: true })} />;
  if (list.status === 'loading') return <ScreenSkeleton blocks={1} />;
  if (list.status === 'failed') return <ErrorState title={IF.failed} description={IF.failedLine} onRetry={list.retry} className="pa-error" />;
  const f = list.forms.find(x => x.kind === 'ask' && String(x.id) === id);
  return f ? <One f={f} onSent={(r) => setDone(String(r.data?.line || B.askSentLine))} /> : <Gone />;
}

function One({ f, onSent }) {
  const ask = useAsk(f, onSent);
  const due = dueOf(f.dueAt);
  return (
    <div className="pa-stack fm-askpage" data-forms="ask" data-form-id={f.id} data-state={ask.sent ? 'sent' : 'open'}>
      <h2 className="fm-askpage-q pa-pre" id="fm-askpage-q">{f.question || f.title}</h2>
      {due && <p className={`pa-line${due.tone === 'danger' ? ' is-late' : ''}`} data-forms="ask-due">{due.label}</p>}
      <Tip id={`ask-${f.id}`} kind="ask" />
      <div className="fm-q">
        <Textarea label={A.answerLabel} rows={6} maxLength={FORM_CAPS.long} value={ask.text} onChange={(e) => ask.setText(e.target.value)} aria-describedby="fm-askpage-q" />
        <AskChip status={ask.save} />
      </div>
      <ScreenBar label={A.send}><Button size="lg" icon="Send01" loading={ask.busy} disabled={!ask.ready} onClick={ask.send} data-forms="send">{A.send}</Button></ScreenBar>
      <style>{formStyles}</style>
    </div>
  );
}
