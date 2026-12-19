import { useEffect, useRef, useState } from 'react';
import { Button, Card, Icon, EmptyState, ErrorState } from '../../ui';
import { COPY } from '../../shared/copy';
import { usePortal, ScreenSkeleton } from './parts';
import { formStyles } from '../forms/forms.styles';

/* Her tasks (portal asks job, part 4; docs/PORTAL-ASKS-DECISIONS.md C2, C3, C8): a focused sub screen of Home at /tasks.
 *   Your list        every item marked for her (client: true) as a real checkbox: task_done, a 26px box, a 44px target, Undo
 *   What Rob is on   what I shared and what she added for me, read only: a filled circle when done, You added this
 *   Add a task       the Add task sheet (sheets.jsx, kind 'task')
 * Rob's preview draws every control as for her; a tick or an add there only shows the preview toast and the box goes back.
 * The list is its own read, GET <door>?view=tasks (decision 11), which PortalApp merges into the context's data; it reads again
 * when the portal reloads (after an add, and on leaving here after a tick). Her only writes are task_done and, through the sheet,
 * task_add. */
const T = COPY.clientApp.tasks;
const P = COPY.clientApp.portal;

const listOf = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const shape = (t) => ({ mine: listOf(t?.mine), rob: listOf(t?.rob), showRob: t?.showRob !== false });

/** Her tasks from the portal context (PortalApp merges the door's ?view=tasks read into `data.tasks`; a layout's read carries
 *  them already): { status: 'loading' | 'ready' | 'failed' | 'off', tasks }. 'off' is the Main portal, which has no list of its
 *  own; 'failed' only when PortalApp says its tasks read failed (`tasksState`). */
export function useTasksRead() {
  const ctx = usePortal();
  const data = ctx?.data;
  if (!ctx || !data || data.account) return { status: 'off', tasks: null };
  if (data.tasks && typeof data.tasks === 'object') return { status: 'ready', tasks: shape(data.tasks) };
  return { status: ctx.tasksState === 'failed' ? 'failed' : 'loading', tasks: null };
}

const dueText = (d) => { if (!d) return ''; const t = new Date(`${d}T12:00:00`); return Number.isNaN(t.getTime()) ? '' : `due ${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; };

/** Her tasks as real checkboxes (the tasks block and this screen share it): a tick is task_done, ahead of the next read, with Undo. */
export function MyTasks({ list, label, onTicked, onLeft }) {
  const { post, toast } = usePortal();
  const [flip, setFlip] = useState({}); // itemId -> done, ahead of the next read
  const mine = list.map(t => ({ ...t, done: flip[t.itemId] ?? !!t.done }));
  /* The "n left" beside the heading counts the boxes as she sees them, ticks included, not the last read. */
  const left = mine.filter(t => !t.done).length;
  useEffect(() => { onLeft?.(left); }, [left, onLeft]);
  const send = async (t, done) => {
    setFlip(f => ({ ...f, [t.itemId]: done }));
    const r = await post({ action: 'task_done', listId: t.listId, itemId: t.itemId, done });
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
          <span className="pa-row-text"><span className="pa-row-title">{t.text}</span>{(t.owner || t.due) && <span className="pa-row-line">{[t.owner, t.done ? '' : dueText(t.due)].filter(Boolean).join(', ')}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

/** What I am on, read only: a circle (filled when done), the task, where it stands, and You added this on the ones she gave me. */
export function RobTasks({ list }) {
  return (
    <ul className="pa-list" aria-label={T.robHeading}>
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

export default function Tasks() {
  const { openSheet, reload } = usePortal();
  const { status, tasks } = useTasksRead();
  /* A tick changes what Home's row counts: the portal reads again as she leaves, not on every tick. */
  const ticked = useRef(false);
  const [leftNow, setLeftNow] = useState(null);
  const reloadRef = useRef(reload); reloadRef.current = reload;
  useEffect(() => () => { if (ticked.current) reloadRef.current(); }, []);
  const add = <Button size="md" variant="secondary" icon="Plus" onClick={() => openSheet('task')} data-action="task-add">{T.add}</Button>;
  let body;
  if (status === 'loading') body = <ScreenSkeleton blocks={2} />;
  else if (status === 'failed' || status === 'off' || !tasks) {
    body = <ErrorState title={T.failed} description={T.failedLine} onRetry={reload} className="pa-error" />;
  } else if (!tasks.mine.length && !tasks.rob.length) {
    body = <Card className="pa-sec"><EmptyState size="sm" icon="CheckDone01" title={T.emptyTitle} description={T.emptyLine} action={{ label: T.add, onClick: () => openSheet('task') }} /></Card>;
  } else {
    const left = leftNow ?? tasks.mine.filter(t => !t.done).length;
    body = (
      <>
        <Card as="section" className="pa-sec" aria-labelledby="tk-mine-h" data-portal="my-tasks">
          <div className="pa-sec-head">
            <h2 className="pa-sec-h" id="tk-mine-h">{T.mine}</h2>
            {tasks.mine.length > 0 && <span className="pa-row-line pa-num" aria-live="polite">{T.left(left)}</span>}
          </div>
          {tasks.mine.length ? <MyTasks list={tasks.mine} label={T.mine} onTicked={() => { ticked.current = true; }} onLeft={setLeftNow} /> : <p className="pa-line">{T.mineEmpty}</p>}
          <div className="pa-actions">{add}</div>
        </Card>
        {tasks.rob.length > 0 && (
          <Card as="section" className="pa-sec" aria-labelledby="tk-rob-h" data-portal="rob-tasks">
            <div className="pa-sec-head"><h2 className="pa-sec-h" id="tk-rob-h">{T.robHeading}</h2></div>
            <RobTasks list={tasks.rob} />
          </Card>
        )}
      </>
    );
  }
  return (
    <div className="pa-stack" data-portal="tasks" data-state={status}>
      {body}
      <style>{formStyles}</style>
    </div>
  );
}
