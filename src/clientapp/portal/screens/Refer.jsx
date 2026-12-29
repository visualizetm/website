import { COPY } from '../../../shared/copy';
import { safeHref } from '../../../lib/safeUrl';
import { usePortal } from '../parts';
import You from '../You';
import { Gone } from './Gone';

/* Refer someone (/refer, under You). First version: You's own card, the link with Copy and Share. */
const C = COPY.clientApp.screens;
const ONLY = ['referral'];
export default function Refer() {
  const { byId } = usePortal();
  return safeHref(byId.referral?.url) ? <You only={ONLY} /> : <Gone icon="Share01" line={C.noRefer} />;
}
