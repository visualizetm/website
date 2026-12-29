import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { usePortal } from '../parts';
import CallCard, { useBooking } from '../CallCard';
import { Gone } from './Gone';

/* Our call (/call, over Home): the call card (../CallCard.jsx) with everything about a call on it. With none booked, Ask for a time
 * opens the times right here. With no call and no way to book one, it says so and sends them back. */
export default function Call() {
  const { byId } = usePortal();
  const { asked, live, url } = useBooking();
  if (!byId.meetings?.at && !asked && !live && !url) return <Gone icon="Calendar" line={COPY.clientApp.screens.noCall} />;
  return <div className="pa-stack hm-t" data-page="call"><CallCard inPlace /></div>;
}
