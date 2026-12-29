import { Button, Card } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { safeHref } from '../../../lib/safeUrl';
import { usePortal, copyText } from '../parts';
import { ScreenHead } from '../pageParts';
import { Gone } from './Gone';
import '../../icons';

/* Refer someone (/refer, under You): their own link, Copy my link, and Share, which opens the phone's own share sheet with my words
 * on it. A browser with no share sheet copies the words instead. */
const P = COPY.clientApp.pages;
export default function Refer() {
  const { byId, toast } = usePortal();
  const url = safeHref(byId.referral?.url);
  if (!url) return <Gone icon="Share01" line={COPY.clientApp.screens.noRefer} />;
  const text = String(byId.referral.message || url);
  const copy = async () => { if (await copyText(url)) toast.success(P.linkCopied); else toast.info(P.linkByHand); };
  const share = async () => {
    try { if (typeof navigator.share === 'function') { await navigator.share({ title: 'Visualize Studio', text, url }); return; } }
    catch (e) { if (e?.name === 'AbortError') return; }
    if (await copyText(text)) toast.success(P.messageCopied); else toast.info(P.linkByHand);
  };
  return (
    <div className="pa-stack pa-pg" data-page="refer">
      <ScreenHead title={P.referTitle} line={P.referLine} />
      <Card as="section" className="pa-sec" aria-label={P.refer} data-section="refer">
        <p className="pa-say pa-url">{url.replace(/^https:\/\//, '')}</p>
        <div className="pa-stackb">
          <Button size="lg" full icon="Copy01" onClick={copy}>{P.copyLink}</Button>
          <Button size="lg" full variant="secondary" icon="Share01" onClick={share}>{P.share}</Button>
        </div>
      </Card>
    </div>
  );
}
