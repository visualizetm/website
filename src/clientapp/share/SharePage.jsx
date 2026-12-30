import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ToastProvider, useToast, Card, Button, Input, EmptyState, ErrorState, SkeletonBlock, SkeletonText, Reveal } from '../../ui';
import { appUiStyles } from '../../ui/appStyles';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { useHead } from '../../marketing/useHead';
import { appApi } from '../appApi';
import { BizBadge } from '../portal/parts';
import { Question, qid, missingLine } from '../forms/fields';
import { formStyles } from '../forms/forms.styles';
import { shareStyles } from './share.styles';

/* A form shared by link (portal fixes, M4; docs/FORMS-CONTRACT.md "Shared by link"): app.visualizeclients.com/f/:token, no session.
 * The client's team opens it, enters the four digit PIN the client sent, and answers in their own words.
 *
 *   loading      a skeleton the shape of the card
 *   not open     the one answer for every link that is not open (unknown, new link, off, closed)
 *   pin          four boxes over one numeric input; the wrong and lock lines from the door
 *   form         Your name, the form's questions (never an upload), Send to <whoever shared it>
 *   sent         Sent. Thank you, with Add another and I'm done
 * Every answer is the door's (/api/app/share_*); nothing here decides what is open. Answers wait on this device only (localStorage,
 * keyed by the link) until they are sent; a responder never sees another response. */
const C = COPY.clientApp.share;
const draftKey = (token) => `vz_share_${token.slice(0, 22)}`;
const readDraft = (token) => { try { const d = JSON.parse(localStorage.getItem(draftKey(token)) || 'null'); return d && typeof d === 'object' ? d : null; } catch { return null; } };
const writeDraft = (token, d) => { try { if (d) localStorage.setItem(draftKey(token), JSON.stringify(d)); else localStorage.removeItem(draftKey(token)); } catch { /* private mode */ } };

export default function SharePage() {
  return <ToastProvider><Share /></ToastProvider>;
}

function Share() {
  const { token = '' } = useParams();
  const toast = useToast();
  const [state, setState] = useState('loading'); // loading | closed | failed | pin | form | full | sent | done
  const [view, setView] = useState(null);
  const [gen, setGen] = useState(0);
  useHead({ title: `${view?.title || 'A form'} | Visualize.`, description: 'A form shared with you.', noindex: true });

  useEffect(() => {
    let live = true;
    setState('loading');
    appApi.shareOpen(token).then((r) => {
      if (!live) return;
      if (r.status === 404) { setState('closed'); return; }
      if (!r.ok) { setState('failed'); return; }
      setView(r.data);
      setState(r.data.full ? 'full' : r.data.pin ? 'pin' : 'form');
    });
    return () => { live = false; };
  }, [token, gen]);

  const who = view?.sharedBy || view?.business || '';
  let body;
  if (state === 'loading') body = <ShareSkeleton />;
  else if (state === 'closed') body = <><h1 className="v-sr-only">{C.notOpen}</h1><EmptyState icon="Link01" title={C.notOpen} description={C.notOpenLine} /></>;
  else if (state === 'failed') body = <><h1 className="v-sr-only">{C.failed}</h1><ErrorState title={C.failed} description={C.failedLine} onRetry={() => setGen(g => g + 1)} /></>;
  else if (state === 'full') body = <><Head view={view} /><EmptyState size="sm" icon="Check" title={C.full} description={C.fullLine} /></>;
  else if (state === 'pin') body = <><Head view={view} line={C.pinFrom(view?.sharedBy)} /><PinEntry token={token} who={view?.sharedBy} onOpen={(d) => { setView(v => ({ ...v, ...d })); setState(d.full ? 'full' : 'form'); }} onClosed={() => setState('closed')} /></>;
  else if (state === 'form') body = <><Head view={view} /><ShareForm token={token} view={view} who={who} toast={toast} onSent={() => setState('sent')} onPin={() => { toast.info(C.expiredPin); setState('pin'); }} onClosed={() => setState('closed')} onFull={() => setState('full')} /></>;
  else if (state === 'sent') body = (
    <div className="sh-sent" role="status">
      <h1 className="sh-title">{C.sent}</h1>
      <p className="sh-line">{C.sentLine(who)}</p>
      <div className="sh-actions"><Button full onClick={() => setState('form')} data-action="another">{C.another}</Button><Button full variant="secondary" onClick={() => setState('done')} data-action="done">{C.done}</Button></div>
    </div>
  );
  else body = <div className="sh-sent" role="status"><h1 className="sh-title">{C.sent}</h1><p className="sh-line">{C.doneLine}</p></div>;

  return (
    <div className="lay-root sh-root" data-v-type="crm" data-v-theme="dark" data-state={state}>
      <div className="sh-strip" style={view?.look?.color ? { '--pa-brand': view.look.color } : undefined} aria-hidden="true" />
      <main className="sh-main" aria-label={view?.title || 'Form'}>
        <Card className="sh-card"><Reveal key={state} className="sh-screen">{body}</Reveal></Card>
      </main>
      <style>{appUiStyles + formStyles + shareStyles}</style>
    </div>
  );
}

function ShareSkeleton() {
  return (
    <div className="sh-skel" role="status" aria-busy="true" aria-label="Loading">
      <SkeletonBlock width={56} height={56} radius="var(--v-radius-lg)" />
      <SkeletonBlock width="70%" height={30} />
      <SkeletonText lines={2} />
      <SkeletonBlock height={56} radius="var(--v-radius-md)" />
    </div>
  );
}

