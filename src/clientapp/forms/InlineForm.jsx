import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Button, Pill, Icon, ErrorState, SkeletonBlock, SkeletonText } from '../../ui';
import { FORM_CAPS, sendLabel } from '../../shared/formFields';
import { needWords, newYorkDay } from '../../shared/portalNeeds';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { previewPartUrl, previewGet } from '../previewApi';
import { usePortal } from '../portal/parts';
import { chipWord, cachedView, keepView } from './formsData';
import { whose } from './formsList';
import { useFormState, UploadingNote } from './formCore';
import Fields, { useSections } from './Sections';
import { formStyles } from './forms.styles';
import '../icons';

const IF = COPY.clientApp.inlineForm;
const A = COPY.clientApp.asks;
const B = COPY.clientApp.built;

/* A form on a page Rob built (inline forms job; portal next, docs/portal-approved/SPEC.md section 7). It starts as one closed row:
 * the title, "6 of 12 answered" and Continue, from what the portal's own answer said, so a page with two forms reads neither. A
 * tap opens it in place, and only then is its form_get asked for, once: closed again it stays mounted and hidden, so the row's
 * count is live and opening it a second time reads nothing. Rob's Start open (block.startOpen) opens it as the page lands.
 *
 * It is the same form as the full screen: useFormState (the load, the groups, form_save on the shared autosave, the check, the
 * send) and Fields (its sections), the code FormScreen draws from. At the foot: Send to Rob (Send changes on a form they sent),
 * then Close and Open full screen. After a send the row closes and says "Sent. I have your answers.".
 *
 * `entry` is a form that gathers more than one answer (Testimonials): Add yours, one group, no Add another; after a send it stays
 * open and starts again empty. `after` is what sits under it once open: what is collected and the team link. Rob's preview draws
 * all of it from the admin read (part=form): typing works, nothing saves, Send is the preview toast. */

/** What a closed row says: { title, line, go, sent, still }. `still` is a form with nothing left to open. */
function rowWords({ b, f, entry, live, sent }) {
  const title = b.title || f.title || '';
  if (entry) {
    const c = f.collected || {};
    const line = [c.count > 0 ? B.collectedN(c.count) : '', c.team > 0 ? COPY.clientApp.portal.fromTeam(c.team) : ''].filter(Boolean).join(' \u00b7 ');
    return { title, line: line || (live.answered ? IF.answered(live.answered, live.total) : ''), go: live.answered ? B.go : IF.addYours };
  }
  if (sent) {
    const still = !f.repeat && !f.collect;
    return { title, line: still ? IF.sentDone : B.sent, go: f.repeat ? B.addAnother : B.look, sent: true, still };
  }
  const today = newYorkDay(Date.now());
  const w = needWords({ kind: f.kind === 'ask' ? 'ask' : 'form', label: f.title, answered: live.answered, total: live.total, estimateMin: f.estimateMin, due: f.due, pastDue: !!f.due && f.due < today }, { todayKey: today });
  return { title, line: w.line, go: w.verb, late: w.late };
}

/**
 * b        the form block (its id, Rob's title and words, startOpen)
 * f        the door's row for the form (data.forms)
 * entry    a form that gathers more than one answer: Add yours, then what is collected
 * primary  this block owns the screen's one filled button, once it is open
 * after    what sits under the open form, drawn only once it is open
 */
