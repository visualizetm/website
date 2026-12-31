import { Button, LogoTile, useConfirm } from '../../ui';
import { COPY } from '../../shared/copy';
import { previewPath } from '../../lib/adminPaths';
import { logoOf } from '../../lib/clientLogo';
import useTestClient from './useTestClient';

const T = COPY.testClient;

/* The test client's box (desktop job, Part 7): the last thing on the Clients page, dashed so it never reads as a client. It is in no
 * count, no box and no section above it. Open it is its record; See their app is Rob's read only preview, in a new tab. */
export default function TestClient({ lead, onOpen }) {
  const [confirm, confirmDialog] = useConfirm();
  const { busy, fresh } = useTestClient(confirm);
  return (
    <section className="cl-test" data-v-enter="" aria-labelledby="cl-test-h">
      <LogoTile src={logoOf(lead)} name={lead.business} size="sm" />
      <div className="cl-test-main">
        <h2 className="cl-test-h" id="cl-test-h">{T.title}</h2>
        <p className="cl-test-name">{lead.business}</p>
        <p className="cl-sub">{T.note}</p>
      </div>
      <div className="cl-test-acts">
        <Button variant="secondary" onClick={() => onOpen(String(lead._id))}>{T.open}</Button>
        <Button variant="secondary" iconEnd="LinkExternal01" href={previewPath('portal', lead._id)} target="_blank" rel="noopener">{T.app}</Button>
        <Button variant="secondary" icon="RefreshCw01" loading={busy} onClick={() => fresh(lead)}>{T.fresh}</Button>
      </div>
      {confirmDialog}
    </section>
  );
}
