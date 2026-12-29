import { COPY } from '../../../shared/copy';
import { safeHref } from '../../../lib/safeUrl';
import { usePortal } from '../parts';
import Home from '../Home';
import { Gone } from './Gone';

/* Our call (/call, over Home). First version: Home's call card with its Join, Add to calendar and Need another time, or Ask for a
 * time when none is booked. */
const C = COPY.clientApp.screens;
const ONLY = ['meetings', 'book'];
export default function Call() {
  const { byId } = usePortal();
  const any = byId.meetings || (byId.book && (byId.book.live || safeHref(byId.book.url)));
  return any ? <Home only={ONLY} /> : <Gone icon="Calendar" line={C.noCall} />;
}