export default function InlineForm({ b, f, entry = false, primary = false, after = null }) {
  const { reload, toast } = usePortal();
  const [sentAt, setSentAt] = useState(null); // where the form stood when they sent it here, until the door says it was sent
  const sent = !entry && (f.state === 'sent' || sentAt === f.state);
  const [open, setOpen] = useState(() => b.startOpen === true && !sent);
  const [up, setUp] = useState(open); // mounted: once opened it stays, closed or not, until a send
  const [count, setCount] = useState(null); // the open form's own count, newer than the portal's answer
  const boxRef = useRef(null); const moved = useRef(false);
  const base = `fb${String(b.id).replace(/[^A-Za-z0-9_-]/g, '')}`;
  const live = up && count ? count : { answered: Number(f.answered) || 0, total: Number(f.total) || 0 };
  const w = rowWords({ b, f, entry, live, sent });
  const flip = (next) => { moved.current = true; if (next) setUp(true); setOpen(next); };
  useEffect(() => { if (f.state === 'sent') setSentAt(null); }, [f.state]);
  /* The row and the open form take each other's place, so the focus goes with them: into the form, or back onto the row. */
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const box = boxRef.current;
    ((open ? null : box?.querySelector('.frow')) || box)?.focus({ preventScroll: open });
  }, [open]);
  const onSent = () => {
    toast.success(B.sent);
    reload();
    if (entry) return;
    setSentAt(f.state); setCount(null); setUp(false); flip(false);
  };
  return (
    <div className="fm-block" ref={boxRef} tabIndex={-1} data-form-block={f.id} data-open={open}>
      {!open && (
        <Card as="section" className="pa-sec fm-inline fclosed" style={{ paddingBlock: 'var(--v-space-2)' }} aria-label={w.title} data-block="form" data-inline="closed" data-form-id={f.id} data-state={sent ? 'sent' : f.state}>
          <Row w={w} onOpen={w.still ? null : () => flip(true)} body={up ? `${base}-body` : undefined} />
        </Card>
      )}
      {up && (
        <div className="fm-open" id={`${base}-body`} hidden={!open}>
          <OpenForm b={b} f={f} entry={entry} scope={base} primary={primary} onSent={onSent} onClose={() => flip(false)} onCount={setCount} />
          {after}
        </div>
      )}
      <style>{formStyles}</style>
    </div>
  );
}

/** The closed row: one button, or plain words when there is nothing left to open. */
function Row({ w, onOpen, body }) {
  const inner = (
    <>
      <span className={`pa-ftile${w.sent ? ' is-ok' : ''}`} aria-hidden="true"><Icon icon={w.sent ? 'Check' : 'File06'} size={18} /></span>
      <span className="pa-row-text"><span className="pa-row-title">{w.title}</span>{w.line && <span className={`pa-row-line${w.late ? ' is-late' : ''}`} data-forms="answered">{w.line}</span>}</span>
    </>
  );
  if (!onOpen) return <div className="pa-row pa-row--static frow" data-forms="sent-done">{inner}</div>;
  return (
    <button type="button" className="pa-row frow" onClick={onOpen} aria-expanded="false" aria-controls={body} data-forms="open-row">
      {inner}
      <span className="frow-go">{w.go}</span>
      <Icon icon="ChevronRight" size={18} className="pa-chev" aria-hidden="true" />
    </button>
  );
}

