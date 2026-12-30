import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { memo } from '../../memory';
import * as Requests from '../../forms/YourRequests';
import { usePortal } from '../parts';
import { CaughtUp, NeedRow, PartFailed } from '../NextThing';
import DoneScreen from '../DoneScreen';
import TaskCards, { useTasksRead } from '../Tasks';
import Tip from '../Tip';

/* Needs you (/needs, over Home; /tasks is its old name; docs/portal-approved/SPEC.md section 4): everything that needs them, the most
 * urgent first, each row its one button; then Your tasks with Add a task; then what I am working on, read only. On All businesses the
 * list alone, each row with its business's badge (decision 21), and a line that says where their own lists are. On a page Rob built, which has no Project page, Your requests, Your
 * answers and Things you approved are here too (decision 47).
 *
 * A payment that landed is thanked here (decision 65): the Pay sheet leaves what they paid in memory, and the read that says it landed
 * opens this path, which draws the Done screen in its place. */
const C = COPY.clientApp.now;
const { default: YourRequests, YourAnswers, ThingsYouApproved } = Requests; // the last two arrive with the Project page's piece

/** What was just paid, for this visit to the path only: leaving and coming back is the list again. */
function usePaid() {
  const { key } = useLocation();
  const said = memo('paid').get('done') || null;
  const now = said && (!said.key || said.key === key) ? said : null;
  useEffect(() => { if (now) now.key = key; }, [now, key]);
  return now;
}

/** The tip above Your tasks, never once they ticked one. */
function TasksTip() {
  const { status, tasks } = useTasksRead();
  return status === 'ready' && tasks.mine.length > 0 && !tasks.mine.some(t => t.done) ? <Tip id="tasks" kind="tasks" /> : null;
}

export default function Needs() {
  const { data, needs, tour } = usePortal();
  const paid = usePaid();
  if (paid) return <DoneScreen title={paid.title} line={paid.line} fresh />;
  const own = !data?.account;
  return (
    <div className="pa-stack hm-t" data-page="needs" data-portal={own ? 'tasks' : undefined}>
      {!Array.isArray(needs) ? <PartFailed />
        : needs.length ? <Card as="section" className="pa-sec" aria-label={COPY.clientApp.portal.needsYou} data-section="needs"><ul className="pa-list nlist">{needs.map(n => <li key={`${n.biz || ''}-${n.id}`}><NeedRow item={n} /></li>)}</ul></Card>
          : <CaughtUp line={C.willShow} foot={false} />}
      {own ? <><TasksTip /><TaskCards /></> : <p className="pa-line" data-lists="inside">{C.listsInside}</p>}
      {own && data?.layout && <>{YourRequests && <YourRequests primary={!tour?.filled} />}{ThingsYouApproved && <ThingsYouApproved />}{YourAnswers && <YourAnswers />}</>}
    </div>
  );
}
