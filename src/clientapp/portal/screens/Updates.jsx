import { Card } from '../../../ui';
import { COPY } from '../../../shared/copy';
import { shortDate } from '../../../lib/portalApp';
import { usePortal, EmptyLine } from '../parts';

/* Latest from me (/updates, over Home). First version: every line of today's From Rob, newest first, as the door sent it. */
const C = COPY.clientApp.portal;
export default function Updates() {
  const { byId } = usePortal();
  const feed = Array.isArray(byId.home?.feed) ? byId.home.feed : [];
  return (
    <Card className="pa-sec" data-section="feed">
      {feed.length
        ? <ul className="pa-feed">{feed.map(e => <li key={e.id} className="pa-feed-i"><span className="pa-dot" aria-hidden="true" /><span className="pa-feed-text">{e.text}</span><span className="pa-feed-at">{shortDate(e.at)}</span></li>)}</ul>
        : <EmptyLine icon="MessageCircle01" line={C.feedEmpty} />}
    </Card>
  );
}
