import { useRef, useState } from 'react';
import { Input, Textarea, Checkbox, Chip, Button, IconButton } from '../../ui';
import { FORM_CAPS, PRIORITIES, PRIORITY_LABEL } from '../../shared/formFields';
import { safeHref } from '../../lib/safeUrl';
import { cloudinaryEnabled, uploadToCloudinary, uploadUrl, validateUploadFile, ACCEPT_ATTR, UPLOAD_PRESET } from '../../lib/cloudinary';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { linkOf } from './formsData';
import '../icons';

/* Custom forms, one question as the client answers it (custom forms job, subagent C). Each of the ten question types drawn plainly
 * with the kit (and the section heading, a title with no control): short and long text, multiple choice as large options, checkboxes, a date, a link, photos (the uploadToCloudinary
 * path the portal's other uploads use, thumbnails, Remove, at most six), the page picker as chips (free text when Rob listed no
 * pages), a color with its hex, and priority as chips. `readOnly` (Rob's form preview page, /preview/forms/:id) draws the same
 * question with every control off and no upload. `inert` (Rob's preview of her whole app) draws every control as for her and
 * answers a photo upload with its toast: nothing uploads there. `progress` (the portal's forms, not the page shared by link) says how
 * far a photo is, from the browser's own upload progress. The wrapper carries the id the send scrolls to when the door says the question is missing. */

export const qid = (gi, fid) => `fm-q-${gi}-${fid}`;
const MISSING = 'Answer this one to send.';
const BT = COPY.clientApp.built;
export const missingLine = (f) => (f.type === 'checks' && f.required && f.options?.length === 1 ? 'Tick this to send.' : MISSING);

/** The label of a question drawn as a group (a legend), with the required star and its words for a screen reader. */
function Legend({ f, id }) {
  return (
    <legend className="fm-q-label" id={id}>
      {f.label}{f.required && <><span className="fm-req" aria-hidden="true"> *</span><span className="v-sr-only"> (required)</span></>}
    </legend>
  );
}

/** One photo up with how far it is: the same unsigned upload as uploadToCloudinary, over XMLHttpRequest, the one way a browser says
 *  how much has gone. Resolves { url } or { error }; the caller says one plain line either way. */
