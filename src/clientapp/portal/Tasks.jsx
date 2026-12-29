import { useEffect, useRef, useState } from 'react';
import { Button, Card, Icon, ErrorState, SkeletonBlock, SkeletonText } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { dayWords, ownTasks } from '../../lib/portalApp';
import { newYorkDay } from '../../shared/portalNeeds';
import { usePortal } from './parts';
import { formStyles } from '../forms/forms.styles';
import { PRACTICE, WORDS as TOUR } from '../tour/practice';
import { PracticeTag } from '../tour/Tour';

/* Their tasks (portal next, docs/PORTAL-NEXT-DECISIONS.md decision 22): two cards under the list on Needs you, and the pieces a tasks
 * block of Rob's shares.
 *   Your tasks              what they wrote, and what I gave them that they already ticked (one that still waits is in the list above):
 *                           a real checkbox each, task_done, a 26px box in a 44px target. A tick shows at once with Undo, and takes
 *                           itself back with a message when it did not go through
 *   What I'm working on     what I shared and what they gave me, read only: a filled circle when done, You added this
 *   Add a task              the Add a task sheet (sheets.jsx, kind 'task')
 * During the walkthrough's own step the task they practise on is the first row, with its tag: its tick is answered in the browser, it
 * has no Undo, and it is in no count.
 * Rob's preview draws every control as for them; a tick or an add there only shows the preview toast and the box goes back.
 * The list is its own read, GET <door>?view=tasks (decision 11 of portal asks), which PortalApp merges into the context's data; it
 * reads again when the portal reloads (after an add, and on leaving here after a tick). */
const T = COPY.clientApp.tasks;
const P = COPY.clientApp.portal;
const N = COPY.clientApp.now;

const listOf = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const shape = (t) => ({ mine: listOf(t?.mine), rob: listOf(t?.rob), showRob: t?.showRob !== false });

/** Her tasks from the portal context (PortalApp merges the door's ?view=tasks read into `data.tasks`; a layout's read carries
 *  them already): { status: 'loading' | 'ready' | 'failed' | 'off', tasks }. 'off' is the Main portal, which has no list of its
 *  own; 'failed' only when PortalApp says its tasks read failed (`tasksState`). */
export function useTasksRead() {
  const ctx = usePortal();
  const data = ctx?.data; const ask = ctx?.askTasks;
  useEffect(() => { ask?.(); }, [ask]);
  if (!ctx || !data || data.account) return { status: 'off', tasks: null };
  if (data.tasks && typeof data.tasks === 'object') return { status: 'ready', tasks: shape(data.tasks) };
  return { status: ctx.tasksState === 'failed' ? 'failed' : 'loading', tasks: null };
}

/** "Due Wed, Dec 30", or "Was due Tue, Dec 22" once the day is behind them. */
const dueText = (d) => { const day = dayWords(d); return day ? `${String(d).slice(0, 10) < newYorkDay(Date.now()) ? 'Was due' : 'Due'} ${day}` : ''; };

/** Her tasks as real checkboxes (the tasks block and this screen share it): a tick is task_done, ahead of the next read, with Undo. */
export function MyTasks({ list, label, onTicked, onLeft }) {
  const { post, toast } = usePortal();
  const [flip, setFlip] = useState({}); // itemId -> done, ahead of the next read
  const mine = list.map(t => ({ ...t, done: flip[t.itemId] ?? !!t.done }));
  /* The "n left" beside the heading counts the boxes as she sees them, ticks included, not the last read. */
  const left = mine.filter(t => !t.done && !t.practice).length;
  useEffect(() => { onLeft?.(left); }, [left, onLeft]);
  const send = async (t, done) => {
    setFlip(f => ({ ...f, [t.itemId]: done }));
    const r = await post({ action: 'task_done', listId: t.listId, itemId: t.itemId, done });
    if (r.practice) return false; // ticked, and nothing to undo or to read again
    if (r.preview) { setFlip(f => ({ ...f, [t.itemId]: !done })); return false; } // Rob's preview: the toast, the box back, no Undo
    if (!r.ok) { setFlip(f => ({ ...f, [t.itemId]: !done })); toast.error(r.status === 429 ? 'That is a lot of ticks. Give it a minute.' : 'That did not go through. Try again.'); return false; }
    onTicked?.();
    return true;
  };
  const tick = async (t) => {
    const done = !t.done;
    if (await send(t, done)) toast.undo(done ? P.tickedUndo(t.text) : P.untickedUndo(t.text), () => { send(t, !done); });
  };
  return (
    <ul className="pa-list" aria-label={label}>
      {mine.map(t => (
        <li key={`${t.listId}-${t.itemId}`} className={`pa-task${t.done ? ' is-done' : ''}`} data-task={t.itemId}>
          <button type="button" role="checkbox" aria-checked={t.done} className="pa-task-hit" onClick={() => tick(t)} aria-label={t.text} title={t.done ? 'Mark not done' : 'Mark done'}><span className="pa-task-box" aria-hidden="true">{t.done && <Icon icon="Check" size="var(--v-icon-sm)" />}</span></button>
          <span className="pa-row-text"><span className="pa-row-title">{t.text}</span>{(t.owner || t.due) && <span className="pa-row-line">{[t.owner, t.done ? '' : dueText(t.due)].filter(Boolean).join(' \u00b7 ')}</span>}</span>
          {t.practice && <PracticeTag />}
        </li>
      ))}
    </ul>
  );
}

