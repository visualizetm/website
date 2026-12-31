import { Button, Chip, Pill, SkeletonBlock } from '../../ui';
import { fmtDateTime } from '../../shared/dates';
import { templateName, statusOf } from '../../lib/compose';
import { mailtoHref, recipientOf, whyLine } from '../../lib/sendTimes';

/* The draft beside the list on a computer: who it goes to, the subject and the words, read only. Its buttons (DraftActions, pinned under
 * it) are the send sheet's own and open the send sheet: Send and Text it open it to read once more, Later on its times, Edit on its
 * editor. Nothing sends from here; Open in Mail only hands the words to Mail. */
export default function DraftLook({ row: r, lead }) {
  const isText = r.channel === 'text'; const st = statusOf(r.status); const tpl = templateName(r.templateId);
  const when = r.status === 'queued' && r.sendAt ? `Goes out ${fmtDateTime(r.sendAt)}` : r.sentAt ? `Sent ${fmtDateTime(r.sentAt)}` : r.createdAt ? `Written ${fmtDateTime(r.createdAt)}` : '';
  return (
    <div className="wp-body dl-draft">
      <div>
        <h2 className="wp-title">{lead?.business || 'A record'}</h2>
        <p className="wp-under">{when}</p>
        <div className="wp-acts dl-draft-tags"><Pill tone={st.tone} label={st.label} size="sm" icon={false} /><Chip label={isText ? 'Text' : tpl} icon={isText ? 'MessageCircle01' : 'Mail01'} />{r.gmailDraftId && <Pill tone="progress" label="In Gmail" size="sm" icon={false} variant="outline" />}</div>
      </div>
      <dl className="dl-facts">
        <div><dt>To</dt><dd>{recipientOf(r)}{r.cc?.length ? `, copy to ${r.cc.join(', ')}` : ''}</dd></div>
        {!isText && <div><dt>Subject</dt><dd>{r.subject || tpl}</dd></div>}
        <div><dt>Why</dt><dd>{whyLine(r, tpl)}</dd></div>
      </dl>
      {r.error && <p className="dl-draft-err" role="status">{r.error}</p>}
      <p className="wp-text-p dl-draft-text">{r.text || 'No words in it yet.'}</p>
    </div>
  );
}
export function DraftActions({ row: r, onOpen }) {
  const isText = r.channel === 'text';
  return (
    <div className="wp-acts dl-draft-acts">
      <Button icon={isText ? 'MessageCircle01' : 'Send01'} onClick={() => onOpen(r)} className="dl-draft-send">{isText ? 'Text it' : 'Send'}</Button>
      {!isText && <Button variant="secondary" icon="Clock" onClick={() => onOpen(r, { startLater: true })} className="dl-draft-later">Later</Button>}
      <Button variant="secondary" icon="Edit02" onClick={() => onOpen(r, { startEdit: true })} className="dl-draft-edit">Edit</Button>
      {!isText && <Button variant="ghost" icon="Mail01" href={mailtoHref(r.to, r.subject, r.text)} className="dl-draft-mail">Open in Mail</Button>}
    </div>
  );
}
DraftLook.Skeleton = function DraftLookSkeleton() {
  return (
    <div className="wp-body" aria-busy="true" aria-hidden="true">
      <div><SkeletonBlock width="70%" height={32} /><SkeletonBlock width="50%" height={20} style={{ margin: 'var(--v-space-2) 0' }} /><SkeletonBlock width={160} height={28} radius="var(--v-radius-pill)" /></div>
      <SkeletonBlock width="60%" height={24} /><SkeletonBlock width="75%" height={24} />
      {[95, 88, 92, 60].map((w, i) => <SkeletonBlock key={i} width={`${w}%`} height={20} />)}
    </div>
  );
};
export const draftLookStyles = `
  .dl-draft-tags { margin-top: var(--v-space-3); }
  .dl-facts { margin: 0; display: flex; flex-direction: column; gap: var(--v-space-2); font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .dl-facts > div { display: flex; gap: var(--v-space-3); min-width: 0; }
  .dl-facts dt { flex: 0 0 72px; color: var(--v-text-3); }
  .dl-facts dd { margin: 0; min-width: 0; color: var(--v-text); overflow-wrap: anywhere; }
  .dl-draft-text { padding-top: var(--v-space-4); border-top: 1px solid var(--v-border); }
  .dl-draft-err { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-status-danger-text); overflow-wrap: anywhere; }
`;
