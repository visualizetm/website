import { Button } from '../../ui';
import { COPY } from '../../shared/copy';
import { telHref } from '../../shared/phone';

const C = COPY.clients;
const smsTo = (phone) => telHref(phone)?.replace('tel:', 'sms:') || undefined;

/**
 * Text, Call, Email and I talked to them: the same buttons in the quick look and under the record's name (desktop job, Part 4). Draft a text
 * joins them where the client has no job open. On the record a phone or an email that is missing opens the field to add it.
 * @param {object} props
 * @param {object} props.f what clientFacts answered
 * @param {object} props.moves what useClientMoves gave
 * @param {(f: object) => void} props.onDraft
 * @param {(lead: object) => void} props.onEmail
 * @param {() => void} [props.onCall] instead of the phone's own dialer (the record opens the Call Room)
 * @param {(field: string) => void} [props.onAdd]
 * @param {boolean} [props.readOnly]
 */
export default function Reach({ f, moves, onDraft, onEmail, onCall, onAdd, readOnly = false }) {
  const { lead } = f;
  const add = (field, what) => (onAdd && !readOnly ? { onClick: () => onAdd(field), 'aria-label': `Add ${what}`, 'data-missing': 'true' } : { disabled: true });
  const missing = [!lead.phone && C.noPhone, !lead.email && C.noEmail].filter(Boolean);
  return (
    <div className="cl-reach" role="group" aria-label="Reach them">
      <div className="cl-reach-row">
        <Button variant="secondary" icon="MessageCircle01" {...(lead.phone ? { href: smsTo(lead.phone) } : add('phone', 'a phone to text'))}>{C.text}</Button>
        <Button variant="secondary" icon="Phone" {...(!lead.phone ? add('phone', 'a phone to call') : onCall ? { onClick: onCall } : { href: telHref(lead.phone) })}>{C.call}</Button>
        <Button variant="secondary" icon="Mail01" {...(lead.email ? { onClick: () => onEmail(lead) } : add('email', 'an email'))}>{C.email}</Button>
      </div>
      {missing.length > 0 && <p className="cl-sub">{missing.join('. ')}.</p>}
      <div className="cl-reach-moves">
        <Button variant="secondary" icon="Check" disabled={readOnly} onClick={() => moves.talked(lead)}>{C.talked}</Button>
        {f.standing === 'none' && <Button variant="secondary" icon="MessageCircle01" onClick={() => onDraft(f)}>{C.draft}</Button>}
      </div>
    </div>
  );
}
