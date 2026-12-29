import { useState } from 'react';
import { Button, ErrorState } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { needWords, newYorkDay } from '../../../shared/portalNeeds';
import { safeHref } from '../../../lib/safeUrl';
import { smsLink, mailLink } from '../../../lib/portalApp';
import { memo } from '../../memory';
import { usePortal, Skel } from '../parts';
import { useTasksRead } from '../Tasks';
import { PartFailed } from '../NextThing';
import DoneScreen from '../DoneScreen';
import { Gone } from './Gone';

/* One task from me (/task/<id>, over Home; SPEC section 5): what it is and its day, Open the link when it has one, else Message Rob about
 * this (and how photos and files go), and I did this, which is the filled one once they have written. The tick shows at once with Undo, and comes back with a message when it did not go through. What it is for is
 * not here: my note on a task is mine alone and never leaves the server (decision 74). */
const C = COPY.clientApp.now;
const T = COPY.clientApp.tasks;
const P = COPY.clientApp.portal;

export default function Task({ id }) {
  const { byId, needs, client, post, toast, reload, openSheet, readOnly } = usePortal();
  const { status, tasks } = useTasksRead();
  const [did, setDid] = useState(null); // the task as it was when they ticked it
  const [told, setTold] = useState(() => memo('told').has(id)); // they wrote to me about it on this visit
  const [undone, setUndone] = useState(null); // the same task after Undo, until the next read has it back
  const row = (tasks?.mine || []).find(t => String(t.itemId) === id);
  const item = (needs || []).find(n => n.kind === 'task' && String(n.itemId) === id) || (row && !row.done ? { kind: 'task', label: row.text, due: row.due, listId: row.listId, itemId: row.itemId, owner: row.owner } : undone);

  const send = async (t, done) => {
    const r = await post({ action: 'task_done', listId: t.listId, itemId: t.itemId, done });
    if (r.ok) { reload(); return true; }
    if (!r.preview && r.status !== 401) toast.error(r.status === 429 ? C.tooManyTicks : C.failed);
    return false;
  };
  const undo = async (t) => { setUndone(t); setDid(null); if (!(await send(t, false))) { setUndone(null); setDid(t); } };
  const tick = async () => {
    const t = item;
    if (readOnly) { send(t, true); return; } // Rob's preview: the toast, and the task stays as it is
    setDid(t);
    if (await send(t, true)) toast.undo(P.tickedUndo(t.label), () => undo(t));
    else setDid(null);
  };

  if (did) return <DoneScreen title={C.gotIt(String(client?.firstName || '').trim())} line={C.takeIt} ask={false} fresh />;
  if (!item) {
    if (status === 'loading') return <Skel only={1} />;
    if (status === 'failed') return <ErrorState title={T.failed} description={T.failedLine} onRetry={reload} className="pa-error" />;
    if (row) return <Gone line={C.taskDone} />;
    return needs === null ? <PartFailed /> : <Gone line={C.noTask} />;
  }
  const w = needWords({ ...item, kind: 'task' }, { todayKey: newYorkDay(Date.now()) });
  const href = safeHref(item.href);
  const note = href ? '' : told ? C.sentTick : smsLink(byId.contact?.sms) || mailLink(byId.contact?.mailto) ? C.sendHere : ''; // the sheet has Text me and Email me, which take a picture
  const who = item.owner && item.owner !== client?.firstName ? item.owner : ''; // their own name says nothing to them
  return (
    <div className="pa-stack" data-page="task" data-task={id}>
      <div className="ap-h"><h2 className="big-t">{w.title}</h2>{(w.line || who) && <p className={`lead${w.late ? ' is-late' : ''}`}>{[who, w.line].filter(Boolean).join(' · ')}</p>}{note && <p className="pa-line" data-send-files="true">{note}</p>}</div>
      <div className="stackb">
        {href ? <Button size="lg" full href={href} target="_blank" rel="noreferrer" icon="LinkExternal01" data-action="open-link">{C.openLink}</Button>
          : <Button size="lg" full variant={told ? 'secondary' : 'primary'} icon="MessageCircle01" onClick={() => openSheet('message', { text: C.about(w.title), task: true, onSent: () => { memo('told').set(id, true); setTold(true); } })} data-action="message-about">{C.messageAbout}</Button>}
        <Button size="lg" full variant={told ? 'primary' : 'secondary'} onClick={tick} data-action="did-this">{C.didThis}</Button>
      </div>
    </div>
  );
}
