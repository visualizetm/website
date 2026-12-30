import { Button, Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { EmptyLine, usePortal } from '../parts';
import { cameFromMain } from '../NextThing';

/* A screen opened for one thing that is not there any more: answered already, on another device or from an old link, or taken back.
 * One line that says which, and one way on: Back to Home, or the action the screen hands in. Back is in the bar as well. */
const C = COPY.clientApp.screens;
export function Gone({ icon = 'CheckCircle', line = C.gone, action = null }) {
  const { go, goApp } = usePortal();
  return (
    <Card className="pa-sec" data-gone="true">
      <EmptyLine icon={icon} line={line} action={action || <Button variant="secondary" onClick={() => (cameFromMain() ? goApp('/') : go('/', { replace: true }))} data-action="home">{COPY.clientApp.now.backHome}</Button>} />
    </Card>
  );
}
