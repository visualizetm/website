import { useLocation } from 'react-router-dom';
import { Button } from '../ui';
import { COPY } from '../shared/copy';
import { relOf, usePushRel } from '../shell/nav-history';

/* Portal tasks (inline forms job): the tasks block's link in the portal builder to /clients/:id/portal-tasks, where Rob picks which
 * of his tasks show on the portal and whose they are. The client comes off the builder's own path; `biz` (the business the builder has open, on an account of two or more shown) scopes the
 * page to it. */
export default function PickTasksLink({ className = '', biz = '' }) {
  const { pathname } = useLocation();
  const pushRel = usePushRel();
  const id = (relOf(pathname).match(/^\/clients\/([^/]+)\/portal$/) || [])[1] || '';
  if (!id) return null;
  return <Button variant="ghost" icon="CheckDone01" onClick={() => pushRel(`/clients/${id}/portal-tasks${biz ? `?biz=${encodeURIComponent(biz)}` : ''}`)} className={`ptb-pick-tasks ${className}`.trim()} data-edit="pick-tasks">{COPY.portalTasks.pickTasks}</Button>;
}