function uploadWithPercent(file, onPercent) {
  return new Promise((resolve) => {
    let xhr;
    try { xhr = new XMLHttpRequest(); } catch { resolve(uploadToCloudinary(file)); return; }
    const form = new FormData();
    form.append('file', file);
    form.append('upload_preset', UPLOAD_PRESET);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onPercent(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onerror = () => resolve({ error: 'network' });
    xhr.onload = () => {
      let url = '';
      try { url = xhr.status >= 200 && xhr.status < 300 ? JSON.parse(xhr.responseText)?.secure_url || '' : ''; } catch { /* not a picture's answer */ }
      resolve(url ? { url } : { error: String(xhr.status) });
    };
    xhr.open('POST', uploadUrl());
    xhr.send(form);
  });
}

function Photos({ value, onChange, readOnly, inert, toast, labelId, progress, onUploading }) {
  const list = (Array.isArray(value) ? value : []).filter(u => safeHref(u));
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(null); // { i, n, pct } while photos go up
  const fileRef = useRef(null);
  const room = FORM_CAPS.files - list.length;
  const pick = async (files) => {
    const chosen = Array.from(files || []).slice(0, Math.max(0, room));
    if (!chosen.length) return;
    setBusy(true); onUploading?.(1);
    const got = [];
    for (const [i, file] of chosen.entries()) {
      const bad = validateUploadFile(file);
      if (bad) { toast?.error(bad); break; }
      const say = (p) => setPct({ i: i + 1, n: chosen.length, pct: p });
      if (progress) say(0);
      const r = progress ? await uploadWithPercent(file, say) : await uploadToCloudinary(file);
      if (r.url) got.push(r.url);
      else { toast?.error('That photo did not upload. Try again, or a smaller one.'); break; }
    }
    setBusy(false); setPct(null);
    if (got.length) onChange([...list, ...got].slice(0, FORM_CAPS.files));
    onUploading?.(-1); // after the answer has them, so a send can never slip in between
  };
  return (
    <>
      {list.length > 0 && (
        <ul className="fm-files" aria-labelledby={labelId}>
          {list.map((u, i) => (
            <li key={`${u}-${i}`} className="fm-file">
              <span className="fm-thumb"><img src={safeHref(u)} alt={`Photo ${i + 1}`} width="88" height="88" loading="lazy" decoding="async" /></span>
              {!readOnly && <IconButton icon="XClose" label={`Remove photo ${i + 1}`} variant="secondary" tooltip={false} className="fm-file-x" onClick={() => onChange(list.filter((_, j) => j !== i))} />}
            </li>
          ))}
        </ul>
      )}
      {readOnly ? (!list.length && <p className="fm-q-hint">No photo yet.</p>) : cloudinaryEnabled ? (
        room > 0 ? (
          <div className="fm-file-add">
            <Button variant="secondary" icon="Camera01" loading={busy} onClick={() => (inert ? inert('send') : fileRef.current?.click())}>{list.length ? 'Add another photo' : 'Add a photo'}</Button>
            {pct && busy
              ? <span className="fm-q-hint fm-upload" data-forms="upload-percent"><span aria-hidden="true">{pct.n > 1 ? BT.uploadingOf(pct.i, pct.n, pct.pct) : BT.uploading(pct.pct)}</span></span>
              : <span className="fm-q-hint">{list.length} of {FORM_CAPS.files}</span>}
            {progress && <span className="v-sr-only" role="status">{pct && busy ? BT.uploading(Math.floor(pct.pct / 25) * 25) : ''}</span>}
            <input ref={fileRef} type="file" accept={ACCEPT_ATTR} multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
          </div>
        ) : <p className="fm-q-hint">That is the most I can take here: six.</p>
      ) : <p className="fm-q-hint">I cannot take photos here yet. Text me the picture instead.</p>}
    </>
  );
}

/** One question. `value` is its answer in this group, `onChange(next)` sets it (undefined clears it). The form screen and the
 *  form drawn on her portal page (InlineForm.jsx) both draw every question through this one component. onUploading(1) and (-1) tell the
 *  form its photos are going up and are in, so Send waits for them. */
export function Question({ f, gi, value, onChange, error, pages = [], readOnly = false, inert = null, toast, headingLevel = 'h3', scope = '', progress = false, onUploading = null }) {
  /* scope (inline forms job): a prefix for the ids when the form is drawn on a page beside others, so no two share one. */
  const id = qid(scope ? `${scope}-${gi}` : gi, f.id);
  /* A section heading (portal asks job) holds no answer: a title over the questions after it, no control. */
  if (f.type === 'heading') { const H = headingLevel; return <H className="fm-sec-h" id={id} data-field={f.id} data-heading="true">{f.label}</H>; }
  const labelId = `${id}-l`; const hintId = `${id}-h`; const errId = `${id}-e`;
  const desc = [f.hint && !error ? hintId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined;
  const common = { id: `${id}-c`, label: f.label, hint: error ? undefined : f.hint || undefined, error: error || undefined, required: f.required, disabled: readOnly };
  const str = typeof value === 'string' ? value : '';

  if (f.type === 'short' || (f.type === 'page' && !pages.length)) {
    return <div className="fm-q" id={id} data-field={f.id}><Input {...common} maxLength={f.type === 'page' ? FORM_CAPS.page : FORM_CAPS.short} value={str} onChange={(e) => onChange(e.target.value)} placeholder={f.type === 'page' ? 'Home page, Contact page...' : undefined} /></div>;
  }
  if (f.type === 'long') {
    return <div className="fm-q" id={id} data-field={f.id}><Textarea {...common} rows={3} maxLength={FORM_CAPS.long} value={str} onChange={(e) => onChange(e.target.value)} /></div>;
  }
  if (f.type === 'date') {
    return <div className="fm-q" id={id} data-field={f.id}><Input {...common} type="date" value={str} onChange={(e) => onChange(e.target.value)} /></div>;
  }
  if (f.type === 'link') {
    return <div className="fm-q" id={id} data-field={f.id}><Input {...common} type="url" inputMode="url" autoComplete="url" maxLength={FORM_CAPS.link} placeholder="https://" value={str} onChange={(e) => onChange(e.target.value)} onBlur={() => { if (str.trim()) onChange(linkOf(str)); }} /></div>;
  }

  /* The rest are groups of controls under one legend. */
  let body = null;
  if (f.type === 'choice') {
    body = (
      <div className="fm-opts" role="radiogroup" aria-labelledby={labelId} aria-describedby={desc}>
        {(f.options || []).map(o => (
          <label key={o} className={`fm-opt${str === o ? ' is-on' : ''}${readOnly ? ' is-off' : ''}`}>
            <input type="radio" name={id} value={o} checked={str === o} disabled={readOnly} onChange={() => onChange(o)} />
            <span className="fm-opt-dot" aria-hidden="true" />
            <span className="fm-opt-text">{o}</span>
          </label>
        ))}
      </div>
    );
  } else if (f.type === 'checks') {
    const picked = Array.isArray(value) ? value : [];
    body = (
      <div className="fm-opts" role="group" aria-labelledby={labelId} aria-describedby={desc}>
        {(f.options || []).map(o => (
          <div key={o} className={`fm-opt fm-opt--check${picked.includes(o) ? ' is-on' : ''}${readOnly ? ' is-off' : ''}`}>
            <Checkbox className="fm-check" label={o} checked={picked.includes(o)} disabled={readOnly} onChange={(on) => { const next = on ? [...picked, o] : picked.filter(x => x !== o); onChange(next.length ? next : undefined); }} />
          </div>
        ))}
      </div>
    );
  } else if (f.type === 'page' || f.type === 'priority') {
    const opts = f.type === 'page' ? pages.map(p => ({ id: p, label: p })) : PRIORITIES.map(p => ({ id: p, label: PRIORITY_LABEL[p] }));
    body = (
      <div className="pa-chips fm-chips" role="group" aria-labelledby={labelId} aria-describedby={desc}>
        {opts.map(o => <Chip key={o.id} label={o.label} selected={value === o.id} disabled={readOnly} onClick={() => onChange(value === o.id ? undefined : o.id)} />)}
      </div>
    );
  } else if (f.type === 'color') {
    const hex = /^#[0-9a-f]{6}$/i.test(str) ? str.toLowerCase() : '';
    body = (
      <div className="fm-color">
        <input type="color" className="fm-color-in" aria-labelledby={labelId} aria-describedby={desc} defaultValue={hex || undefined} disabled={readOnly} onChange={(e) => onChange(e.target.value)} />
        <span className="fm-color-hex" aria-live="polite">{hex || 'Not picked yet'}</span>
      </div>
    );
  } else if (f.type === 'file') {
    body = <Photos value={value} onChange={onChange} readOnly={readOnly} inert={inert} toast={toast} labelId={labelId} progress={progress} onUploading={onUploading} />;
  }
  return (
    <fieldset className={`fm-q fm-q--set${error ? ' has-error' : ''}`} id={id} data-field={f.id} aria-describedby={desc}>
      <Legend f={f} id={labelId} />
      {f.hint && !error && <p className="fm-q-hint" id={hintId}>{f.hint}</p>}
      {body}
      {error && <p className="v-field-msg v-field-msg--error" id={errId} role="alert">{error}</p>}
    </fieldset>
  );
}
