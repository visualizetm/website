import { IconTile, Button } from '../ui';
import { COPY } from '../shared/copy';
import { useShell } from '../shell/ShellContext';
import { waiting, urgentDraft, recipientOf } from '../lib/sendTimes';
import { templateName } from '../lib/compose';
import { realOnly } from '../lib/testClient';
import HomeBlock from './home/HomeBlock';

/* Drafts on Home, on a computer (email safety, prompt 1 of 3): how many emails and texts wait for Rob's tap, one row into /drafts.
 * It reads the shell's list, the same one the Drafts count reads. It keeps its place in every state: loading, none, failed. */
export default function DraftsCard() {
  const shell = useShell();
  const all = shell?.drafts && realOnly(shell.drafts); // the test client's are on the Drafts page, never in this count
  const rows = (all || []).filter(waiting);
  const failed = !all && !shell?.draftsLoading;
  const top = urgentDraft(all || []);
  const texts = rows.filter(r => r.channel === 'text').length;
  const emails = rows.length - texts;
  const what = [emails ? `${emails} email${emails === 1 ? '' : 's'}` : '', texts ? `${texts} text${texts === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  const urgent = top ? `Most urgent: ${top.channel === 'text' ? 'text' : (top.subject || templateName(top.templateId))}, ${recipientOf(top)}${top.status === 'failed' ? ' (did not go)' : top.status === 'queued' ? ' (queued)' : ''}` : 'Read each one in Drafts, then send.';
  return (
    <HomeBlock id="drafts" title={COPY.desk.home.drafts} loading={!all && !failed}>
      {failed
        ? <p className="hb-empty hb-failed" role="alert"><span>Your drafts did not load.</span><Button variant="secondary" onClick={() => window.dispatchEvent(new Event('vz:drafts-changed'))}>Try again</Button></p>
        : !rows.length ? <p className="hb-empty hb-in">{COPY.desk.home.noDrafts}</p>
          : (
            <ul className="hb-rows hb-in">
              <li className="hb-row">
                <button type="button" className="v-stretch" onClick={() => shell?.go?.('drafts')} aria-label={`${what} waiting for your tap. Open Drafts`}>Open Drafts</button>
                <IconTile icon="Mail01" tone="progress" size="sm" glow={false} />
                <span className="hb-text"><span className="hb-name">{what} waiting for your tap</span><span className="hb-sub">{urgent}</span></span>
              </li>
            </ul>
          )}
    </HomeBlock>
  );
}
