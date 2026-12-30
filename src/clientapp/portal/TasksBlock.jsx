import { useState } from 'react';
import { Button, Card, Pill } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { usePortal } from './parts';
import { MyTasks } from './Tasks';
import { listTasks } from './blockRule';

/* The tasks block of a page Rob built, in a file of its own (pieces.js): All businesses has none, so its Home does not wait for the
 * list and the checkbox it is made of. */
const C = COPY.clientApp.portal;
const T = COPY.clientApp.tasks;
const B = COPY.clientApp.built;
const STATE_PILL = { next: ['Up next', 'neutral'], progress: ['In progress', 'progress'], done: ['Done', 'booked'] };

/** Their own list (a real checkbox each, task_done, Undo) and what I am on, read only. A task of mine that still waits on them is the
 *  next thing or a row in Needs you, so it is not in this list too. Exported for the CRM's Portal tasks page, which draws it read
 *  only as its live mini preview, with every task in it. */
export default function TasksBlock({ b }) {
  const { data, needs, openSheet } = usePortal();
  const [leftNow, setLeftNow] = useState(null); // MyTasks' count, ticks included
  const mine = listTasks(data?.tasks?.mine, needs);
  const rob = data?.tasks?.rob || [];
  /* Empty, it keeps its Add a task (portal asks job), their one way to add on a page Rob built; Rob's preview draws it exactly the
     same (preview exact job), and the sheet's send goes to post, which saves nothing there. */
  const left = leftNow ?? mine.filter(t => !t.done).length;
  const hid = `pa-t-${b.id}`;
  const add = <div className="pa-actions"><Button size="md" variant="secondary" icon="Plus" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button></div>;
  return (
    <Card as="section" className="pa-sec" aria-labelledby={hid} data-block="tasks">
      {(mine.length > 0 || !rob.length) && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={hid}>{b.title || B.tasks}</h2>{mine.length > 0 && <span className="pa-row-line pa-num" aria-live="polite">{B.tasksLeft(left)}</span>}</div>
        {b.text && <p className="pa-line pa-pre">{b.text}</p>}
        {mine.length ? <MyTasks list={mine} label={b.title || B.tasks} onLeft={setLeftNow} /> : <p className="pa-line">{T.mineEmpty}</p>}
        {add}
      </>}
      {rob.length > 0 && <>
        <div className="pa-sec-head"><h2 className="pa-sec-h" id={mine.length ? undefined : hid}>{C.working}</h2></div>
        <ul className="pa-list">
          {rob.map(t => { const [word, tone] = STATE_PILL[t.state] || STATE_PILL.next; return <li key={t.id} className="pa-row pa-row--static"><span className="pa-row-text"><span className="pa-row-title">{t.text}</span>{t.addedBy === 'client' && <span className="pa-row-line">{T.youAdded}</span>}</span><Pill tone={tone}>{word}</Pill></li>; })}
        </ul>
        {!mine.length && add}
      </>}
    </Card>
  );
}
