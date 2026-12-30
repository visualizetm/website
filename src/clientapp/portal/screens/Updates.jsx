import { Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { feedWords, shortDate } from '../../../lib/portalApp';
import { usePortal, EmptyLine } from '../parts';
import { PartFailed } from '../NextThing';

/* Latest from me (/updates, over Home): everything I wrote or did that they should know, and what they said yes to, newest first, as the
 * door sent it. The line over it says whose news it is, because the page has my name nowhere else (decision 155). */
const C = COPY.clientApp.now;
export default function Updates() {
  const { byId, data } = usePortal();
  const feed = Array.isArray(byId.home?.feed) ? byId.home.feed : [];
  if (!byId.home && data && !data.account) return <PartFailed />;
  return (
    <div className="pa-stack hm-t" data-page="updates">
      <p className="pa-line">{`${C.latestLine}.`}</p>
      <Card as="section" className="pa-sec" aria-label={C.everything} data-section="feed">
        {feed.length
          ? <ul className="pa-feed">{feed.map(e => <li key={e.id} className="pa-feed-i"><span className="pa-dot" aria-hidden="true" /><span className="pa-feed-text">{feedWords(e)}</span><span className="pa-feed-at">{shortDate(e.at)}</span></li>)}</ul>
          : <EmptyLine icon="MessageCircle01" line={C.noUpdates} />}
      </Card>
    </div>
  );
}
