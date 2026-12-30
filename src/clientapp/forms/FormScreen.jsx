import { useCallback, useMemo, useState } from 'react';
import { ToastProvider, Card, Button, Pill, EmptyState, ErrorState, ProgressBar, Reveal } from '../../ui';
import { appUiStyles } from '../../ui/appStyles';
import { FORM_CAPS, sendLabel } from '../../shared/formFields';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { signOut } from '../signOut';
import { previewPartUrl, previewGet } from '../previewApi';
import { usePortal } from '../portal/parts';
import { portalStyles } from '../portal/portal.styles';
import DoneScreen from '../portal/DoneScreen';
import { useGoHome } from '../portal/NextThing';
import { chipWord } from './formsData';
import { useFormState, FormSkeleton, UploadingNote } from './formCore';
import Fields, { useSections } from './Sections';
import { formStyles } from './forms.styles';
import '../icons';

const FC = COPY.clientApp.form;
const A = COPY.clientApp.asks;
const B = COPY.clientApp.built;
const IF = COPY.clientApp.inlineForm;

/* Custom forms, the client's form screen at /forms/:id (custom forms job, subagent C; docs/FORMS-CONTRACT.md), and Rob's preview
 * at /preview/forms/:id (`api` and `readOnly`, outside the portal: it reads GET `api`, which answers exactly what the door's
 * form_get { id } answers, and draws the same form with no write control and one line saying so).
 *
 * Rob's preview of her whole app (`preview`, docs/PREVIEW-EXACT-DECISIONS.md) is not that page: inside the portal the form is
 * read from the admin read (`part=form`, the same 404 and 409) and drawn with every control exactly as for her. Typing works and
 * saves nothing (the autosave is off, no kept text); Send goes through the portal's post, which only shows the preview toast.
 *
 *   the head      the title, the save chip, the intro, how far they are ("5 of 12 answered" over a bar), the Due pill, and in change
 *                 mode the round line the door wrote (never computed here)
 *   the groups    one card per "Change 1" / "Answer 1" when the form lets them add another (Remove, with Undo), at most twenty, each
 *                 in its sections, one open at a time (Sections.jsx, the same as on a page); Rob's form preview shows every question
 *   the foot      Send {n} changes to Rob (sendLabel), then Done for now under it (saves first, then Home), after the last section
 *   after a send  the Done screen with the door's own `line`, and Back to Home
 *
 * The draft saves itself (portal asks job, part 2): form_save on the shared autosave rule (useDraftSave in formsData.js), the chip
 * beside the title saying Saving..., Saved or Not saved, retrying. Back and Done for now save first; a save that failed keeps the
 * text in memory and the next open of this form starts from it. A collect form she already sent (the door's `sent`) reopens with
 * her answers, does not save itself (Rob's copy never changes under him mid typing), and sends through Send changes (resend).
 *
 * A saved draft opens as it was saved; with none, the answers Rob already has (`prefill`) fill the first group. A send checks
 * the required questions here with the schema's own sanitizeAnswers, then the door checks again: a 400's `missing` marks each
 * question, opens its section and scrolls to the first. */

/* The state, the load, the autosave, the check and the send are useFormState (formCore.jsx), the same code the form drawn on her
 * portal page uses (InlineForm.jsx, inline forms job); this file draws the full screen. */
