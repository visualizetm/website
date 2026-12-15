import { useRef, useState } from 'react';
import { Button, IconButton, Chip, Input, Icon, IconTile, ListRow, Sheet } from '../../ui';
import { FIELD_TYPES, FORM_CAPS, fieldTypeOf } from '../../shared/formFields';

/* Custom forms, the builder's question list (docs/FORMS-CONTRACT.md). Each question shows its type, its words (the label and an
 * optional hint), a Required or Optional chip, remove, and its place: a drag on the handle (the row follows the finger, the rows
 * under it make room) with Move up and Move down beside it, the visible equivalent. Multiple choice and Checkboxes edit their
 * options here. Add a question opens a sheet of the ten types. The list is the draft's `fields`; every change goes through
 * onChange(nextFields) and the page's autosave writes it through formsApi.patch, where sanitizeForm cleans it again. */

const TYPE_HINT = {
  short: 'One line, like a name', long: 'A few lines, like a change to make', choice: 'They pick one', checks: 'They tick any, or one box as a yes',
  date: 'A day', link: 'A web address', file: 'Photos or files, up to six', page: 'Which page of the site', color: 'A color', priority: 'Whenever, Soon or Urgent',
};
const GAP = 8; // the list's gap in px, var(--v-space-2): how far the other rows move to make room

const newId = () => `q${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 6)}`;
/** A new question of a type, the way sanitizeField would keep it. */
export function newField(type) {
  const f = { id: newId(), type, label: '', hint: '', required: false };
  if (type === 'choice') f.options = ['Option 1', 'Option 2'];
  if (type === 'checks') f.options = ['Option 1'];
  return f;
}
export const move = (list, from, to) => { const next = [...list]; const [x] = next.splice(from, 1); next.splice(to, 0, x); return next; };

