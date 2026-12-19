import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uiStyles, ToastProvider, useToast, Card, Button, Pill, EmptyState, ErrorState, SkeletonBlock, SkeletonText, Reveal, motionReduced } from '../../ui';
import { FORM_CAPS, sanitizeAnswers, sendLabel } from '../../shared/formFields';
import { safeHref } from '../../lib/safeUrl';
import { COPY } from '../../shared/copy';
import { appApi } from '../appApi';
import { previewPartUrl, previewGet } from '../previewApi';
import { usePortal } from '../portal/parts';
import { portalStyles } from '../portal/portal.styles';
import { Question, qid, missingLine } from './fields';
import { dueOf, groupFilled, linkOf, failLine, forgetFormsList, keptDraft, dropDraft, useDraftSave, chipWord } from './formsData';
import { formStyles } from './forms.styles';

const FC = COPY.clientApp.form;
const A = COPY.clientApp.asks;

/* Custom forms, the client's form screen at /forms/:id (custom forms job, subagent C; docs/FORMS-CONTRACT.md), and Rob's preview
 * at /preview/forms/:id (`api` and `readOnly`, outside the portal: it reads GET `api`, which answers exactly what the door's
 * form_get { id } answers, and draws the same form with no write control and one line saying so).
 *
 * Rob's preview of her whole app (`preview`, docs/PREVIEW-EXACT-DECISIONS.md) is not that page: inside the portal the form is
 * read from the admin read (`part=form`, the same 404 and 409) and drawn with every control exactly as for her. Typing works and
 * saves nothing (the autosave is off, no kept text); Send goes through the portal's post, which only shows the preview toast.
 *
 *   the head      the title, the intro, the Due pill, and in change mode the round line the door wrote (never computed here)
 *   the groups    one card per "Change 1" / "Answer 1" when the form lets them add another (Remove, with Undo), at most twenty
 *   the foot      Send {n} changes to Rob (sendLabel) and Done for now (saves first, then Home)
 *
 * The draft saves itself (portal asks job, part 2): form_save on the shared autosave rule (useDraftSave in formsData.js), the chip
 * beside the title saying Saving..., Saved or Not saved, retrying. Back and Done for now save first; a save that failed keeps the
 * text in memory and the next open of this form starts from it. A collect form she already sent (the door's `sent`) reopens with
 * her answers, does not save itself (Rob's copy never changes under him mid typing), and sends through Send changes (resend).
 *
 * A saved draft opens as it was saved; with none, the answers Rob already has (`prefill`) fill the first group. A send checks
 * the required questions here with the schema's own sanitizeAnswers, then the door checks again: a 400's `missing` marks each
 * question and scrolls to the first. After a send, the door's `line` is the toast and the app goes Home. */

let seq = 0;
const row = (a = {}) => ({ k: `g${++seq}`, a });
const firstOf = (el) => el?.querySelector('input:not([type=hidden]):not([disabled]), textarea, button:not([disabled])');

const groupsOf = (list) => (Array.isArray(list) ? list.filter(g => g && typeof g === 'object' && !Array.isArray(g)) : []);
/** A collect form she already sent, one time only: it reopens on her answers and sends through Send changes. */
const isResend = (view) => !!(view?.sent && view.form?.mode === 'collect' && !view.form.allowRepeat);

function initialRows(view, kept) {
  const max = view?.form?.allowRepeat ? FORM_CAPS.groups : 1;
  const draft = groupsOf(view?.draft?.groups);
  const sent = isResend(view) ? groupsOf(view.sent.groups) : [];
  const start = !isResend(view) && groupsOf(kept).length ? groupsOf(kept) : draft.length ? draft : sent;
  if (start.length) return start.slice(0, max).map(g => row({ ...g }));
  /* No draft: the answers Rob already has fill the first group, only where the form asks for them. */
  const ids = new Set((view?.form?.fields || []).map(f => f.id));
  const pre = Object.fromEntries(Object.entries(view?.prefill || {}).filter(([k, v]) => ids.has(k) && v !== undefined && v !== ''));
  return [row(pre)];
}

