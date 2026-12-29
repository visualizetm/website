import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast, Card, SkeletonBlock, SkeletonText, motionReduced } from '../../ui';
import { FORM_CAPS, sanitizeAnswers, answeredCount } from '../../shared/formFields';
import { safeHref } from '../../lib/safeUrl';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { qid, missingLine } from './fields';
import { dueOf, groupFilled, linkOf, failLine, forgetFormsList, keptDraft, dropDraft, useDraftSave } from './formsData';

const A = COPY.clientApp.asks;

/* One form as she answers it, the part the form screen (/forms/:id, FormScreen.jsx) and the form drawn on her portal page
 * (InlineForm.jsx, inline forms job) share: the same load, the same groups, the same autosave (form_save through useDraftSave on
 * the shared rule), the same check before a send and the same send. Only the drawing differs, so both draw from this hook and
 * Question (fields.jsx); nothing here is copied into either screen.
 *
 *   load      () => { ok, status, data }: the door's form_get { id } for her, the admin read (part=form) in Rob's preview
 *   readOnly  Rob's form preview page (/preview/forms/:id): no write control at all
 *   preview   Rob's preview of her whole app: every control as for her, typing saves nothing, Send is the preview toast
 *   done      { post, home, refresh, signOut, inert }: the door's write and where a screen goes after it
 *   scope     a prefix for every id this form puts in the page, so two forms on one page never share one
 *   onSent    after a send that landed, with the door's answer: who drew the form says so (a closed row, the Done screen). Without
 *             it the door's line is the toast and the screen goes Home */

let seq = 0;
export const row = (a = {}) => ({ k: `g${++seq}`, a });
const firstOf = (el) => el?.querySelector('input:not([type=hidden]):not([disabled]), textarea, button:not([disabled])');

export const groupsOf = (list) => (Array.isArray(list) ? list.filter(g => g && typeof g === 'object' && !Array.isArray(g)) : []);
/** A collect form she already sent, one time only: it reopens on her answers and sends through Send changes. */
export const isResend = (view) => !!(view?.sent && view.form?.mode === 'collect' && !view.form.allowRepeat);

export function initialRows(view, kept) {
  const max = view?.form?.allowRepeat ? FORM_CAPS.groups : 1;
  const draft = groupsOf(view?.draft?.groups);
  const sent = isResend(view) ? groupsOf(view.sent.groups) : [];
  const start = groupsOf(kept).length ? groupsOf(kept) : draft.length ? draft : sent;
  if (start.length) return start.slice(0, max).map(g => row({ ...g }));
  /* No draft: the answers Rob already has fill the first group, only where the form asks for them. */
  const ids = new Set((view?.form?.fields || []).map(f => f.id));
  const pre = Object.fromEntries(Object.entries(view?.prefill || {}).filter(([k, v]) => ids.has(k) && v !== undefined && v !== ''));
  return [row(pre)];
}

/** What a group sends: strings trimmed, a link given its scheme, empty answers dropped. */
export function cleanGroup(form, g) {
  const out = {};
  for (const f of form.fields || []) {
    let v = g[f.id];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') { v = f.type === 'link' ? linkOf(v) : v.trim(); if (!v) continue; }
    if (Array.isArray(v) && !v.length) continue;
    out[f.id] = v;
  }
  return out;
}
const check = { url: (v) => safeHref(v), file: (v) => safeHref(v) };

/** Whether one answer holds anything (the same test answeredCount makes). */
export const answerFilled = (v) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v !== undefined && v !== null && v !== '');

export function FormSkeleton() {
  return (
    <div className="pa-skel" aria-busy="true" aria-label="Loading the form" role="status">
      <Card className="pa-sec"><SkeletonBlock width="55%" height={22} /><SkeletonText lines={2} /></Card>
      <Card className="pa-sec"><SkeletonBlock width="30%" height={16} /><SkeletonBlock height={44} radius="var(--v-radius-md)" /><SkeletonBlock width="40%" height={16} /><SkeletonBlock height={96} radius="var(--v-radius-md)" /></Card>
      <SkeletonBlock height={48} radius="var(--v-radius-md)" />
    </div>
  );
}

/** Over Send while photos are still going up: Send waits for them, so nothing leaves without its pictures. */
export const UploadingNote = ({ on }) => (on ? <p className="fm-note" role="status" data-forms="uploading">{A.uploading}</p> : null);