export function TypeSheet({ open, onClose, onPick }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add a question" description="Pick the kind of answer you need." className="fb-type-sheet">
      <ul className="fb-types" data-forms="type-sheet">
        {FIELD_TYPES.map(t => (
          <li key={t.id}>
            <ListRow leading={<IconTile icon={t.icon} tone="neutral" size="sm" glow={false} />} title={t.label} subtitle={TYPE_HINT[t.id]} chevron={false} onClick={() => onPick(t.id)} className="fb-type" data-type={t.id} />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function Options({ f, name, onPatch }) {
  const opts = Array.isArray(f.options) ? f.options : [];
  const set = (k, v) => onPatch({ options: opts.map((o, i) => (i === k ? v : o)) });
  return (
    <fieldset className="fb-opts">
      <legend className="fb-opts-h">{f.type === 'checks' && opts.length === 1 ? 'The box (one box is a yes they must tick when it is required)' : 'Options'}</legend>
      {opts.map((o, k) => (
        <div key={k} className="fb-opt">
          <Input aria-label={`${name}, option ${k + 1}`} value={o} maxLength={FORM_CAPS.option} onChange={(e) => set(k, e.target.value)} className="fb-opt-in" />
          <IconButton icon="Trash01" label={`Remove option ${k + 1} of ${name}`} variant="ghost" disabled={opts.length <= 1} onClick={() => onPatch({ options: opts.filter((_, i) => i !== k) })} className="fb-opt-rm" />
        </div>
      ))}
      <Button variant="ghost" size="md" icon="Plus" disabled={opts.length >= FORM_CAPS.options} onClick={() => onPatch({ options: [...opts, `Option ${opts.length + 1}`] })} className="fb-opt-add">Add an option</Button>
    </fieldset>
  );
}

export default function BuilderQuestions({ fields, onChange, onAnnounce }) {
  const listRef = useRef(null);
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null); // { from, dy, over, h }
  const [typing, setTyping] = useState(false);
  const patch = (id, p) => onChange(fields.map(f => (f.id === id ? { ...f, ...p } : f)));
  const nameOf = (f, i) => f.label.trim() || `Question ${i + 1}`;
  const shift = (i, to) => { if (to < 0 || to >= fields.length) return; onChange(move(fields, i, to)); onAnnounce?.(`${nameOf(fields[i], i)} is now question ${to + 1} of ${fields.length}.`); };
  const remove = (i) => { const name = nameOf(fields[i], i); onChange(fields.filter((_, j) => j !== i)); onAnnounce?.(`${name} removed.`); };
  const add = (type) => { setTyping(false); onChange([...fields, newField(type)]); onAnnounce?.(`${fieldTypeOf(type)?.label || 'A question'} added as question ${fields.length + 1}.`); };

  /* The drag: pointer capture on the handle, so the row follows the finger or the mouse wherever it goes; on release the row lands
     where its middle is. Up and down stay the way to do it without a drag. */
  const start = (i) => (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rows = [...(listRef.current?.children || [])];
    const rects = rows.map(el => el.getBoundingClientRect());
    if (!rects[i]) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { from: i, y0: e.clientY, rects, over: i };
    setDrag({ from: i, dy: 0, over: i, h: rects[i].height + GAP });
  };
  const moveTo = (e) => {
    const d = dragRef.current; if (!d) return;
    const dy = e.clientY - d.y0;
    const r = d.rects[d.from]; const mid = r.top + r.height / 2 + dy;
    let over = d.from;
    d.rects.forEach((x, j) => { const m = x.top + x.height / 2; if (j < d.from && mid < m) over = Math.min(over, j); if (j > d.from && mid > m) over = Math.max(over, j); });
    d.over = over;
    setDrag({ from: d.from, dy, over, h: r.height + GAP });
  };
  const end = () => { const d = dragRef.current; dragRef.current = null; setDrag(null); if (d && d.over !== d.from) shift(d.from, d.over); };
  const offsetOf = (j) => {
    if (!drag) return undefined;
    if (j === drag.from) return { transform: `translateY(${drag.dy}px)`, zIndex: 2, transition: 'none' };
    if (drag.from < j && j <= drag.over) return { transform: `translateY(-${drag.h}px)` };
    if (drag.over <= j && j < drag.from) return { transform: `translateY(${drag.h}px)` };
    return undefined;
  };

  return (
    <div className="fb-qs">
      {fields.length === 0
        ? <p className="fb-hint fb-qs-none">No questions yet. Add the first one.</p>
        : (
          <ol className={`fb-qlist${drag ? ' is-dragging' : ''}`} ref={listRef}>
            {fields.map((f, i) => {
              const t = fieldTypeOf(f.type);
              const name = nameOf(f, i);
              return (
                <li key={f.id} className={`fb-q${drag?.from === i ? ' is-lifted' : ''}`} data-question={f.id} data-type={f.type} style={offsetOf(i)}>
                  <div className="fb-q-top">
                    <span className="fb-handle" aria-hidden="true" title="Drag to move" onPointerDown={start(i)} onPointerMove={moveTo} onPointerUp={end} onPointerCancel={end}><Icon icon="DotsGrid" size="var(--v-icon-sm)" /></span>
                    <span className="fb-q-type"><Icon icon={t?.icon || 'Type01'} size="var(--v-icon-sm)" /><span>{t?.label || 'Question'}</span></span>
                    <span className="fb-q-ctl">
                      <Chip label={f.required ? 'Required' : 'Optional'} selected={!!f.required} onClick={() => patch(f.id, { required: !f.required })} aria-label={`${f.required ? 'Required' : 'Optional'}, ${name}`} className="fb-req" />
                      <IconButton icon="ArrowUp" label={`Move ${name} up`} variant="ghost" disabled={i === 0} onClick={() => shift(i, i - 1)} className="fb-up" />
                      <IconButton icon="ArrowDown" label={`Move ${name} down`} variant="ghost" disabled={i === fields.length - 1} onClick={() => shift(i, i + 1)} className="fb-down" />
                      <IconButton icon="Trash01" label={`Remove ${name}`} variant="ghost" onClick={() => remove(i)} className="fb-rm" />
                    </span>
                  </div>
                  <Input label={`Question ${i + 1}`} value={f.label} placeholder="What do you want to ask?" maxLength={FORM_CAPS.label} onChange={(e) => patch(f.id, { label: e.target.value })} className="fb-q-label" />
                  <Input label="Hint" hint="Optional, shown under the question" value={f.hint || ''} maxLength={FORM_CAPS.hint} onChange={(e) => patch(f.id, { hint: e.target.value })} className="fb-q-hint" />
                  {(f.type === 'choice' || f.type === 'checks') && <Options f={f} name={name} onPatch={(p) => patch(f.id, p)} />}
                </li>
              );
            })}
          </ol>
        )}
      <Button variant="secondary" icon="Plus" disabled={fields.length >= FORM_CAPS.fields} onClick={() => setTyping(true)} className="fb-add">Add a question</Button>
      <TypeSheet open={typing} onClose={() => setTyping(false)} onPick={add} />
    </div>
  );
}

export const builderQuestionStyles = `
  .fb-qs { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .fb-qlist, .fb-types { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .fb-q { position: relative; display: flex; flex-direction: column; gap: var(--v-space-3); padding: var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2);
    transition: transform var(--v-dur-base) var(--v-ease-out), box-shadow var(--v-dur-base) var(--v-ease-out); min-width: 0; }
  .fb-q.is-lifted { box-shadow: var(--v-shadow-3); border-color: var(--v-border-strong); }
  .fb-qlist.is-dragging { user-select: none; }
  .fb-q-top { display: flex; align-items: center; flex-wrap: wrap; gap: var(--v-space-2); min-width: 0; }
  .fb-handle { display: inline-flex; align-items: center; justify-content: center; width: var(--v-tap); height: var(--v-tap); margin: calc(var(--v-space-2) * -1) 0 calc(var(--v-space-2) * -1) calc(var(--v-space-2) * -1);
    border-radius: var(--v-radius-sm); color: var(--v-text-3); cursor: grab; touch-action: none; flex: 0 0 auto; }
  .fb-handle:active { cursor: grabbing; color: var(--v-text); }
  .fb-q-type { display: inline-flex; align-items: center; gap: var(--v-space-1); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); min-width: 0; flex: 1 1 auto; }
  .fb-req { flex: 0 0 auto; margin-right: auto; }
  .fb-q-ctl { display: inline-flex; align-items: center; gap: var(--v-space-1); margin-left: auto; }
  @media (max-width: 520px) { .fb-q-ctl { flex: 1 1 100%; } }
  .fb-opts { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .fb-opts-h { padding: 0; margin-bottom: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text-2); }
  .fb-opt { display: flex; align-items: center; gap: var(--v-space-2); min-width: 0; }
  .fb-opt-in { flex: 1 1 auto; min-width: 0; }
  .fb-opt-add, .fb-add { align-self: flex-start; }
  @media (prefers-reduced-motion: reduce) { .fb-q { transition: none; } }
`;