/** What I am on, read only: a circle (filled when done), the task, where it stands, and You added this on the ones she gave me. */
export function RobTasks({ list }) {
  return (
    <ul className="pa-list" aria-label={N.workingOn}>
      {list.map(t => (
        <li key={t.id} className={`tk-rob${t.state === 'done' ? ' is-done' : ''}`} data-state={t.state}>
          <span className="tk-dot" aria-hidden="true" />
          <span className="pa-row-text">
            <span className="pa-row-title">{t.text}</span>
            <span className="pa-row-line">{[T.states[t.state] || T.states.next, t.addedBy === 'client' ? T.youAdded : ''].filter(Boolean).join(' \u00b7 ')}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Your tasks and What I'm working on, under the list on Needs you. Not on All businesses, whose tasks live in each business. */
export default function TaskCards() {
  const { needs, openSheet, reload, tour } = usePortal();
  const { status, tasks } = useTasksRead();
  /* A tick changes what Home counts: the portal reads again as they leave, not on every tick. */
  const ticked = useRef(false);
  const [leftNow, setLeftNow] = useState(null);
  const again = useRef(reload); again.current = reload;
  useEffect(() => () => { if (ticked.current) again.current(); }, []);
  if (status === 'off') return null;
  if (status === 'loading') return <Card className="pa-sec" aria-busy="true" role="status" aria-label={N.yourTasks}><SkeletonBlock width="40%" height={24} /><SkeletonText lines={2} /><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></Card>;
  if (status === 'failed' || !tasks) return <Card className="pa-sec" data-portal="my-tasks" data-state="failed"><ErrorState title={T.failed} description={T.failedLine} onRetry={reload} className="pa-error" /></Card>;
  const own = ownTasks(tasks.mine, needs);
  const left = leftNow ?? own.filter(t => !t.done).length;
  const play = tour?.task;
  const mine = play ? [{ itemId: PRACTICE.task, listId: 'practice', text: play.text, done: play.done, owner: play.who === 'rob' ? TOUR.taskFor : '', practice: true }, ...own] : own;
  return (
    <>
      <Card as="section" className="pa-sec" aria-labelledby="tk-mine-h" data-portal="my-tasks">
        <div className="pa-sec-head">
          <h2 className="pa-sec-h" id="tk-mine-h">{N.yourTasks}</h2>
          {own.length > 0 && (left > 0 || !play || play.done) && <span className="pa-row-line pa-num" aria-live="polite">{N.tasksLeft(left)}</span>}
        </div>
        <p className="pa-line">{mine.length ? N.ownList : T.mineEmpty}</p>
        {mine.length > 0 && <MyTasks list={mine} label={N.yourTasks} onTicked={() => { ticked.current = true; }} onLeft={setLeftNow} />}
        <Button full variant="secondary" icon="Plus" className="pa-task-add" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button>
      </Card>
      {tasks.rob.length > 0 && (
        <Card as="section" className="pa-sec" aria-labelledby="tk-rob-h" data-portal="rob-tasks">
          <div className="pa-sec-head"><h2 className="pa-sec-h" id="tk-rob-h">{N.workingOn}</h2></div>
          <RobTasks list={tasks.rob} />
        </Card>
      )}
      <style>{formStyles}</style>
    </>
  );
}
