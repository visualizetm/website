import { Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { usePortal } from '../parts';
import { GoRow, HomeScreenRow, SignOut } from '../pageParts';
import '../../icons';

/* Settings (/settings, under You): who is signed in, their code (a forgotten one is a message to me, and I reset it), Add to your Home
 * Screen, and Sign out. The switches are on Alerts and nowhere else. A client with only a planner has the same on its own page
 * (src/clientapp/Settings.jsx). */
const P = COPY.clientApp.pages;
export default function Settings() {
  const { client, openSheet } = usePortal();
  return (
    <div className="pa-stack pa-pg" data-page="settings" data-portal="settings">
      <p className="pa-line">{P.who(client?.firstName)}</p>
      <Card as="section" className="pa-sec" aria-label={P.settings} data-section="settings">
        <ul className="pa-list">
          <GoRow id="code" icon="Lock01" title={P.code} line={P.codeLine} onClick={() => openSheet('message', { text: P.codeText })} />
          <HomeScreenRow />
        </ul>
      </Card>
      <SignOut />
      <p className="pa-line pa-made">{P.made}</p>
    </div>
  );
}