/** The form's state and every action on it. See the head of this file. */
export function useFormState({ load, readOnly = false, preview = false, done, scope = '', onSent = null }) {
  const toast = useToast();
  const leave = (tone, text) => { toast[tone](text); done.home?.({ tone, text }); }; // Home can be another portal with messages of its own, so the words go along
  /* gone is the client's own closed form (the door's 409); elsewhere is a form this account cannot open (the one 404: another
     client's, a draft, or none), told as not on this account with a way to sign out, never as closed. */
  const [status, setStatus] = useState('loading'); // loading | ready | failed | gone | elsewhere
  const [view, setView] = useState(null);
  const [rows, setRows] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [gen, setGen] = useState(0);
  const [focusKey, setFocusKey] = useState('');
  const [uploading, setUploading] = useState(0); // photo questions still sending their pictures up
  const onUploading = useCallback((by) => setUploading(n => n + by), []);
  const rootRef = useRef(null);
  const qidOf = useCallback((gi, fid) => qid(scope ? `${scope}-${gi}` : gi, fid), [scope]);
  const gidOf = useCallback((gi) => `${scope ? `${scope}-` : ''}fm-g-${gi}`, [scope]);

  const form = view?.form;
  const resend = isResend(view);
  const groups = useMemo(() => (form ? rows.map(x => cleanGroup(form, x.a)) : []), [form, rows]);
  const draftSave = useDraftSave({
    id: form?.id || '', groups, on: status === 'ready' && !readOnly && !preview && !resend && !!done.home, keepOnly: status === 'ready' && !readOnly && !preview && resend, post: done.post,
    onRefused: (r) => {
      if (r.status === 409 && r.data?.error === 'closed') { forgetFormsList(); setStatus('gone'); }
      else if (r.status === 409) { forgetFormsList(); leave('info', 'You already answered this one. Thank you.'); }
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
        /* What the door holds: its draft, or what opens with nothing kept (a prefill or her sent answers) so nothing saves until she
           types; kept text that differs from the door's draft saves at once. */
        const held = groupsOf(r.data.draft?.groups);
        base(kept && !isResend(r.data) ? (held.length ? held.map(g => cleanGroup(f, g)) : null) : initialRows(r.data, null).map(x => cleanGroup(f, x.a)));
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
  const count = useMemo(() => (form ? answeredCount(form, groups) : { answered: 0, total: 0 }), [form, groups]);

  const setAnswer = (k, gi, fid, v) => {
    setRows(list => list.map(r => (r.k === k ? { ...r, a: (() => { const a = { ...r.a }; if (v === undefined) delete a[fid]; else a[fid] = v; return a; })() } : r)));
    setErrors(e => { const key = `${gi}:${fid}`; if (!e[key]) return e; const next = { ...e }; delete next[key]; return next; });
  };
  const add = () => {
    if (rows.length >= FORM_CAPS.groups) return;
    const r = row(); setRows(list => [...list, r]); setErrors({});
    setFocusKey(gidOf(rows.length));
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
      if (!first) first = qidOf(gi, m.field);
    }
    setErrors(errs);
    if (first) setFocusKey(first);
    else toast.error('Answer at least one question first.');
  };

  const send = async () => {
    if (busy) return;
    if (uploading) { toast.info(A.uploading); return; } // the photos join their answer when they are up: a send now would go without them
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
    if (r.ok) {
      draftSave.settle(); dropDraft(form.id); forgetFormsList(); draftSave.release();
      if (onSent) onSent(r); else leave('success', r.data?.line || 'Sent. Thank you.');
      return;
    }
    if (r.status === 400 && Array.isArray(r.data?.missing) && r.data.missing.length) { markMissing(r.data.missing, indexOf); return; }
    if (r.status === 409 && r.data?.error === 'closed') { forgetFormsList(); setStatus('gone'); return; }
    if (r.status === 409) { forgetFormsList(); leave('info', 'You already answered this one. Thank you.'); return; }
    if (r.status === 404) { setStatus('elsewhere'); return; }
    if (r.status !== 401) toast.error(failLine(r));
  };
  /* Done for now: save first, then Home. A save that does not land keeps the text on this phone for the next open. */
  const later = async () => {
    if (busy) return;
    if (uploading) { toast.info(A.uploading); return; }
    /* A form she sent already: Rob's copy stays as she sent it, and what she changed waits here for Send changes. */
    if (resend) { if (!preview && draftSave.changed) leave('info', A.doneUnsent); else done.home(); return; }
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
    if (ok) leave('success', form.status === 'answered' ? A.doneSavedMore : A.doneSaved); else leave('info', A.doneKept); // another set of one they sent waits in Your answers, not on Home
  };
  const retry = () => { setStatus('loading'); setGen(g => g + 1); };
  /** Read the form again without the skeleton (after a send on the page: her sent answers, or a fresh group). */
  const refetch = () => setGen(g => g + 1);

  return {
    toast, status, view, form, rows, errors, busy, uploading: uploading > 0, onUploading, draftSave, resend, change, repeat, filled, n, due, hasRequired, count,
    focusKey, rootRef, qidOf, gidOf, setAnswer, add, remove, send, later, retry, refetch,
  };
}
