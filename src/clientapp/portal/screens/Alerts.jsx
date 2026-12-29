import { COPY } from '../../../shared/copy';
import { pushSupported, needsHomeScreenForPush } from '../../device';
import { usePortal } from '../parts';
import You from '../You';
import { Gone } from './Gone';

/* Alerts (/alerts, under You; the bell opens it). First version: the switch for this phone, as You draws it. */
const S = COPY.clientApp.settings;
const C = COPY.clientApp.screens;
const ONLY = ['notifications'];
export default function Alerts() {
  const { byId, inert } = usePortal();
  if (!byId.notifications) return <Gone icon="Bell01" line={C.noAlerts} />;
  /* A browser that cannot get them draws no switch, so the page says why instead of standing empty. */
  if (!inert && !pushSupported() && !needsHomeScreenForPush()) return <Gone icon="Bell01" line={S.pingsOff} />;
  return <You only={ONLY} />;
}
