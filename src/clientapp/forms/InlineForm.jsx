import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Card, Button, Pill, Icon, ErrorState, SkeletonBlock, SkeletonText, motionReduced } from '../../ui';
import { FORM_CAPS, sendLabel } from '../../shared/formFields';
import { COPY } from '../../shared/copy';
import { previewPartUrl, previewGet } from '../previewApi';
import { usePortal } from '../portal/parts';
import { Question } from './fields';
import { chipWord, cachedView, keepView } from './formsData';
import { useFormState, answerFilled } from './formCore';
import { memo } from '../memory';
import { formStyles } from './forms.styles';

const IF = COPY.clientApp.inlineForm;
const A = COPY.clientApp.asks;

/* A form drawn and answered right on her portal page (inline forms job, spec section 2). The form block draws this instead of a
 * button into the form screen; it is the same form: useFormState (the load, the groups, form_save on the shared autosave, the
 * check, the send) and Question for every field, the code FormScreen draws from.
 *
 *   the top      the title, Rob's words, the intro, "n of m answered" and the save chip (Saving..., Saved, Not saved, retrying)
 *   sections     over six questions, each heading field starts a section: a button row (its title and "2 of 4") that opens its
 *                questions in place, one open at a time, the first section with a question unanswered open at the start. Six
 *                questions or fewer are all shown, with no sections
 *   the foot     Send to Rob (Send changes on a collect form she sent), and a quiet Open full screen into /forms/:id
 *
 * Her own entry on a collect form with Collected (entry): titled Add yours, one group, no Add another; after a send it starts
 * again empty for the next one. A change form keeps its round line and its groups. Rob's preview draws all of it from the admin
 * read (part=form): typing works, nothing saves (the autosave is off), Send is the preview toast. On a computer the block sits in
 * the main column (a form block is a left block, blockColumn) and its questions keep to one column 640px wide.
 *
 * Main's Needs you opens a placed form by its business's Home with the form scrolled into view: wantForm() before the move, and
 * the block that holds that form (or that block id) takes it once it has loaded. */

const WANT = memo('form-want'); // { form, block } under 'it': the form Main's Needs you asked for, taken once
/** Main's Needs you: the next form block drawn for this form (or this block) scrolls itself into view. */
export const wantForm = (form, block = '') => { WANT.set('it', { form: String(form || ''), block: String(block || '') }); };
const takeWant = (formId, blockId) => {
  const want = WANT.get('it');
  if (!want) return false;
  const hit = (want.block && want.block === blockId) || (!want.block && want.form === formId) || (want.block && want.form === formId);
  if (hit) WANT.clear();
  return hit;
};

/** The sections of one form: null when it shows every question at once (six or fewer, or fewer than two sections). */
export function sectionsOf(fields) {
  const list = Array.isArray(fields) ? fields : [];
  if (list.filter(f => f && f.type !== 'heading').length <= 6) return null;
  const out = []; let cur = null;
  for (const f of list) {
    if (!f) continue;
    if (f.type === 'heading') { cur = { id: f.id, title: f.label || '', fields: [] }; out.push(cur); continue; }
    if (!cur) { cur = { id: 'start', title: IF.firstSection, fields: [] }; out.push(cur); }
    cur.fields.push(f);
  }
  const kept = out.filter(s => s.fields.length);
  return kept.length >= 2 ? kept : null;
}
const sectionCount = (s, a) => ({ answered: s.fields.filter(f => answerFilled(a?.[f.id])).length, total: s.fields.length });

function InlineSkeleton({ title }) {
  return (
    <Card as="section" className="pa-sec fm-inline" data-block="form" data-inline="loading" aria-busy="true" aria-label={`${title}: ${IF.loading}`}>
      <SkeletonBlock width="55%" height={22} />
      <SkeletonText lines={2} />
      <SkeletonBlock height={44} radius="var(--v-radius-md)" />
      <SkeletonBlock height={44} radius="var(--v-radius-md)" />
      <SkeletonBlock height={48} radius="var(--v-radius-md)" />
    </Card>
  );
}

