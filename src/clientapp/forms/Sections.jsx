import { useEffect, useId, useMemo, useState } from 'react';
import { Icon } from '../../ui';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { Question } from './fields';
import { answerFilled } from './formCore';

/* A form's sections (inline forms job; portal next, docs/portal-approved/SPEC.md section 7), drawn the same on a page Rob built
 * (InlineForm.jsx) and on the full screen (FormScreen.jsx). Over six questions each heading field starts a section: one button
 * row (its title, "2 of 3", the chevron) over its questions, one open at a time, the first with a question unanswered open when
 * the form opens. Six questions or fewer, or a form with no headings, show every question at once. */
const IF = COPY.clientApp.inlineForm;

/** The sections of one form, or null when it shows every question at once. */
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
const countOf = (s, a) => ({ answered: s.fields.filter(f => answerFilled(a?.[f.id])).length, total: s.fields.length });

/** Which section is open, over the form's own state (useFormState): { sections, open, setOpen }. `off` shows every question. */
export function useSections(st, { off = false } = {}) {
  const { form, view, rows, focusKey, qidOf, gidOf } = st;
  const sections = useMemo(() => (form && !off ? sectionsOf(form.fields) : null), [form, off]);
  const [open, setOpen] = useState('');
  useEffect(() => {
    if (!view || !sections) { setOpen(''); return; }
    const a = rows[0]?.a || {};
    const at = sections.findIndex(s => { const c = countOf(s, a); return c.answered < c.total; });
    setOpen(at > -1 ? `0:${at}` : '');
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps -- once per load: their typing never moves the open section
  /* A question the check says is missing opens its section first, so the form can scroll to it and focus it. A group they just added
     opens on its first section. */
  useEffect(() => {
    if (!focusKey || !sections) return;
    rows.forEach((r, gi) => { if (gidOf(gi) === focusKey) setOpen(`${gi}:0`); });
    rows.forEach((r, gi) => sections.forEach((s, si) => { if (s.fields.some(x => qidOf(gi, x.id) === focusKey)) setOpen(`${gi}:${si}`); }));
  }, [focusKey]); // eslint-disable-line react-hooks/exhaustive-deps -- only when a new question is asked for
  return { sections, open, setOpen };
}

/** One group of answers: its sections, or every question. */
export default function Fields({ st, secs, r, gi, scope = '', readOnly = false, inert = null, headingLevel = 'h3' }) {
  const uid = useId();
  const { form, view, errors, toast } = st;
  const { sections, open, setOpen } = secs;
  const draw = (list) => list.map(q => (
    <Question key={q.id} f={q} gi={gi} scope={scope} value={r.a[q.id]} onChange={(v) => st.setAnswer(r.k, gi, q.id, v)} error={errors[`${gi}:${q.id}`]} pages={view.pages || []} readOnly={readOnly} inert={inert} toast={toast} headingLevel={headingLevel} progress onUploading={st.onUploading} />
  ));
  if (!sections) return draw(form.fields || []);
  return (
    <div className="fm-secs">
      {sections.map((s, si) => {
        const key = `${gi}:${si}`; const isOpen = open === key; const pid = `${uid}-s${gi}-${si}`;
        const c = countOf(s, r.a);
        const bad = s.fields.some(x => errors[`${gi}:${x.id}`]);
        return (
          <div key={s.id} className={`fm-sec${isOpen ? ' is-open' : ''}`} data-section={si}>
            <button type="button" className={`fm-sec-row${bad ? ' has-error' : ''}`} aria-expanded={isOpen} aria-controls={pid} onClick={() => setOpen(o => (o === key ? '' : key))} data-forms="section">
              <span className="fm-sec-title">{s.title}</span>
              {bad && <><Icon icon="AlertTriangle" size="var(--v-icon-sm)" className="fm-sec-bad" aria-hidden="true" /><span className="v-sr-only">{COPY.clientApp.built.missingHere}</span></>}
              <span className="fm-sec-n" data-count={`${c.answered}/${c.total}`}>{IF.section(c.answered, c.total)}</span>
              <Icon icon={isOpen ? 'ChevronUp' : 'ChevronDown'} size={18} className="fm-sec-chev" aria-hidden="true" />
            </button>
            <div id={pid} className="fm-sec-body" hidden={!isOpen} role="group" aria-label={s.title}>{isOpen && draw(s.fields)}</div>
          </div>
        );
      })}
    </div>
  );
}
