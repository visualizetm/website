import { Button, Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { usePortal } from '../parts';
import { ScreenHead } from '../pageParts';
import { useReview, ReviewFields } from '../ReviewAsk';
import DoneScreen from '../DoneScreen';
import { Gone } from './Gone';

/* Leave a review (/review, under You): the one review form (../ReviewAsk.jsx), then Done, with Paste it on Google under it. On All
 * businesses it is the review of the first business that was delivered, and goes in under that one. A review that is in takes its
 * card away on the next read, so the page says there is nothing to review. */
const P = COPY.clientApp.pages;
const R = COPY.clientApp.reviewAsk;
export default function Review() {
  const { byId, data, client } = usePortal();
  const card = byId.review || data?.account?.review || null;
  const r = useReview({ card, biz: byId.review ? '' : card?.biz || '' });
  if (r.sent) {
    return (
      <DoneScreen title={P.reviewDone(client?.firstName)} line={P.reviewDoneLine} icon="Star01">
        {r.google && <><Button variant="secondary" size="lg" full icon="Copy01" iconEnd="LinkExternal01" onClick={r.paste} data-action="google">{R.google}</Button><p className="pa-line pa-under">{R.googleLine}</p></>}
      </DoneScreen>
    );
  }
  if (!card) return <Gone icon="Star01" line={COPY.clientApp.screens.noReview} />;
  return (
    <form className="pa-stack pa-pg" data-page="review" onSubmit={(e) => { e.preventDefault(); r.send(); }}>
      <ScreenHead title={P.reviewTitle} line={P.reviewLine} />
      <Card as="section" className="pa-sec" aria-label={P.review}>
        <ReviewFields r={r} ask={P.rating} hideAsk words={P.words} hint={r.text ? P.wordsHint : ''} rows={4} />
      </Card>
      <Button type="submit" size="lg" full loading={r.busy} disabled={!r.ready}>{P.sendReview}</Button>
    </form>
  );
}
