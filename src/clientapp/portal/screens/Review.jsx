import { COPY } from '../../../shared/copy';
import { usePortal } from '../parts';
import You from '../You';
import { Gone } from './Gone';

/* Leave a review (/review, under You). First version: You's own card, the stars, the words and the consent. A review that has gone
 * in takes the card away on the next read, so the page thanks them. */
const C = COPY.clientApp.screens;
const ONLY = ['review'];
export default function Review() {
  const { byId } = usePortal();
  return byId.review ? <You only={ONLY} /> : <Gone icon="Star01" line={C.noReview} />;
}