/** What the form collects, in the sentence: its title lowercased ("testimonials"), keeping a word in capitals as it is (DOT). */
const purposeOf = (title) => String(title || 'a few answers').trim().split(/\s+/).map(w => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ');

/** The badge, the business, the form's title, and who is collecting it and how long it takes. */
function Head({ view, line = '' }) {
  if (!view) return null;
  return (
    <header className="sh-head">
      <BizBadge look={view.look} size={56} />
      <p className="sh-biz">{view.business}</p>
      <h1 className="sh-title">{view.title}</h1>
      <p className="sh-line" data-share="collecting">{C.collecting(view.sharedBy, view.look?.short || view.business, purposeOf(view.title), Number(view.estimateMin) || 0)}</p>
      {line && <p className="sh-line" data-share="pin-line">{line}</p>}
    </header>
  );
}

/** Four boxes over one real input: numeric keypad, one time code autofill, the door's wrong and lock lines. */
function PinEntry({ token, who, onOpen, onClosed }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const tryPin = useCallback(async (value) => {
    setBusy(true); setError('');
    const r = await appApi.sharePin(token, value);
    setBusy(false);
    if (r.ok) { onOpen(r.data); return; }
    setPin('');
    if (r.status === 404) { onClosed(); return; }
    if (r.status === 423) { setLocked(true); setError(C.pinLocked(r.data?.minutes || 15)); return; }
    if (r.status === 401) { setError(C.pinWrong(Number(r.data?.left) || 0)); ref.current?.focus(); return; }
    if (r.status === 429) { setLocked(true); setError(C.pinLocked(60)); return; }
    setError(C.failedLine);
  }, [token, onOpen, onClosed]);
  const change = (e) => {
    const v = String(e.target.value || '').replace(/\D/g, '').slice(0, 4);
    setPin(v); setError('');
    if (v.length === 4 && !busy) tryPin(v);
  };
  return (
    <div className="sh-pin-wrap">
      <label className="sh-pin" htmlFor="sh-pin-input" data-error={error ? 'true' : undefined}>
        <span className="v-sr-only">{C.pinLabel}</span>
        <input id="sh-pin-input" ref={ref} className="sh-pin-input" value={pin} onChange={change} inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" maxLength={4}
          disabled={busy || locked} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? 'sh-pin-err' : undefined} />
        {[0, 1, 2, 3].map(i => <span key={i} className={`sh-box${pin.length === i && !busy && !locked ? ' is-now' : ''}${pin[i] ? ' is-full' : ''}`} aria-hidden="true">{pin[i] ? '•' : ''}</span>)}
      </label>
      <p className="sh-pin-err" id="sh-pin-err" role="alert">{busy ? C.checking : error}</p>
      <p className="sh-note" data-share="no-pin">{C.noPin(who)}</p>
    </div>
  );
}

/** Your name, then the form's own questions, then Send to whoever shared it. One group, no upload. */
function ShareForm({ token, view, who, toast, onSent, onPin, onClosed, onFull }) {
  const form = view?.form || { fields: [] };
  const kept = readDraft(token);
  const [name, setName] = useState(() => String(kept?.name || ''));
  const [answers, setAnswers] = useState(() => (kept?.answers && typeof kept.answers === 'object' ? kept.answers : {}));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { writeDraft(token, name || Object.keys(answers).length ? { name, answers } : null); }, [token, name, answers]);
  const set = (fid, v) => { setAnswers(a => { const n = { ...a }; if (v === undefined) delete n[fid]; else n[fid] = v; return n; }); setErrors(e => { if (!e[fid]) return e; const n = { ...e }; delete n[fid]; return n; }); };
  const focus = (id) => setTimeout(() => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'center' }); el?.querySelector('input, textarea, button')?.focus({ preventScroll: true }); }, 40);
  const send = async () => {
    const errs = {};
    if (!name.trim()) errs.senderName = C.yourNameHint;
    for (const f of form.fields) { const v = answers[f.id]; const empty = v === undefined || (Array.isArray(v) ? !v.length : !String(v).trim()); if (f.required && empty) errs[f.id] = missingLine(f); }
    if (Object.keys(errs).length) { setErrors(errs); focus(errs.senderName ? 'sh-name' : qid(0, Object.keys(errs)[0])); return; }
    setBusy(true);
    const r = await appApi.shareSubmit(token, name.trim(), answers);
    setBusy(false);
    if (r.ok) { writeDraft(token, null); setAnswers({}); onSent(); return; }
    if (r.status === 401) { onPin(); return; }
    if (r.status === 404) { onClosed(); return; }
    if (r.status === 409) { onFull(); return; }
    if (r.status === 400 && Array.isArray(r.data?.missing) && r.data.missing.length) {
      const e2 = {}; for (const m of r.data.missing) { const f = form.fields.find(x => x.id === m.field); e2[m.field || 'senderName'] = f ? missingLine(f) : C.yourNameHint; }
      setErrors(e2); const first = r.data.missing[0].field; focus(first === 'senderName' || !first ? 'sh-name' : qid(0, first)); return;
    }
    toast.error(C.sendFailed);
  };
  return (
    <form className="sh-form" noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }}>
      {form.intro && <p className="sh-line">{form.intro}</p>}
      <div id="sh-name" className="fm-q"><Input id="sh-name-c" label={C.yourName} hint={errors.senderName ? undefined : C.yourNameHint} error={errors.senderName || undefined} required maxLength={80} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setErrors(x => ({ ...x, senderName: undefined })); }} /></div>
      {form.fields.map(f => <Question key={f.id} f={f} gi={0} value={answers[f.id]} onChange={(v) => set(f.id, v)} error={errors[f.id]} toast={toast} />)}
      <div className="sh-foot">
        <Button type="submit" full loading={busy} disabled={busy}>{busy ? C.sending : C.send(who)}</Button>
        <p className="sh-note">{C.draftKept}</p>
      </div>
    </form>
  );
}
