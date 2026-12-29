import { useState } from 'react';
import { Button } from '../../../ui';
import { COPY } from '../../../shared/copy';
import { appApi } from '../../appApi';
import { pushSupported, needsHomeScreenForPush } from '../../device';
import { usePortal, Section, RowLink } from '../parts';

/* Settings (/settings, under You). First version: what the app's own settings page says (src/clientapp/Settings.jsx, which a client
 * with only a planner still opens), inside the portal's frame: who is signed in, alerts, the code, Sign out. */
const S = COPY.clientApp.settings;
export default function Settings() {
  const { client, inert, onSignedOut } = usePortal();
  const [busy, setBusy] = useState(false);
  /* Rob's preview reads as her phone would: this browser's own push state is never asked. */
  const pings = inert || pushSupported() ? S.pingsLine : needsHomeScreenForPush() ? S.pingsIos : S.pingsOff;
  const signOut = async () => { if (inert) { inert('signOut'); return; } setBusy(true); await appApi.signOut(); setBusy(false); onSignedOut?.(); };
  return (
    <div className="pa-stack" data-portal="settings">
      <Section id="settings" title={S.who(client?.firstName)}>
        <RowLink icon="Bell01" title={S.pings} line={pings} />
        <RowLink icon="Lock01" title={S.code} line={S.codeLine} />
      </Section>
      <Button variant="ghost" className="pa-signout" onClick={signOut} loading={busy}>{busy ? S.signingOut : S.signOut}</Button>
      <p className="pa-line pa-made">{S.made}</p>
    </div>
  );
}
