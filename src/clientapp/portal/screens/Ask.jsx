import { ErrorState } from '../../../ui';
import { COPY } from '../../../shared/copy';
import { ScreenSkeleton } from '../parts';
import { useFormsList } from '../../forms/formsData';
import AskCard from '../AskCard';
import { Gone } from './Gone';

/* One question from Rob (/ask/<24 hex>, over Home). First version: the same card Home shows, on its own page. */
const IF = COPY.clientApp.inlineForm;
export default function Ask({ id }) {
  const list = useFormsList();
  if (list.status === 'loading') return <ScreenSkeleton blocks={1} />;
  if (list.status === 'failed') return <ErrorState title={IF.failed} description={IF.failedLine} onRetry={list.retry} className="pa-error" />;
  const f = list.forms.find(x => x.kind === 'ask' && String(x.id) === id);
  return f ? <AskCard f={f} primary /> : <Gone />;
}