/** What a group sends: strings trimmed, a link given its scheme, empty answers dropped. */
function cleanGroup(form, g) {
  const out = {};
  for (const f of form.fields || []) {
    let v = g[f.id];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') { v = f.type === 'link' ? linkOf(v) : f.type === 'long' ? v.trim() : v.trim(); if (!v) continue; }
    if (Array.isArray(v) && !v.length) continue;
    out[f.id] = v;
  }
  return out;
}
const check = { url: (v) => safeHref(v), file: (v) => safeHref(v) };

function FormSkeleton() {
  return (
    <div className="pa-skel" aria-busy="true" aria-label="Loading the form" role="status">
      <Card className="pa-sec"><SkeletonBlock width="55%" height={22} /><SkeletonText lines={2} /></Card>
      <Card className="pa-sec"><SkeletonBlock width="30%" height={16} /><SkeletonBlock height={44} radius="var(--v-radius-md)" /><SkeletonBlock width="40%" height={16} /><SkeletonBlock height={96} radius="var(--v-radius-md)" /></Card>
      <SkeletonBlock height={48} radius="var(--v-radius-md)" />
    </div>
  );
}

function FormBody({ load, readOnly, preview = false, standalone, done }) {
  const toast = useToast();
  /* gone is the client's own closed form (the door's 409); elsewhere is a form this account cannot open (the one 404: another
     client's, a draft, or none), told as not on this account with a way to sign out, never as closed. */
  const [status, setStatus] = useState('loading'); // loading | ready | failed | gone | elsewhere
  const [leaving, setLeaving] = useState(false);
  const [view, setView] = useState(null);
  const [rows, setRows] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [gen, setGen] = useState(0);
  const [focusKey, setFocusKey] = useState('');
  const rootRef = useRef(null);

  const form = view?.form;
  const resend = isResend(view);
  const groups = useMemo(() => (form ? rows.map(x => cleanGroup(form, x.a)) : []), [form, rows]);
  const draftSave = useDraftSave({
    id: form?.id || '', groups, on: status === 'ready' && !readOnly && !preview && !resend && !!done.home, post: done.post,
    onRefused: (r) => {
      if (r.status === 409 && r.data?.error === 'closed') { forgetFormsList(); setStatus('gone'); }
      else if (r.status === 409) { forgetFormsList(); toast.info('You already answered this one. Thank you.'); done.home?.(); }
      else if (r.status === 404) setStatus('elsewhere');
      else toast.error(failLine(r));
    },
    onLeft: done.refresh,
  });
  const { base } = draftSave;

  useEffect(() => {
    let live = true;
    load().then((r) => {
      if (!live) return;
      if (r.ok && r.data?.form) {
        const f = r.data.form;
        const kept = readOnly || preview ? null : keptDraft(f.id);
        const next = initialRows(r.data, kept);
        /* What the door holds: its draft, or what opened (a prefill or her sent answers) so nothing saves until she types; kept text
           that differs from the door's draft saves at once. */
        const held = groupsOf(r.data.draft?.groups);
        base(kept && !isResend(r.data) ? (held.length ? held.map(g => cleanGroup(f, g)) : null) : next.map(x => cleanGroup(f, x.a)));
        setView(r.data); setRows(next); setErrors({}); setStatus('ready');
      }
      else if (r.status === 404) setStatus(readOnly ? 'gone' : 'elsewhere');
      else if (r.status === 409) setStatus('gone');
      else if (r.status !== 401) setStatus('failed');
    });
    return () => { live = false; };
  }, [load, gen, readOnly, preview, base]);

  /* A question the door said is missing, or a group just added: scroll to it and put the focus in it. */
  useEffect(() => {
    if (!focusKey) return undefined;
    const t = setTimeout(() => {
      const el = rootRef.current?.querySelector(`#${CSS.escape(focusKey)}`) || document.getElementById(focusKey);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
      firstOf(el)?.focus({ preventScroll: true });
      setFocusKey('');
    }, 60);
    return () => clearTimeout(t);
  }, [focusKey]);

  const change = form?.mode === 'change';
  const repeat = !!form?.allowRepeat;
  const filled = rows.filter(r => groupFilled(r.a)).length;
  const n = Math.max(1, filled);
  const due = useMemo(() => dueOf(form?.dueAt), [form?.dueAt]);
  const hasRequired = (form?.fields || []).some(f => f.required);
  const word = change ? 'change' : 'answer';

  const setAnswer = (k, gi, fid, v) => {
    setRows(list => list.map(r => (r.k === k ? { ...r, a: (() => { const a = { ...r.a }; if (v === undefined) delete a[fid]; else a[fid] = v; return a; })() } : r)));
    setErrors(e => { const key = `${gi}:${fid}`; if (!e[key]) return e; const next = { ...e }; delete next[key]; return next; });
  };
  const add = () => {
    if (rows.length >= FORM_CAPS.groups) return;
    const r = row(); setRows(list => [...list, r]); setErrors({});
    setFocusKey(`fm-g-${rows.length}`);
  };
  const remove = (gi) => {
    const gone = rows[gi]; if (!gone) return;
    setRows(list => list.filter(r => r.k !== gone.k)); setErrors({});
    if (groupFilled(gone.a)) toast.undo(`${change ? 'Change' : 'Answer'} ${gi + 1} removed.`, () => setRows(list => { const next = list.slice(); next.splice(Math.min(gi, next.length), 0, gone); return next.slice(0, FORM_CAPS.groups); }));
  };

  const markMissing = (missing, indexOf) => {
    const errs = {}; let first = '';
    for (const m of missing) {
      if (!m.field) continue;
      const gi = indexOf(m.group);
      const f = form.fields.find(x => x.id === m.field);
      errs[`${gi}:${m.field}`] = f ? missingLine(f) : 'Answer this one to send.';
      if (!first) first = qid(gi, m.field);
    }
    setErrors(errs);
    if (first) setFocusKey(first);
    else toast.error('Answer at least one question first.');
  };

  const send = async () => {
    if (busy) return;
    /* Wholly empty groups past the first are left out; the door's group numbers map back to these. */
    const picked = rows.map((r, i) => ({ i, g: cleanGroup(form, r.a) })).filter((x, j) => j === 0 || Object.keys(x.g).length);
    const list = picked.length > 1 && !Object.keys(picked[0].g).length ? picked.slice(1) : picked;
    const indexOf = (g) => list[g]?.i ?? g;
    const local = sanitizeAnswers(form, list.map(x => x.g), { strict: true, check });
    if (!local.ok) { markMissing(local.missing, indexOf); return; }
    setBusy('send');
    await draftSave.hold(); // no autosave may land after the send and turn what she sent back into a draft
    const r = await done.post({ action: 'form_submit', id: form.id, groups: list.map(x => x.g), ...(resend ? { resend: true } : {}) });
    setBusy('');
    if (!r.ok) draftSave.release();
    if (r.preview) return; // Rob's preview: the post showed its toast, nothing was sent
    if (r.ok) { draftSave.settle(); dropDraft(form.id); forgetFormsList(); toast.success(r.data?.line || 'Sent. Thank you.'); done.home(); return; }
    if (r.status === 400 && Array.isArray(r.data?.missing) && r.data.missing.length) { markMissing(r.data.missing, indexOf); return; }
    if (r.status === 409 && r.data?.error === 'closed') { forgetFormsList(); setStatus('gone'); return; }
    if (r.status === 409) { forgetFormsList(); toast.info('You already answered this one. Thank you.'); done.home(); return; }
    if (r.status === 404) { setStatus('elsewhere'); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  /* Done for now: save first, then Home. A save that does not land keeps the text on this phone for the next open. */
  const later = async () => {
    if (busy) return;
    /* Rob's preview: nothing saves, so the toast says so instead of Saved, then Home as for her. */
    if (preview) { done.inert?.('send'); done.home(); return; }
    setBusy('save');
    const ok = await draftSave.flush();
    setBusy('');
    /* A 401 has already sent the device to Sign in with this form kept as its next path: going Home now would lose it. */
    if (ok === 'signedout') return;
    /* The door said no (closed, not hers, already answered): onRefused has already chosen the screen and the words. */
    if (ok === 'refused') return;
    forgetFormsList();
    if (ok) toast.success(A.doneSaved); else toast.info(A.doneKept);
    done.home();
  };

  const Title = standalone ? 'h1' : 'h2';
  const Sub = standalone ? 'h2' : 'h3';
  let body;
  if (status === 'loading') body = <FormSkeleton />;
  else if (status === 'failed') body = <ErrorState title="I could not load this form." description="Check your connection and try again." onRetry={() => { setStatus('loading'); setGen(g => g + 1); }} className="pa-error" />;
  /* The kit's EmptyState takes { label, onClick }: the closed card used to pass a Button element, which drew an empty button. */
  else if (status === 'gone') body = <Card className="pa-sec" data-forms="closed"><EmptyState size="sm" icon="ClipboardCheck" title={FC.closed.title} description={FC.closed.lead} action={done.home && !readOnly ? { label: FC.closed.home, onClick: done.home } : null} /></Card>;
  else if (status === 'elsewhere') {
    const signOut = async () => { if (leaving) return; if (preview) { done.inert?.('signOut'); return; } setLeaving(true); await appApi.signOut(); done.signOut(); };
    const live = done.home && !readOnly;
    body = (
      <Card className="pa-sec" data-forms="wrong-account">
        <EmptyState size="sm" icon="User01" title={FC.elsewhere.title} description={FC.elsewhere.lead}
          action={live ? { label: FC.elsewhere.home, onClick: done.home } : null}
          secondary={live && done.signOut ? { label: leaving ? FC.elsewhere.signingOut : FC.elsewhere.signOut, onClick: signOut } : null} />
      </Card>
    );
  }
  else body = (
    <div className="pa-stack fm" ref={rootRef} data-forms="form" data-form-id={form.id} data-mode={form.mode}>
      <Card as="section" className="pa-sec fm-head" aria-labelledby="fm-title">
        <div className="fm-title-row">
          <Title className="fm-title" id="fm-title">{form.title}</Title>
          {!readOnly && !resend && <span className={`fm-chip is-${draftSave.status}`} data-forms="save-chip" data-save={draftSave.status} role="status" aria-live="polite">{chipWord(draftSave.status)}</span>}
        </div>
        {resend && !readOnly && <p className="pa-line" data-forms="sent-line">{A.sentLine}</p>}
        {form.intro && <p className="pa-line">{form.intro}</p>}
        {(due || (change && view.round?.line)) && (
          <div className="fm-meta">
            {due && <Pill tone={due.tone} label={due.label} icon="Calendar" size="sm" />}
            {change && view.round?.line && <p className={`fm-round${view.round.over ? ' is-over' : ''}`} data-round>{view.round.line}</p>}
          </div>
        )}
        {hasRequired && !readOnly && <p className="fm-note">Questions marked <span aria-hidden="true">*</span><span className="v-sr-only">required</span> need an answer.</p>}
      </Card>

      {rows.map((r, gi) => (
        <Card as="section" key={r.k} className="pa-sec fm-group" id={`fm-g-${gi}`} data-group={gi} aria-labelledby={`fm-g-${gi}-h`}>
          <div className="pa-sec-head">
            <Sub className={`pa-sec-h${repeat ? '' : ' v-sr-only'}`} id={`fm-g-${gi}-h`}>{repeat ? `${change ? 'Change' : 'Answer'} ${gi + 1}` : 'Your answers'}</Sub>
            {repeat && rows.length > 1 && !readOnly && <Button variant="ghost" icon="Trash01" className="fm-remove" onClick={() => remove(gi)} aria-describedby={`fm-g-${gi}-h`}>Remove</Button>}
          </div>
          {(form.fields || []).map(f => (
            <Question key={f.id} f={f} gi={gi} value={r.a[f.id]} onChange={(v) => setAnswer(r.k, gi, f.id, v)} error={errors[`${gi}:${f.id}`]} pages={view.pages || []} readOnly={readOnly} inert={preview ? done.inert : null} toast={toast} headingLevel={standalone ? 'h3' : 'h4'} />
          ))}
        </Card>
      ))}

      {repeat && !readOnly && rows.length < FORM_CAPS.groups && (
        <Button variant="secondary" icon="Plus" full className="fm-add" onClick={add}>{change ? 'Add another change' : 'Add another answer'}</Button>
      )}
      {repeat && !readOnly && rows.length >= FORM_CAPS.groups && <p className="fm-note">That is twenty, the most one form takes. Send these and I will open another.</p>}

      {!readOnly && (
        <div className="fm-foot">
          <Button full size="lg" icon="Send01" loading={busy === 'send'} disabled={!!busy && busy !== 'send'} onClick={send}>{resend ? A.sendChanges : sendLabel(form, n)}</Button>
          {resend
            ? <Button full variant="secondary" disabled={!!busy} onClick={() => done.home()}>{A.doneForNow}</Button>
            : <Button full variant="secondary" loading={busy === 'save'} disabled={!!busy && busy !== 'save'} onClick={later}>{A.doneForNow}</Button>}
          {repeat && filled > 1 && <p className="fm-note" aria-live="polite">{filled} {word}s ready.</p>}
        </div>
      )}
    </div>
  );
  return body;
}

/** In the portal: the door's form_get { id }, and its writes. In Rob's preview the form comes from the admin read (`part=form`),
 *  always fresh, and every write goes through the portal's post (the preview toast, nothing sent). */
function PortalForm({ id, portal }) {
  const { api, post, go, reload, onSignedOut, readOnly: preview, inert } = portal;
  const load = useCallback(() => (preview ? previewGet(previewPartUrl(api, 'form', { form: id })) : post({ action: 'form_get', id })), [preview, api, post, id]);
  const done = useMemo(() => ({ post, home: () => { reload(); go('/', { replace: true }); }, refresh: reload, signOut: onSignedOut || null, inert: preview ? inert : null }), [post, go, reload, onSignedOut, preview, inert]);
  return (
    <>
      <FormBody load={load} preview={!!preview} done={done} standalone={false} />
      <style>{formStyles}</style>
    </>
  );
}

/** Rob's preview: GET `api` (the door's own answer for this form), no write control, one line saying so. */
function PreviewForm({ api }) {
  const load = useCallback(async () => {
    try {
      const r = await fetch(api, { cache: 'no-store', credentials: 'same-origin' });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    } catch { return { ok: false, status: 0, data: {} }; }
  }, [api]);
  const done = useMemo(() => ({ post: async () => ({ ok: false, status: 403, data: {} }), home: null }), []);
  return (
    <div className="lay-root pa-root is-focused fm-preview" data-v-type="crm" data-v-theme="dark" data-preview="true">
      <div className="pa-col">
        <aside className="pa-preview" aria-label="Preview"><p className="pa-preview-text">Your preview of this form as the client sees it. Nothing here saves or sends.</p></aside>
        <main className="pa-main" aria-label="Form preview">
          <Reveal className="pa-screen"><FormBody load={load} readOnly done={done} standalone /></Reveal>
        </main>
      </div>
      <style>{uiStyles + portalStyles + formStyles}</style>
    </div>
  );
}

export default function FormScreen({ id = '', api = '', readOnly = false }) {
  const portal = usePortal();
  if (api && (!portal || readOnly)) return <ToastProvider><PreviewForm api={api} /></ToastProvider>;
  if (!portal) return null;
  return <PortalForm id={id} portal={portal} />;
}
