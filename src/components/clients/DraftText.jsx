import { useState } from 'react';
import { Button, Sheet, Textarea, useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { hiText } from '../../lib/clientMoves';
import { smsHref } from '../../lib/linkSend';

const C = COPY.clients;

/** Draft a text (desktop job, Parts 4 and 5: Clients, the record and Home's Say hi to): the words, to change, then Copy or Open in Messages (an sms: link with them filled in). Nothing sends. */
export default function DraftText({ lead, lastJob, onClose }) {
  const toast = useToast();
  const [text, setText] = useState(() => hiText(lead, lastJob));
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast.success(C.copied); } catch { toast.error(COPY.error.copy); } };
  return (
    <Sheet open onClose={onClose} title={C.draftTitle(lead.business)} description={C.draftNote} className="cl-draft"
      footer={<><Button variant="secondary" icon="Copy01" onClick={copy}>{C.copy}</Button>{lead.phone && <Button icon="MessageCircle01" href={smsHref(lead.phone, text)}>{C.openMessages}</Button>}</>}>
      <Textarea label={C.draft} rows={6} value={text} onChange={(e) => setText(e.target.value)} hint={lead.phone ? undefined : C.noPhone} data-autofocus />
    </Sheet>
  );
}