function FormBody({ load, readOnly, preview = false, standalone, done, onSent = null }) {
  const st = useFormState({ load, readOnly, preview, done, onSent });
  const secs = useSections(st, { off: readOnly });
  const [leaving, setLeaving] = useState(false);
  const { status, view, form, rows, busy, draftSave, resend, change, repeat, filled, n, due, hasRequired, count, rootRef } = st;

  /* When it is due sits beside how far they are, as its row in Needs you says it ("5 of 12 answered · Due Wed"). Past due, and a form with
     nothing to count, keep the pill. */
  const beside = due && due.tone !== 'danger' && !readOnly && count.total > 0;
  const progress = [IF.answered(count.answered, count.total), beside ? due.label : ''].filter(Boolean).join(' \u00b7 ');
  const pill = beside ? null : due;

  const Title = standalone ? 'h1' : 'h2';
  const Sub = standalone ? 'h2' : 'h3';
  let body;
  if (status === 'loading') body = <FormSkeleton />;
  else if (status === 'failed') body = <ErrorState title="I could not load this form." description="Check your connection and try again." onRetry={st.retry} className="pa-error" />;
  /* The kit's EmptyState takes { label, onClick }: the closed card used to pass a Button element, which drew an empty button. */
  else if (status === 'gone') body = <Card className="pa-sec" data-forms="closed"><EmptyState size="sm" icon="ClipboardCheck" title={FC.closed.title} description={FC.closed.lead} action={done.home && !readOnly ? { label: FC.closed.home, onClick: done.home } : null} /></Card>;
  else if (status === 'elsewhere') {
    const leave = async () => { if (leaving) return; if (preview) { done.inert?.('signOut'); return; } setLeaving(true); if (await signOut('/api/portal', done.tell)) done.signOut(); else setLeaving(false); };
    const live = done.home && !readOnly;
    body = (
      <Card className="pa-sec" data-forms="wrong-account">
        <EmptyState size="sm" icon="User01" title={FC.elsewhere.title} description={FC.elsewhere.lead}
          action={live ? { label: FC.elsewhere.home, onClick: () => done.home() } : null}
          secondary={live && done.signOut ? { label: leaving ? FC.elsewhere.signingOut : FC.elsewhere.signOut, onClick: leave } : null} />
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
        {!readOnly && count.total > 0 && <ProgressBar className="fm-bar" size="sm" tone="progress" value={Math.round((count.answered / count.total) * 100)} label={progress} />}
        {(pill || (change && view.round?.line)) && (
          <div className="fm-meta">
            {pill && <Pill tone={due.tone} label={due.label} icon="Calendar" size="sm" />}
            {change && view.round?.line && <p className={`fm-round${view.round.over ? ' is-over' : ''}`} data-round>{view.round.line}</p>}
          </div>
        )}
        {hasRequired && !readOnly && <p className="fm-note">Questions marked <span aria-hidden="true">*</span><span className="v-sr-only">required</span> need an answer.</p>}
      </Card>

      {rows.map((r, gi) => (
        <Card as="section" key={r.k} className={`pa-sec fm-group${secs.sections ? ' fm-inline' : ''}`} id={`fm-g-${gi}`} data-group={gi} aria-labelledby={`fm-g-${gi}-h`}>
          {!repeat ? <Sub className="pa-sec-h v-sr-only" id={`fm-g-${gi}-h`}>Your answers</Sub> : <div className="pa-sec-head">
            <Sub className="pa-sec-h" id={`fm-g-${gi}-h`}>{`${change ? 'Change' : 'Answer'} ${gi + 1}`}</Sub>
            {rows.length > 1 && !readOnly && <Button variant="ghost" icon="Trash01" className="fm-remove" onClick={() => st.remove(gi)} aria-describedby={`fm-g-${gi}-h`}>Remove</Button>}
          </div>}
          <Fields st={st} secs={secs} r={r} gi={gi} readOnly={readOnly} inert={preview ? done.inert : null} headingLevel={standalone ? 'h3' : 'h4'} />
        </Card>
      ))}

      {repeat && !readOnly && rows.length < FORM_CAPS.groups && (
        <Button variant="secondary" icon="Plus" full className="fm-add" onClick={st.add}>{change ? 'Add another change' : 'Add another answer'}</Button>
      )}
      {repeat && !readOnly && rows.length >= FORM_CAPS.groups && <p className="fm-note">{B.full}</p>}
      {repeat && !readOnly && filled > 1 && <p className="fm-note" aria-live="polite">{B.ready(filled, change)}</p>}

      {!readOnly && (
        <div className="fm-foot" role="group" aria-label={B.barLabel}>
          <UploadingNote on={st.uploading} />
          <Button full size="lg" icon="Send01" loading={busy === 'send'} disabled={st.uploading || (!!busy && busy !== 'send')} onClick={st.send} data-forms="send">{resend ? A.sendChanges : sendLabel(form, n)}</Button>
          <Button full variant="secondary" loading={busy === 'save'} disabled={!!busy && busy !== 'save'} onClick={st.later}>{A.doneForNow}</Button>
          <p className="fm-keeps">{A.keeps}</p>
        </div>
      )}
    </div>
  );
  return body;
}

/** In the portal: the door's form_get { id }, and its writes. In Rob's preview the form comes from the admin read (`part=form`),
 *  always fresh, and every write goes through the portal's post (the preview toast, nothing sent). */
function PortalForm({ id, portal }) {
  const { api, post, reload, client, onSignedOut, toast, readOnly: preview, inert } = portal;
  const goHome = useGoHome();
  const [sent, setSent] = useState(null); // the door's line, once the form is in
  const load = useCallback(() => (preview ? previewGet(previewPartUrl(api, 'form', { form: id })) : post({ action: 'form_get', id })), [preview, api, post, id]);
  const done = useMemo(() => ({ post, home: (say) => { reload(); goHome(say); }, refresh: reload, signOut: onSignedOut || null, tell: toast.error, inert: preview ? inert : null }), [post, goHome, reload, onSignedOut, toast, preview, inert]);
  /* The portal reads the door as the Done screen lands, so Home is already up to date when they get there. */
  const onSent = useCallback((r) => { setSent(String(r.data?.line || B.thanksLine)); reload(); }, [reload]);
  if (sent !== null) return <DoneScreen title={B.thanks(client?.firstName)} line={sent} icon="Check" />;
  return (
    <>
      <FormBody load={load} preview={!!preview} done={done} standalone={false} onSent={onSent} />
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
      <style>{appUiStyles + portalStyles + formStyles}</style>
    </div>
  );
}

export default function FormScreen({ id = '', api = '', readOnly = false }) {
  const portal = usePortal();
  if (api && (!portal || readOnly)) return <ToastProvider><PreviewForm api={api} /></ToastProvider>;
  if (!portal) return null;
  return <PortalForm id={id} portal={portal} />;
}
