import { useEffect, useMemo, useState } from 'react';
import { Card, Button, Pill, Textarea } from '../../ui';
import { COPY } from '../../shared/copy';
import { FORM_CAPS } from '../../shared/formFields';
import { usePortal } from './parts';
import Tip from './Tip';
import { forgetFormsList, keptDraft, dropDraft, useDraftSave, chipWord, failLine } from '../forms/formsData';
import { formStyles } from '../forms/forms.styles';

/* An ask on Home (portal asks job, part 1; docs/PORTAL-ASKS-DECISIONS.md C2): one question Rob typed, drawn inline as its own
 * card: the Rob needs pill, the question, one labelled box prefilled with her saved answer, and Send to Rob. What she types saves
 * itself through form_save on the forms' own autosave rule (useDraftSave), with the small chip saying so; a save that fails keeps
 * the text for the next open. Send to Rob is form_submit; the card thanks her and leaves on the next read. Rob's preview draws it
 * exactly as for her: typing works and saves nothing (the autosave is off there), and Send to Rob only shows the preview toast. */
const A = COPY.clientApp.asks;

export default function AskCard({ f, primary = false }) {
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
  /* The door's answer is what is stored: a newer read (another device, or a save this card made) moves both the base and, when
     nothing typed here is waiting, the box itself, so a stale text is never saved back over it. */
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
    if (r.ok) { draftSave.settle(); dropDraft(f.id); setSent(true); forgetFormsList(); toast.success(r.data?.line || A.thanks); reload(); return; }
    if (r.status === 404 || r.status === 409) { draftSave.settle(); forgetFormsList(); reload(); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };

  const hid = `fm-ask-${f.id}`;
  /* Inline forms job: the ask's tip sits above it (hidden by her X, or off with Show tips). */
  return (
    <>
    <Tip id={`ask-${f.id}`} kind="ask" />
    <Card as="section" className="pa-sec fm-ask" data-forms="ask" data-form-id={f.id} data-state={sent ? 'sent' : 'open'} aria-labelledby={hid}>
      <div className="fm-ask-top">
        <Pill tone="danger" size="sm" label={A.pill} />
        {!sent && <span className={`fm-chip is-${draftSave.status}`} data-forms="save-chip" data-save={draftSave.status} role="status" aria-live="polite">{chipWord(draftSave.status)}</span>}
      </div>
      <h2 className="fm-ask-q pa-pre" id={hid}>{f.question || f.title}</h2>
      {sent ? (
        <p className="pa-line" role="status" data-forms="ask-thanks">{A.thanks}</p>
      ) : (
        <>
          <Textarea label={A.answerLabel} rows={4} maxLength={FORM_CAPS.long} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="pa-actions">
            <Button variant={primary ? 'primary' : 'secondary'} icon="Send01" loading={busy} disabled={!t} onClick={send} aria-describedby={hid}>{A.send}</Button>
          </div>
        </>
      )}
      <style>{formStyles}</style>
    </Card>
    </>
  );
}