/**
 * b        the form block (its id, Rob's title and words)
 * f        the door's row for the form (data.forms)
 * entry    her own entry on a collect form with Collected: titled Add yours, one group
 * primary  this block owns the screen's one filled button
 */
export default function InlineForm({ b, f, entry = false, primary = false }) {
  const { api, post, go, reload, onSignedOut, readOnly: preview, inert } = usePortal();
  const id = f.id;
  const load = useCallback(async () => {
    if (preview) return previewGet(previewPartUrl(api, 'form', { form: id }));
    const hit = cachedView(api, id);
    if (hit) return { ok: true, status: 200, data: hit };
    const r = await post({ action: 'form_get', id });
    if (r.ok && r.data?.form) keepView(api, id, r.data);
    return r;
  }, [preview, api, post, id]);
  /* home: after a refusal (already answered) the page reads the door again; the screen stays where it is. */
  const done = useMemo(() => ({ post, home: () => reload(), refresh: reload, signOut: onSignedOut || null, inert: preview ? inert : null }), [post, reload, onSignedOut, preview, inert]);
  const scope = `fb${String(b.id).replace(/[^A-Za-z0-9_-]/g, '')}`;
  const refetchRef = useRef(null);
  const onSent = useCallback(() => { reload(); refetchRef.current?.(); }, [reload]);
  const st = useFormState({ load, preview: !!preview, done, scope, onSent });
  refetchRef.current = st.refetch;
  const { toast, status, view, form, rows, errors, busy, draftSave, resend, change, due, hasRequired, count, rootRef } = st;
  const uid = useId();
  const hid = `${scope}-h`;
  const title = entry ? IF.addYours : (b.title || f.title || form?.title || '');

  /* One section open at a time, the first with a question unanswered open at the start (and again after each load). */
  const sections = useMemo(() => (form ? sectionsOf(form.fields) : null), [form]);
  const [open, setOpen] = useState('');
  useEffect(() => {
    if (!view || !sections) { setOpen(''); return; }
    const a = rows[0]?.a || {};
    const at = sections.findIndex(s => { const c = sectionCount(s, a); return c.answered < c.total; });
    setOpen(at > -1 ? `0:${at}` : '');
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps -- once per load: her typing never moves the open section
  /* A question the check says is missing opens its section first, so the form can scroll to it and focus it. */
  useEffect(() => {
    if (!st.focusKey || !sections) return;
    rows.forEach((r, gi) => sections.forEach((s, si) => { if (s.fields.some(x => st.qidOf(gi, x.id) === st.focusKey)) setOpen(`${gi}:${si}`); }));
  }, [st.focusKey]); // eslint-disable-line react-hooks/exhaustive-deps -- only when a new question is asked for

  /* Main's Needs you asked for this form: once it has loaded, bring it into view and put the focus on its title. */
  useEffect(() => {
    if (status !== 'ready' || !takeWant(id, String(b.id))) return;
    const t = setTimeout(() => {
      const el = rootRef.current; if (!el) return;
      (el.closest('.fm-inline') || el).scrollIntoView({ block: 'start', behavior: motionReduced() ? 'auto' : 'smooth' });
      el.querySelector(`#${CSS.escape(hid)}`)?.focus({ preventScroll: true });
    }, 80);
    return () => clearTimeout(t);
  }, [status, id, b.id, hid, rootRef]);

  if (status === 'loading') return <><InlineSkeleton title={title} /><style>{formStyles}</style></>;
  /* Not open to her (the one 404) or closed: the block draws nothing, the way a form she cannot open never showed. */
  if (status === 'gone' || status === 'elsewhere') return null;
  if (status === 'failed') return (
    <Card as="section" className="pa-sec fm-inline" data-block="form" data-inline="failed" aria-labelledby={hid}>
      <h2 className="pa-sec-h" id={hid}>{title}</h2>
      <ErrorState title={IF.failed} description={IF.failedLine} onRetry={st.retry} className="pa-error" />
      <style>{formStyles}</style>
    </Card>
  );

  /* A change form she sent that takes one send only: nothing to answer here any more. */
  const closedOut = form.status === 'answered' && !form.allowRepeat && !resend;
  const showRepeat = st.repeat && !entry && !closedOut;
  const pages = view.pages || [];
  const drawFields = (r, gi, list) => list.map(q => (
    <Question key={q.id} f={q} gi={gi} scope={scope} value={r.a[q.id]} onChange={(v) => st.setAnswer(r.k, gi, q.id, v)} error={errors[`${gi}:${q.id}`]} pages={pages} inert={preview ? inert : null} toast={toast} headingLevel="h3" />
  ));
  const drawGroup = (r, gi) => {
    if (!sections) return drawFields(r, gi, form.fields || []);
    return (
      <div className="fm-secs">
        {sections.map((s, si) => {
          const key = `${gi}:${si}`; const isOpen = open === key; const pid = `${uid}-${scope}-s${gi}-${si}`;
          const c = sectionCount(s, r.a);
          const bad = s.fields.some(x => errors[`${gi}:${x.id}`]);
          return (
            <div key={s.id} className={`fm-sec${isOpen ? ' is-open' : ''}`} data-section={si}>
              <button type="button" className={`fm-sec-row${bad ? ' has-error' : ''}`} aria-expanded={isOpen} aria-controls={pid} onClick={() => setOpen(o => (o === key ? '' : key))} data-forms="section">
                <span className="fm-sec-title">{s.title}</span>
                <span className="fm-sec-n" data-count={`${c.answered}/${c.total}`}>{IF.section(c.answered, c.total)}</span>
                <Icon icon={isOpen ? 'ChevronUp' : 'ChevronDown'} size="var(--v-icon-sm)" className="fm-sec-chev" aria-hidden="true" />
              </button>
              <div id={pid} className="fm-sec-body" hidden={!isOpen} role="group" aria-label={s.title}>{isOpen && drawFields(r, gi, s.fields)}</div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Card as="section" className="pa-sec fm-inline" aria-labelledby={hid} data-block="form" data-inline="true" data-entry={entry ? 'true' : undefined}
      data-form-id={form.id} data-mode={form.mode} data-sections={sections ? sections.length : 0}>
      <div className="fm-inline-in" ref={rootRef}>
      <div className="fm-title-row">
        <h2 className="pa-sec-h fm-inline-h" id={hid} tabIndex={-1}>{title}</h2>
        {!resend && !closedOut && <span className={`fm-chip is-${draftSave.status}`} data-forms="save-chip" data-save={draftSave.status} role="status" aria-live="polite">{chipWord(draftSave.status)}</span>}
      </div>
      {!entry && b.text && <p className="pa-line pa-pre">{b.text}</p>}
      {closedOut ? <p className="pa-line" data-forms="sent-done">{IF.sentDone}</p> : <>
        {resend && <p className="pa-line" data-forms="sent-line">{A.sentLine}</p>}
        {form.intro && <p className="pa-line">{form.intro}</p>}
        {count.total > 0 && !entry && <p className="fm-count" data-forms="answered">{IF.answered(count.answered, count.total)}</p>}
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
              {drawGroup(r, gi)}
            </div>
          ))}
          {showRepeat && rows.length < FORM_CAPS.groups && (
            <Button variant="secondary" icon="Plus" className="fm-add" onClick={st.add}>{change ? 'Add another change' : 'Add another answer'}</Button>
          )}
        </div>

        <div className="fm-foot fm-inline-foot">
          <Button full size="lg" icon="Send01" variant={primary ? 'primary' : 'secondary'} loading={busy === 'send'} disabled={!!busy && busy !== 'send'} onClick={st.send} data-forms="send">
            {resend ? A.sendChanges : sendLabel(form, st.n)}
          </Button>
          <Button variant="ghost" className="fm-full" onClick={() => go(`/forms/${form.id}`)} data-forms="open-full">{IF.openFull}</Button>
        </div>
      </>}
      </div>
      <style>{formStyles}</style>
    </Card>
  );
}
