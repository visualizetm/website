import { useEffect, useRef } from 'react';
import { Card, ErrorState } from '../../../ui';
import { COPY } from '../../../shared/copy';
import { usePortal, ScreenSkeleton } from '../parts';
import { useTasksRead, MyTasks } from '../Tasks';
import { Gone } from './Gone';

/* One task of theirs (/task/<id>, over Home). First version: that task from their list, with its own box to tick. A tick changes
 * what Home counts, so Home reads again as they leave, the way the list does. */
const T = COPY.clientApp.tasks;
export default function Task({ id }) {
  const { reload } = usePortal();
  const { status, tasks } = useTasksRead();
  const ticked = useRef(false);
  const again = useRef(reload); again.current = reload;
  useEffect(() => () => { if (ticked.current) again.current(); }, []);
  if (status === 'loading') return <ScreenSkeleton blocks={1} />;
  if (status === 'failed') return <ErrorState title={T.failed} description={T.failedLine} onRetry={reload} className="pa-error" />;
  const one = (tasks?.mine || []).filter(t => String(t.itemId) === id);
  if (!one.length) return <Gone />;
  return <Card className="pa-sec" data-portal="task"><MyTasks list={one} label={T.mine} onTicked={() => { ticked.current = true; }} /></Card>;
}
