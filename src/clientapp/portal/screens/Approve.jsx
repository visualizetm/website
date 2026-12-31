import { useState } from 'react';
import { Button, ConfirmDialog, Icon, SegmentedControl } from '../../../ui';
import { CLIENT_COPY as COPY } from '../../../shared/clientCopy';
import { needWords } from '../../../shared/portalNeeds';
import { approvalName, approveAsk, isImageUrl } from '../../../lib/portalApp';
import { safeHref } from '../../../lib/safeUrl';
import { RowLink, usePortal } from '../parts';
import { PartFailed } from '../NextThing';
import ScreenBar from '../ScreenBar';
import DoneScreen from '../DoneScreen';
import { Gone } from './Gone';
import '../../icons';

/* One thing to approve (/approve/<id>, over Home; SPEC section 5): its name, the picture whole and as big as the screen allows, Front
 * and Back when there are two, and the two answers in the bar, under the one line that says what to check. A yes is final, so it asks
 * once more; then Done. Ask for a change opens
 * its sheet on this very thing, and what they wrote there stays until it is sent. Answered already, here or on another device, it says
 * how and leads back to Home. */
const C = COPY.clientApp.now;

/** The picture at its own shape; a tap opens it full size, for the small words. A link that is not a picture, or a picture that did not load, is one row that opens it. */
function Artwork({ url, alt }) {
  const [state, setState] = useState('loading'); // loading | in | failed
  const href = safeHref(url);
  if (!href) return null;
  if (!isImageUrl(href) || state === 'failed') return <RowLink href={href} className="pa-trow ap-open" icon="Image01" title={C.openArtwork} line={C.newTab} trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} />;
  return <figure className={`pa-art ap-art img-fit${state === 'in' ? ' is-in' : ''}`} aria-busy={state === 'loading' || undefined}><a href={href} target="_blank" rel="noreferrer" aria-label={`${C.openArtwork}: ${alt}`}><img src={href} alt={alt} decoding="async" onLoad={() => setState('in')} onError={() => setState('failed')} /></a></figure>;
}

export default function Approve({ id }) {
  const { byId, door, needs, post, toast, reload, openSheet } = usePortal();
  const [side, setSide] = useState('front');
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState(''); // '' | 'approved' | 'changes', once the server has it
  const cards = Array.isArray(byId.approvals?.items) ? byId.approvals.items : [];
  const card = cards.find(a => a && String(a.id) === id);
  const item = (needs || []).find(n => n.kind === 'approval' && String(n.ref) === id) || (card?.status === 'pending' ? { ...card, kind: 'approval' } : null);

  if (said === 'approved') return <DoneScreen title={C.approved} />;
  if (said === 'changes') return <DoneScreen title={C.changeSent} line={C.changeSentLine} icon="Send01" />;
  if (!item) {
    const was = card || (Array.isArray(door?.approvalsDone) ? door.approvalsDone : []).find(a => a && String(a.id) === id);
    if (was) return was.status === 'changes' ? <Gone icon="Edit02" line={C.alreadyChange} /> : <Gone line={C.alreadyApproved} />;
    return needs === null ? <PartFailed /> : <Gone line={C.noApproval} />;
  }

  const ask = needWords({ kind: 'approval', label: item.label }).title;
  const name = approvalName(ask);
  const two = !!safeHref(item.url) && !!safeHref(item.back);
  const back = two && side === 'back';
  const approve = async () => {
    const r = await post({ action: 'approve', id, decision: 'approved', note: '' });
    setAsking(false);
    if (r.preview || r.status === 401) return;
    if (r.ok) { setSaid('approved'); return; }
    if (r.status === 409 || r.status === 404) { reload(); return; } // answered on another device, or taken back: the new read says which
    toast.error(r.status === 429 ? C.tooManyAnswers : C.failed);
  };
  return (
    <div className="pa-stack" data-page="approve" data-approval={id}>
      <div className="ap-h"><h2 className="big-t">{name}</h2></div>
      <Artwork key={side} url={back ? item.back : item.url || item.back} alt={C.artwork(name, two ? (back ? C.backSide : C.front) : '')} />
      {two && <SegmentedControl label={C.side} value={side} onChange={setSide} options={[{ id: 'front', label: C.front }, { id: 'back', label: C.backSide }]} full />}
      <ScreenBar label={C.approveBar} note={C.checkIt}>
        <Button size="lg" variant="secondary" onClick={() => openSheet('change', { area: `ap:${id}`, onSent: () => setSaid('changes') })} data-action="ask-change">{C.askChange}</Button>
        <Button size="lg" icon="Check" onClick={() => setAsking(true)} data-action="approve">{C.approve}</Button>
      </ScreenBar>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={approve} title={approveAsk(ask)} body={C.finalBody} confirmLabel={C.yesApprove} cancelLabel={C.notYet} className="pa-dialog" />
    </div>
  );
}