function OpenForm({ b, f, entry, scope, primary, onSent, onClose, onCount }) {
  const { api, post, go, reload, onSignedOut, readOnly: preview, inert } = usePortal();
  const id = f.id;
  const load = useCallback(async () => {
    if (preview) return previewGet(previewPartUrl(api, 'form', { form: id }));
    const hit = cachedView(api, id);
    if (hit) return { ok: true, status: 200, data: hit };
    const me = whose(); const r = await post({ action: 'form_get', id });
    if (r.ok && r.data?.form && whose() === me) keepView(api, id, r.data);
    return r;
  }, [preview, api, post, id]);
  /* home: after a refusal (already answered) the page reads the door again; the screen stays where it is. */
  const done = useMemo(() => ({ post, home: () => reload(), refresh: reload, signOut: onSignedOut || null, inert: preview ? inert : null }), [post, reload, onSignedOut, preview, inert]);
  const refetchRef = useRef(null); const sentRef = useRef(null); sentRef.current = onSent;
  const landed = useCallback(() => { sentRef.current?.(); if (entry) refetchRef.current?.(); }, [entry]);
  const st = useFormState({ load, preview: !!preview, done, scope, onSent: landed });
  refetchRef.current = st.refetch;
  const { status, view, form, rows, busy, draftSave, resend, change, due, hasRequired, count, rootRef } = st;
  const secs = useSections(st);
  const hid = `${scope}-h`;
  const title = entry ? IF.addYours : (b.title || f.title || form?.title || '');
  const { answered, total } = count;
  useEffect(() => { if (status === 'ready') onCount({ answered, total }); }, [status, answered, total, onCount]);

  const gone = status === 'gone' || status === 'elsewhere';
  const card = { as: 'section', className: 'pa-sec fm-inline', 'data-block': 'form', 'data-form-id': id, 'data-entry': entry ? 'true' : undefined };
  const foot = (send) => (
    <div className="fm-foot fm-inline-foot">
      {send}
      <div className="fm-foot-links">
        <Button variant="ghost" onClick={() => { if (gone) reload(); onClose(); }} data-forms="close">{B.close}</Button>
        {send && <Button variant="ghost" className="fm-full" onClick={() => go(`/forms/${id}`)} data-forms="open-full">{IF.openFull}</Button>}
      </div>
    </div>
  );
  if (status === 'loading') return (
    <Card {...card} data-inline="loading" aria-busy="true" aria-label={`${title}: ${IF.loading}`}>
      <SkeletonBlock width="55%" height={22} />
      <SkeletonText lines={2} />
      {[44, 44, 48].map((h, i) => <SkeletonBlock key={i} height={h} radius="var(--v-radius-md)" />)}
    </Card>
  );
  /* Not open to them, or closed since the page was read: said in its place, and the page reads the door again on Close. */
  if (gone) {
    const said = COPY.clientApp.form[status === 'gone' ? 'closed' : 'elsewhere'];
    return <Card {...card} data-inline="gone" aria-labelledby={hid}><h2 className="pa-sec-h" id={hid}>{said.title}</h2><p className="pa-line">{status === 'gone' ? said.lead : B.goneLine}</p>{foot(null)}</Card>;
  }
  if (status === 'failed') return (
    <Card {...card} data-inline="failed" aria-labelledby={hid}>
      <h2 className="pa-sec-h" id={hid}>{title}</h2>
      <ErrorState title={IF.failed} description={IF.failedLine} onRetry={st.retry} className="pa-error" />
      {foot(null)}
    </Card>
  );

  const showRepeat = st.repeat && !entry;
  return (
    <Card {...card} data-inline="true" aria-labelledby={hid} data-mode={form.mode} data-sections={secs.sections ? secs.sections.length : 0}>
      <div className="fm-inline-in" ref={rootRef}>
        <div className="fm-title-row">
          <h2 className="pa-sec-h fm-inline-h" id={hid}>{title}</h2>
          {!resend && <span className={`fm-chip is-${draftSave.status}`} data-forms="save-chip" data-save={draftSave.status} role="status" aria-live="polite">{chipWord(draftSave.status)}</span>}
        </div>
        {!entry && b.text && <p className="pa-line pa-pre">{b.text}</p>}
        {resend && <p className="pa-line" data-forms="sent-line">{A.sentLine}</p>}
        {form.intro && <p className="pa-line">{form.intro}</p>}
        {total > 0 && !entry && <p className="fm-count" data-forms="answered">{IF.answered(answered, total)}</p>}
        {(due || (change && view.round?.line)) && (
          <div className="fm-meta">
            {due && <Pill tone={due.tone} label={due.label} icon="Calendar" size="sm" />}
            {change && view.round?.line && <p className={`fm-round${view.round.over ? ' is-over' : ''}`} data-round>{view.round.line}</p>}
          </div>
        )}
        {hasRequired && <p className="fm-note">Questions marked <span aria-hidden="true">*</span><span className="v-sr-only">required</span> need an answer.</p>}

        <div className="fm-qs">
          {rows.map((r, gi) => (
            <div key={r.k} className="fm-igroup" id={st.gidOf(gi)} data-group={gi}>
              {showRepeat && rows.length > 1 && (
                <div className="pa-sec-head">
                  <h3 className="fm-igroup-h" id={`${st.gidOf(gi)}-h`}>{`${change ? 'Change' : 'Answer'} ${gi + 1}`}</h3>
                  <Button variant="ghost" icon="Trash01" className="fm-remove" onClick={() => st.remove(gi)} aria-describedby={`${st.gidOf(gi)}-h`}>Remove</Button>
                </div>
              )}
              <Fields st={st} secs={secs} r={r} gi={gi} scope={scope} inert={preview ? inert : null} />
            </div>
          ))}
          {showRepeat && (rows.length < FORM_CAPS.groups
            ? <Button variant="secondary" icon="Plus" className="fm-add" onClick={st.add}>{change ? 'Add another change' : 'Add another answer'}</Button>
            : <p className="fm-note">{B.full}</p>)}
        </div>
        {foot(
          <>
            <UploadingNote on={st.uploading} />
            <Button full size="lg" icon="Send01" variant={primary ? 'primary' : 'secondary'} loading={busy === 'send'} disabled={st.uploading || (!!busy && busy !== 'send')} onClick={st.send} data-forms="send">
              {resend ? A.sendChanges : sendLabel(form, st.n)}
            </Button>
          </>,
        )}
      </div>
    </Card>
  );
}
