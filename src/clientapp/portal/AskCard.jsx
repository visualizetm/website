import { useEffect, useMemo, useState } from 'react';
import { Card, Button, Textarea } from '../../ui';
import { COPY } from '../../shared/copy';
import { FORM_CAPS } from '../../shared/formFields';
import { usePortal } from './parts';
import { forgetFormsList, keptDraft, dropDraft, useDraftSave, chipWord, failLine } from '../forms/formsData';
import { formStyles } from '../forms/forms.styles';

/* An ask (portal asks job, docs/PORTAL-ASKS-DECISIONS.md C2): one question Rob typed and one box with their saved answer. useAsk is
 * everything it does, for its own screen (screens/Ask.jsx, where every ask opens from now on) and for the card below. What they type
 * saves itself through form_save on the forms' own autosave rule (useDraftSave); a save that fails keeps the text for the next open.
 * Send to Rob is form_submit. Rob's preview draws it exactly as for them: typing works and saves nothing, and Send is the preview
 * toast. */
const A = COPY.clientApp.asks;

/** The state of one ask: { text, setText, ready, busy, sent, send, save }. onSent(r) runs once it is in. */
export function useAsk(f, onSent = null) {
  const { post, toast, reload, readOnly } = usePortal();
  const fid = f.fieldId || 'a1';
  const [text, setText] = useState(() => {
    const kept = readOnly ? null : keptDraft(f.id);
    const v = Array.isArray(kept) && kept[0] && typeof kept[0][fid] === 'string' ? kept[0][fid] : f.answer;
    return typeof v === 'string' ? v : '';
  });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const t = text.trim();
  const groups = useMemo(() => [t ? { [fid]: t } : {}], [t, fid]);
  const draftSave = useDraftSave({
    id: f.id, groups, on: !readOnly && !sent, post,
    onRefused: (r) => { if (r.status === 404 || r.status === 409) { forgetFormsList(); reload(); } else toast.error(failLine(r)); },
    onLeft: reload,
  });
  const { base } = draftSave;
  /* The door's answer is what is stored: a newer read (another device, or a save made here) moves both the base and, when nothing
     typed here is waiting, the box itself, so a stale text is never saved back over it. */
  const [seen, setSeen] = useState(f.answer);
  if (seen !== f.answer) { setSeen(f.answer); if (draftSave.status !== 'dirty' && draftSave.status !== 'saving' && !keptDraft(f.id)) setText(typeof f.answer === 'string' ? f.answer : ''); }
  useEffect(() => {
    const saved = typeof f.answer === 'string' ? f.answer.trim() : '';
    base([saved ? { [fid]: saved } : {}]);
  }, [base, f.answer, fid]);

  const send = async () => {
    if (!t || busy) return;
    setBusy(true);
    await draftSave.hold(); // no autosave lands after the send
    const r = await post({ action: 'form_submit', id: f.id, groups: [{ [fid]: t }] });
    setBusy(false);
    if (!r.ok) draftSave.release();
    if (r.preview) return; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { draftSave.settle(); dropDraft(f.id); setSent(true); forgetFormsList(); if (onSent) onSent(r); else toast.success(r.data?.line || A.thanks); reload(); return; }
    if (r.status === 404 || r.status === 409) { draftSave.settle(); forgetFormsList(); reload(); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  return { text, setText, ready: !!t, busy, sent, send, save: draftSave.status };
}

/** The save chip of an ask, the forms' own. */
export const AskChip = ({ status }) => <span className={`fm-chip is-${status}`} data-forms="save-chip" data-save={status} role="status" aria-live="polite">{chipWord(status)}</span>;

/** An ask as a card on a page. */
export default function AskCard({ f, primary = false }) {
  const ask = useAsk(f);
  const hid = `fm-ask-${f.id}`;
  return (
    <Card as="section" className="pa-sec fm-ask" data-forms="ask" data-form-id={f.id} data-state={ask.sent ? 'sent' : 'open'} aria-labelledby={hid}>
      <div className="fm-title-row"><h2 className="fm-ask-q pa-pre" id={hid}>{f.question || f.title}</h2>{!ask.sent && <AskChip status={ask.save} />}</div>
      {ask.sent ? (
        <p className="pa-line" role="status" data-forms="ask-thanks">{A.thanks}</p>
      ) : (
        <>
          <Textarea label={A.answerLabel} rows={4} maxLength={FORM_CAPS.long} value={ask.text} onChange={(e) => ask.setText(e.target.value)} />
          <div className="pa-actions">
            <Button variant={primary ? 'primary' : 'secondary'} icon="Send01" loading={ask.busy} disabled={!ask.ready} onClick={ask.send} aria-describedby={hid}>{A.send}</Button>
          </div>
        </>
      )}
      <style>{formStyles}</style>
    </Card>
  );
}
