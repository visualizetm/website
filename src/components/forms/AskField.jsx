import { useId, useState } from 'react';
import { Textarea, Button, useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { responsesApi } from '../../lib/responsesApi';

/* The Ask field (docs/PORTAL-ASKS-DECISIONS.md, C7): Rob types one question and taps Ask them. Underneath it is a collect form of
 * one long question, made and marked sent by the server (POST forms?a=ask), which pushes the client once with no text of the
 * question. It sits at the top of the record's Forms section and of the Responses page. Nothing else here writes or sends. */
export const ASK_MAX = 600;

export default function AskField({ leadId, onAsked, className = '' }) {
  const C = COPY.responses.ask;
  const toast = useToast();
  const id = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const q = text.trim();
  const ok = q.length > 0 && q.length <= ASK_MAX;
  const ask = async (e) => {
    e?.preventDefault?.();
    if (!ok || busy || !leadId) return;
    setBusy(true);
    const r = await responsesApi.ask(leadId, q);
    setBusy(false);
    if (!r.ok) { toast.error(r.data?.error || C.failed); return; }
    setText('');
    toast.success(C.done);
    onAsked?.(r.data?.form || null);
  };
  return (
    <form className={`ak-field ${className}`.trim()} data-forms="ask-field" onSubmit={ask} noValidate>
      <Textarea id={`${id}-q`} label={C.label} hint={q.length > ASK_MAX - 60 ? `${q.length} of ${ASK_MAX}` : C.hint} value={text} rows={2}
        onChange={(e) => setText(e.target.value)} maxLength={ASK_MAX} placeholder={C.placeholder}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(e); }} />
      <div className="ak-row">
        <Button type="submit" icon="Send01" loading={busy} disabled={!ok} className="ak-send">{C.button}</Button>
      </div>
      <style>{akStyles}</style>
    </form>
  );
}

const akStyles = `
  .ak-field { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; margin: 0; }
  .ak-row { display: flex; justify-content: flex-end; }
  .ak-send { min-height: var(--v-tap); }
`;
