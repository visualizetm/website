import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Stack, Button, Reveal, IconButton, Icon } from '../ui';
import { CLIENT_COPY as COPY } from '../shared/clientCopy';
import { appPath } from '../lib/adminPaths';
import { signOut } from './signOut';
import { pushSupported, needsHomeScreenForPush } from './device';
import './icons';

/* The app's own settings, for a client who has a planner and no portal (portal/screens/Settings.jsx is the same inside the portal):
 * who is signed in, where pings are turned on (the planner's Settings has the switch; an iPhone in Safari needs the Home Screen app
 * first), their code, and Sign out, which clears the cookie on this device and goes back to the sign in. */
const C = COPY.clientApp.settings;
const P = COPY.clientApp.pages;

const Line = ({ icon, title, line, note = false }) => (
  <Card className="ca-row">
    <span className="ca-row-icon" aria-hidden="true"><Icon icon={icon} size={20} /></span>
    <span className="ca-row-text"><span className="ca-row-title">{title}</span><span className="ca-row-line" role={note ? 'note' : undefined}>{line}</span></span>
  </Card>
);

export default function Settings({ me, onSignedOut }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState('');
  const leave = async () => { setBusy(true); setSaid(''); const out = await signOut('/api/planner', setSaid); setBusy(false); if (out) onSignedOut(); };
  const back = () => { if (window.history.state?.idx > 0) navigate(-1); else navigate(appPath(me?.portal ? '/you' : '/planner'), { replace: true }); };
  return (
    <main className="lay-root ca-page" data-v-type="crm" aria-label={C.title}>
      <header className="ca-bar">
        <IconButton icon="ChevronLeft" label={C.back} onClick={back} />
        <h1 className="ca-bar-title">{C.title}</h1>
        <span className="ca-bar-end" aria-hidden="true" />
      </header>
      <Reveal className="ca-page-body">
        <Stack gap={3}>
          <p className="ca-who">{P.who(me?.firstName)}</p>
          <Line icon="Bell01" title={P.pings} line={needsHomeScreenForPush() ? C.pingsIos : pushSupported() ? P.plannerPings : P.pingsNo} note />
          <Line icon="Lock01" title={P.code} line={P.codeLine} />
          <Button variant="ghost" className="ca-signout" onClick={leave} loading={busy}>{busy ? P.signingOut : P.signOut}</Button>
          {said && <p className="ca-who" role="alert">{said}</p>}
          <p className="ca-made">{P.made}</p>
        </Stack>
      </Reveal>
    </main>
  );
}
