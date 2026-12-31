import { useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '../components/ClientWorkspace';
import { PageShell, ScrollArea, Stack, Row, Card, Button, Chip, Input, Textarea, Toggle, Pill, ListRow, Sheet, Icon, EmptyState, ErrorState, SkeletonBlock, SkeletonText, useToast, useMediaQuery, useConfirm } from '../ui';
import { useTopBar, useShell } from '../shell/ShellContext';
import { useSelection, usePushRel } from '../shell/nav-history';
import { apiFetch } from '../shared/api';
import { fmtDate, fmtDateTime } from '../shared/dates';
import { nyAt, nyParts } from '../shared/callScript';
import { FORM_CAPS, REQUEST_STATUS_LABEL, PRIORITY_LABEL } from '../shared/formFields';
import { formsApi } from '../lib/formsApi';
import { previewPath } from '../lib/adminPaths';

/* The due line is New York time whatever zone the browser is in (the reminder runs on New York's day). */
const NY_DUE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const nyDue = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? NY_DUE.format(new Date(t)) : ''; };
import { safeHref } from '../lib/safeUrl';
import { sentLine } from '../lib/linkSend';
import { useAutoSave } from '../lib/useAutoSave';
import { SaveChip, saveBarStyles } from '../components/SaveBar';
import LinkSend from '../components/LinkSend';
import BuilderQuestions, { builderQuestionStyles } from '../components/forms/BuilderQuestions';
import { MODE_LABEL, formStatusOf, firstNameFor } from '../components/forms/BuilderSection';
import { formSendLink } from '../lib/formLink';
import { canMoveForm } from '../lib/formMove';
import { canShare, fromOf, isNew, newCountOf, answersPrompt } from '../lib/formShareView';
import { COPY } from '../shared/copy';

/* Custom forms, the builder (/clients/:id/forms/new(?template=) and /clients/:id/forms/:formId; docs/FORMS-CONTRACT.md).
 * /forms/new makes the draft (formsApi.create, a template or blank) and replaces itself with the form's own path, so Back and a
 * reload land on the form. One draft, saved by itself (src/lib/useAutoSave.js and the SaveChip) through formsApi.patch, where
 * sanitizeForm is the schema:
 *   About      the name, a line for them, what the form is for (Changes to the work or Information I need) and where answers land
 *   Questions  BuilderQuestions: the list, its order, Add a question
 *   Options    the due date (Tomorrow, In 3 days, No date; 5:00 PM New York), Counts as a revision round, Let them add another
 *   Send       Send to {first name}: a sheet with the link buttons. Nothing sends by itself. The form turns sent only when Messages
 *              opens or the share sheet resolves (LinkSend's onSent), or when the email Rob drafted here goes out from the send
 *              sheet (Drafts rule); either way through formsApi.markSent. Preview opens the client's view in a new tab.
 * A phone shows an overview of rows, one step per row (a history entry each, so Back is Back), the Send card under them; a
 * computer shows the cards side by side. Back saves first. */
const STEPS = [{ id: 'about', label: 'Name and purpose' }, { id: 'questions', label: 'Questions' }, { id: 'options', label: 'Due date and options' }, { id: 'share', label: 'Share by link' }, { id: 'answers', label: 'Answers' }];
const VIA_BACK = { sms: 'text', share: 'share' };
const bodyOf = (f) => ({ title: f?.title || '', intro: f?.intro || '', mode: f?.mode === 'collect' ? 'collect' : 'change', usesRound: f?.mode !== 'collect' && !!f?.usesRound, allowRepeat: !!f?.allowRepeat, dueAt: f?.dueAt || '', estimateMin: Number(f?.estimateMin) || 0, fields: Array.isArray(f?.fields) ? f.fields : [] });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/* Due dates are 5:00 PM New York on the day picked: tomorrow, or three days on. */
const dueOn = (days, now = Date.now()) => new Date(nyAt(now, days, 17)).toISOString();
const nyDay = (iso) => { const t = Date.parse(iso || ''); if (Number.isNaN(t)) return ''; const p = nyParts(t); return `${p.y}-${p.m}-${p.d}`; };
/** What Rob asks, in his words, with the due day: the text, the share and the email all say it. */
const askLine = (d) => `${d.mode === 'change' ? "send me your changes here, one at a time, and I'll get on them." : `a few things I need from you for ${d.title.trim() || 'the project'}. It saves as you go.`}${d.dueAt ? ` By ${fmtDate(d.dueAt)} if you can.` : ''}`;
const DUE_CHIPS = [{ id: 'd1', label: 'Tomorrow', days: 1 }, { id: 'd3', label: 'In 3 days', days: 3 }, { id: 'none', label: 'No date', days: 0 }];

function answerText(f, v) {
  if (v === undefined || v === null || v === '') return '';
  if (f?.type === 'priority') return PRIORITY_LABEL[v] || String(v);
  if (f?.type === 'date') return fmtDate(`${v}T12:00:00`);
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

function AboutCard({ draft, first, business, onSet }) {
  const lands = draft.mode === 'change' ? `Each change becomes a task in ${first || business || 'their'}${first || business ? "'s" : ''} Requests list.` : 'Answers land on this record, with a task to read them.';
  return (
    <Card className="fb-card fb-about" data-step-card="about">
      <h2 className="fb-h">Name and purpose</h2>
      <Input label="Form name" value={draft.title} maxLength={FORM_CAPS.title} onChange={(e) => onSet({ title: e.target.value })} placeholder="Untitled form" className="fb-title-in" />
      <Textarea label="A line for them" hint="Optional, shown at the top of the form" value={draft.intro} maxLength={FORM_CAPS.intro} rows={2} onChange={(e) => onSet({ intro: e.target.value })} className="fb-intro-in" />
      <div className="fb-modes" role="radiogroup" aria-label="What is this form for?">
        <p className="fb-label" aria-hidden="true">What is this form for?</p>
        {[{ id: 'change', icon: 'Pencil01', desc: 'They list changes, one at a time. Each one becomes a task.' }, { id: 'collect', icon: 'ClipboardCheck', desc: 'They answer your questions. No tasks per answer.' }].map(m => (
          <button key={m.id} type="button" role="radio" aria-checked={draft.mode === m.id} className={`fb-mode${draft.mode === m.id ? ' is-on' : ''}`} data-mode={m.id}
            onClick={() => onSet(m.id === 'collect' ? { mode: 'collect', usesRound: false } : { mode: 'change' })}>
            <span className="fb-mode-ic"><Icon icon={m.icon} size="var(--v-icon-md)" /></span>
            <span className="fb-mode-t"><strong>{MODE_LABEL[m.id]}</strong><span>{m.desc}</span></span>
            {draft.mode === m.id && <Icon icon="CheckCircle" size="var(--v-icon-sm)" className="fb-mode-on" />}
          </button>
        ))}
      </div>
      <p className="fb-lands" data-lands={draft.mode}><Icon icon="Inbox01" size="var(--v-icon-sm)" />{lands}</p>
    </Card>
  );
}

/* How long a form takes (portal UX fixes): the client's Start button and the share page say it. */
const EST_CHIPS = [0, 2, 5, 10, 15, 30];

function OptionsCard({ draft, onSet }) {
  const day = nyDay(draft.dueAt);
  const on = !draft.dueAt ? 'none' : DUE_CHIPS.find(c => c.days && nyDay(dueOn(c.days)) === day)?.id || '';
  return (
    <Card className="fb-card fb-options" data-step-card="options">
      <h2 className="fb-h">Due date and options</h2>
      <div className="fb-due" role="group" aria-label="Due date">
        <p className="fb-label" aria-hidden="true">Due</p>
        <div className="fb-chips">
          {DUE_CHIPS.map(c => <Chip key={c.id} label={c.label} selected={on === c.id} onClick={() => onSet({ dueAt: c.days ? dueOn(c.days) : '' })} className={`fb-due-chip fb-due-${c.id}`} />)}
        </div>
        <p className="fb-hint fb-due-line">{draft.dueAt ? `Due ${nyDue(draft.dueAt)} New York. They get one reminder the day before.` : 'No due date. No reminder goes out.'}</p>
      </div>
      <div className="fb-due fb-est" role="group" aria-label="How long it takes">
        <p className="fb-label" aria-hidden="true">Takes about</p>
        <div className="fb-chips">
          {EST_CHIPS.map(m => <Chip key={m} label={m ? `${m} min` : 'Not set'} selected={(Number(draft.estimateMin) || 0) === m} onClick={() => onSet({ estimateMin: m })} className="fb-est-chip" />)}
        </div>
        <p className="fb-hint fb-est-line">{draft.estimateMin ? `They see Start · ${draft.estimateMin} min, and a team member reads it takes about ${draft.estimateMin} minutes.` : 'No time shown. Their button says Start.'}</p>
      </div>
      {draft.mode === 'change' && <Toggle label="Counts as a revision round" description="Sending it uses one of the project's rounds." checked={!!draft.usesRound} onChange={(v) => onSet({ usesRound: v })} className="fb-round" />}
      <Toggle label={draft.mode === 'change' ? 'Let them add another change' : 'Let them add another answer'} description={draft.mode === 'change' ? 'Up to twenty, each its own request.' : 'Up to twenty sets of answers, like one per customer.'} checked={!!draft.allowRepeat} onChange={(v) => onSet({ allowRepeat: v })} className="fb-repeat" />
    </Card>
  );
}

function SendCard({ stored, draft, first, onSend, onPreview, previewHref }) {
  const none = draft.fields.length === 0;
  const line = sentLine(stored?.sentAt, VIA_BACK[stored?.sentVia] || stored?.sentVia) || 'Not sent yet';
  return (
    <Card className="fb-card fb-send" data-step-card="send">
      <h2 className="fb-h">Send</h2>
      <p className="fb-hint fb-sent-line">{line}</p>
      <Row gap={2} wrap>
        <Button icon="Send01" disabled={none} onClick={onSend} aria-describedby={none ? 'fb-send-why' : undefined} className="fb-send-btn">Send to {first || 'them'}</Button>
        <Button variant="secondary" icon="Eye" href={previewHref} target="_blank" rel="noopener noreferrer" onClick={onPreview} className="fb-preview">Preview</Button>
      </Row>
      {none && <p id="fb-send-why" className="fb-hint fb-send-why">Add a question first. A form with no question cannot be sent.</p>}
    </Card>
  );
}

/* Share by link (portal fixes, M4; docs/FORMS-CONTRACT.md, "Shared by link"): a collect form with an "Okay to post" question can
 * open at app.visualizeclients.com/f/:token for anyone with the link (and the PIN). Every change is one formsApi.share op; New link
 * and New PIN each ask first, since the old one stops at once. The link goes out only from LinkSend's tap (onSent, which turns the
 * form sent) or as an email draft through the Drafts rule; the email carries the link and never the PIN. */
function ShareCard({ stored, draft, first, lead, onOp, onSent, onDraftEmail, busy }) {
  const [shown, setShown] = useState(false);
  const share = stored?.share || null;
  const on = !!share?.on;
  const ok = canShare({ ...stored, mode: draft.mode, fields: draft.fields });
  const who = first || 'them';
  const msg = on ? `${draft.title.trim() || 'A form'} for ${lead?.business || 'the business'}: ${share.link}${share.pinRequired && share.pin ? ` PIN ${share.pin}` : ''}` : '';
  return (
    <Card className="fb-card fb-share" data-step-card="share" data-forms="share-card">
      <h2 className="fb-h">Share by link</h2>
      {!ok && !on ? <p className="fb-hint" data-forms="share-why">{stored?.status === 'closed' ? 'A closed form cannot be shared.' : 'Add an "Okay to post" question first. A shared link needs one.'}</p> : (
        <>
          <Toggle label="Link on" description="Anyone with the link can add an answer. They never see the others." checked={on} disabled={!!busy} onChange={(v) => onOp(v ? 'on' : 'off')} className="fb-share-on" />
          {on && (
            <>
              <Toggle label="PIN required" description="They type four digits before the form opens." checked={share.pinRequired !== false} disabled={!!busy} onChange={(v) => onOp('pinRequired', v)} className="fb-share-pinreq" />
              <Toggle label={`Let ${who} manage it`} description={`${first || 'They'} can turn it on or off and ask for a new PIN from their app.`} checked={!!share.clientCanManage} disabled={!!busy} onChange={(v) => onOp('manage', v)} className="fb-share-manage" />
              <div className="fb-share-row">
                <p className="fb-label">Link</p>
                <p className="fb-share-link" data-forms="share-link">{share.link}</p>
              </div>
              {share.pinRequired !== false && (
                <div className="fb-share-row">
                  <p className="fb-label">PIN</p>
                  <Row gap={2} align="center">
                    <span className="fb-share-pin" data-forms="share-pin" aria-live="polite">{shown ? share.pin : 'Hidden'}</span>
                    <Button variant="ghost" size="md" icon={shown ? 'EyeOff' : 'Eye'} onClick={() => setShown(v => !v)} aria-pressed={shown} className="fb-pin-show">{shown ? 'Hide' : 'Show'}</Button>
                  </Row>
                </div>
              )}
              <LinkSend lead={lead} message={msg} url={share.link} title={draft.title || 'A form from Rob'} onSent={onSent} />
              <div className="fb-email">
                <Button variant="secondary" icon="Mail01" loading={busy === 'share-email'} onClick={onDraftEmail} className="fb-share-email">Draft an email</Button>
                <p className="fb-hint">The email carries the link, never the PIN. Nothing goes until you tap Send now.</p>
              </div>
              <Row gap={2} wrap>
                <Button variant="secondary" icon="RefreshCw01" loading={busy === 'link'} onClick={() => onOp('link')} className="fb-new-link">New link</Button>
                {share.pinRequired !== false && <Button variant="secondary" icon="Key01" loading={busy === 'pin'} onClick={() => onOp('pin')} className="fb-new-pin">New PIN</Button>}
              </Row>
            </>
          )}
        </>
      )}
    </Card>
  );
}

function AnswersCard({ form, fields, responses, onRequests, first, business, onSeen, seenBusy }) {
  const toast = useToast();
  const reqs = responses.flatMap(r => r.requests || []);
  const fresh = newCountOf(responses);
  const prompt = form.mode === 'collect' ? answersPrompt({ ...form, fields }, responses, { business, first }) : '';
  return (
    <Card className="fb-card fb-answers" data-step-card="answers">
      <h2 className="fb-h">Answers<span className="fb-h-n">{responses.length}</span>{fresh > 0 && <span className="fb-new-n" data-forms="new-count">{fresh} new</span>}</h2>
      {(fresh > 0 || prompt) && (
        <Row gap={2} wrap className="fb-ans-actions">
          {fresh > 0 && <Button variant="secondary" size="md" icon="CheckDone01" loading={seenBusy} onClick={onSeen} className="fb-seen">Mark all seen</Button>}
          {prompt && <Button variant="ghost" size="md" icon="Copy01" onClick={() => copyText(toast, prompt, 'The answers with consent')} className="fb-copy-prompt">Copy as prompt</Button>}
        </Row>
      )}
      {form.mode === 'change' && reqs.length > 0 && (
        <Row gap={2} align="center" wrap className="fb-req-line">
          <p className="fb-hint">{plural(reqs.length, 'change', 'changes')}, {reqs.filter(q => q.status !== 'done').length} open</p>
          <Button variant="ghost" size="md" icon="ClipboardCheck" onClick={onRequests} className="fb-open-reqs">Open requests</Button>
        </Row>
      )}
      {responses.map(r => (
        <section key={r.id || r._id} className="fb-resp" aria-label={`Sent ${fmtDateTime(r.submittedAt)}${isNew(r) ? ', new' : ''}`} data-via={r.via === 'link' ? 'link' : 'client'}>
          <Row gap={2} align="center" wrap className="fb-resp-top">
            {form.mode === 'collect' && (() => { const f = fromOf(r, first); return <Pill tone={f.tone} label={`From ${f.label}`} size="sm" icon={false} className="fb-from" />; })()}
            {isNew(r) && <span className="fb-dot" role="img" aria-label="New" title="New" data-forms="new-dot" />}
            <p className="fb-resp-when">Sent {fmtDateTime(r.submittedAt)}{r.extraRound ? ', an extra round' : ''}</p>
          </Row>
          {form.mode === 'change' && (r.requests || []).length > 0 ? (
            <ul className="fb-resp-list">{r.requests.map(q => <li key={q.id}><span className="lay-title">{q.page ? `${q.page}: ` : ''}{q.title}</span><span className="fb-hint">{REQUEST_STATUS_LABEL[q.status] || ''}</span></li>)}</ul>
          ) : (r.answers || []).map((g, gi) => (
            <div key={gi} className="fb-group">
              {(r.answers.length > 1) && <p className="fb-group-n">{form.mode === 'change' ? 'Change' : 'Answer'} {gi + 1}</p>}
              <dl className="fb-dl">
              {fields.filter(f => g && g[f.id] !== undefined).map(f => (
                <div key={f.id} className="fb-pair">
                  <dt>{f.label}</dt>
                  <dd>{f.type === 'file'
                    ? (Array.isArray(g[f.id]) ? g[f.id] : [g[f.id]]).map((u, k) => <a key={k} href={safeHref(u)} target="_blank" rel="noopener noreferrer" className="fb-file">File {k + 1}</a>)
                    : f.type === 'link' ? <a href={safeHref(g[f.id])} target="_blank" rel="noopener noreferrer" className="fb-file">{String(g[f.id])}</a>
                      : answerText(f, g[f.id])}</dd>
                </div>
              ))}
              </dl>
            </div>
          ))}
        </section>
      ))}
    </Card>
  );
}

function SendSheet({ open, onClose, lead, draft, stored, first, url, link, onSent, onDraftEmail, busy }) {
  const message = `Hey${first ? ` ${first}` : ''}, ${askLine(draft)} ${url}`;
  return (
    <Sheet open={open} onClose={onClose} title={`Send to ${first || 'them'}`} description="The link opens the form in their app. Nothing goes out until you send it." className="fb-send-sheet">
      <Stack gap={4}>
        <p className="fb-msg" data-forms="send-message">{message}</p>
        {link?.setup && <p className="fb-hint" data-forms="send-setup">{COPY.clientApp.crm.formSetup(first)}</p>}
        {link?.noApp && <p className="fb-hint" data-forms="send-noapp">{COPY.clientApp.crm.formNoApp(first)}</p>}
        <LinkSend lead={lead} message={message} url={url} title={draft.title || 'A form from Rob'} sentAt={stored?.sentAt} sentVia={VIA_BACK[stored?.sentVia] || stored?.sentVia} onSent={onSent} />
        <div className="fb-email">
          <Button variant="secondary" icon="Mail01" loading={busy === 'email'} onClick={onDraftEmail} className="fb-draft-email">Draft an email</Button>
          <p className="fb-hint">It opens in the send sheet. Nothing goes until you tap Send now there.</p>
        </div>
      </Stack>
    </Sheet>
  );
}

function BuilderSkeleton({ phone }) {
  if (phone) return (
    <div className="fb-body" aria-busy="true" aria-hidden="true">
      <div className="fb-head"><SkeletonBlock width={220} height={26} /></div>
      <Stack gap={2}>{STEPS.slice(0, 3).map(s => <SkeletonBlock key={s.id} height={64} radius="var(--v-radius-md)" />)}</Stack>
      <Card className="fb-card" style={{ minHeight: 132 }}><SkeletonText lines={3} /></Card>
    </div>
  );
  return (
    <div className="fb-body fb-cols" aria-busy="true" aria-hidden="true">
      <div className="fb-col"><div className="fb-head"><SkeletonBlock width={260} height={26} /></div>{[360, 420].map((h, i) => <Card key={i} className="fb-card" style={{ minHeight: h }}><SkeletonText lines={4} /></Card>)}</div>
      <div className="fb-col">{[160, 260].map((h, i) => <Card key={i} className="fb-card" style={{ minHeight: h }}><SkeletonText lines={3} /></Card>)}</div>
    </div>
  );
}

export default function AdminFormBuilder({ formId = '', templateId = '', lead = null, home = null, moveTo = [], loading = false, onBack }) {
  const shell = useShell(); const toast = useToast();
  const push = usePushRel();
  const [confirm, confirmEl] = useConfirm();
  const phone = useMediaQuery('(max-width: 767px)');
  const leadId = lead ? String(lead._id) : '';
  const [phase, setPhase] = useState(formId ? 'loading' : 'creating'); // loading | creating | ready | error | missing | createError
  const [stored, setStored] = useState(null);
  const [responses, setResponses] = useState([]);
  const [draft, setDraft] = useState(null);
  const [savedJson, setSavedJson] = useState('');
  const [saving, setSaving] = useState(false);
  const [tick, setTick] = useState(0);
  const [sendOpen, setSendOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState('');

  /* A new form: made once (a ref, so a second render or a strict mode rerun makes no second one), then this path is replaced by its own. */
  const made = useRef(false);
  useEffect(() => {
    if (formId || !leadId || loading || made.current) return;
    made.current = true;
    (async () => {
      const r = await formsApi.create(leadId, templateId && templateId !== 'blank' ? templateId : undefined);
      const id = r.ok ? String(r.data?.form?.id || r.data?.form?._id || '') : '';
      if (!id) { made.current = false; setPhase('createError'); return; }
      push(`/clients/${encodeURIComponent(leadId)}/forms/${encodeURIComponent(id)}`, { replace: true });
    })();
  }, [formId, leadId, templateId, loading, tick, push]);

  useEffect(() => {
    if (!formId) return undefined;
    let live = true;
    setPhase(p => (p === 'ready' ? p : 'loading'));
    formsApi.get(formId).then(r => {
      if (!live) return;
      if (r.status === 404 || r.status === 400) { setPhase('missing'); return; }
      if (!r.ok || !r.data?.form) { setPhase('error'); return; }
      const body = bodyOf(r.data.form);
      setStored(r.data.form); setResponses(Array.isArray(r.data.responses) ? r.data.responses : []);
      setDraft(body); setSavedJson(JSON.stringify(body)); setPhase('ready');
    });
    return () => { live = false; };
  }, [formId, tick]);

  const body = useMemo(() => (draft ? JSON.stringify(draft) : ''), [draft]);
  const dirty = !!draft && body !== savedJson;
  const draftRef = useRef(draft); draftRef.current = draft;
  const save = async () => {
    const d = draftRef.current; if (!d || !formId) return false;
    const sent = JSON.stringify(d);
    setSaving(true);
    try {
      const r = await formsApi.patch(formId, d);
      if (!r.ok) return false;
      setSavedJson(sent);
      if (r.data?.form) setStored(s => ({ ...(s || {}), ...r.data.form }));
      return true;
    } finally { setSaving(false); }
  };
  const status = useAutoSave({ dirty, saving, save, watch: body });
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;
  const flush = async () => (dirtyRef.current ? save() : true);
  /* Leaving by anything but Back inside the autosave wait: the last change still goes. */
  useEffect(() => () => { if (dirtyRef.current && draftRef.current && formId) formsApi.patch(formId, draftRef.current); }, [formId]);
  const set = (p) => setDraft(d => ({ ...d, ...p }));

  const first = firstNameFor(lead);
  const link = formSendLink(lead, formId, home); // a business under another client goes out on that client's setup link
  const url = link.url;
  const { selId: step, open: openStep, close: closeStep } = useSelection('form-step');
  const inStep = phone && !!step && STEPS.some(s => s.id === step) && phase === 'ready';
  const leave = async () => { await flush(); onBack?.(); };
  const title = draft ? (draft.title.trim() || 'Untitled form') : 'Form';
  const closed = stored?.status === 'closed';
  const setStatus = async (next) => {
    await flush();
    const r = await formsApi.patch(formId, { status: next });
    if (r.ok && r.data?.form) { setStored(s => ({ ...(s || {}), ...r.data.form, status: next })); toast.success(next === 'closed' ? 'Closed. They can no longer send it.' : 'Open again.'); } else toast.error('That did not save. Try again.');
  };
  const del = async () => {
    if (!(await confirm({ title: 'Delete this form?', body: `${title} leaves the list. Answers already sent stay on the record.`, danger: true, confirmLabel: 'Delete' }))) return;
    const r = await formsApi.remove(formId);
    if (r.ok) { toast.success('Deleted.'); onBack?.(); } else toast.error('That did not delete. Try again.');
  };
  const ready = phase === 'ready' && !!draft;
  /* Move to another business (portal fixes, M2): a draft never sent with no answers, to another business of this client only. */
  const [moveOpen, setMoveOpen] = useState(false);
  const movable = ready && canMoveForm(stored, responses.length) && moveTo.length > 0;
  const moveForm = async (target) => {
    if (!(await confirm({ title: `Move to ${target.business}?`, body: `${title} leaves ${lead?.business || 'this business'} and sits on ${target.business}.`, confirmLabel: 'Move' }))) return;
    if (!(await flush())) { toast.error('That did not save. Try again.'); return; }
    const r = await formsApi.move(formId, target.id);
    setMoveOpen(false);
    if (r.ok) { toast.success(`Moved to ${target.business}.`); push(`/clients/${encodeURIComponent(target.id)}/forms/${encodeURIComponent(formId)}`, { replace: true }); }
    else toast.error(r.data?.error || 'That did not move. Try again.');
  };
  useTopBar({
    title: inStep ? STEPS.find(s => s.id === step).label : title,
    back: inStep ? closeStep : (onBack ? leave : undefined),
    actions: inStep ? [{ id: 'done', label: 'Done', icon: 'Check', onClick: closeStep }]
      : ready ? [{ id: 'more', label: 'More', icon: 'DotsVertical', menu: [closed ? { id: 'reopen', label: 'Open it again', icon: 'RefreshCw01', onSelect: () => setStatus('sent') } : { id: 'close', label: 'Close the form', icon: 'Lock01', onSelect: () => setStatus('closed') }, ...(movable ? [{ id: 'move', label: 'Move to another business', icon: 'ArrowRight', onSelect: () => setMoveOpen(true) }] : []), 'divider', { id: 'delete', label: 'Delete form', icon: 'Trash01', danger: true, onSelect: del }] }]
        : undefined,
  });

  /* Text it opens Messages right after the tap: the stamp goes in that same tap (the sheet saved on open, so nothing waits on a
     save first; a change made since still saves before the stamp). */
  const onSent = async (via) => {
    const v = via === 'text' ? 'sms' : via;
    if (dirtyRef.current) await flush();
    const r = await formsApi.markSent(formId, v);
    if (r.ok && r.data?.form) { setStored(s => ({ ...(s || {}), ...r.data.form })); setSaid(`Marked sent to ${first || 'them'}.`); }
    else toast.error(r.data?.error === 'add a question first' ? 'Add a question first.' : 'It did not mark as sent. Try again.');
  };
  const draftEmail = async () => {
    setBusy('email');
    try {
      if (!(await flush())) { toast.error('That did not save. Try again.'); return; }
      const override = {
        subject: `${draft.title.trim() || 'A quick form'}, from Rob`,
        preheader: draft.mode === 'change' ? 'Send me your changes, one at a time.' : 'A few things I need from you.',
        blocks: [
          { type: 'heading', text: 'Hey {{firstName}}' },
          { type: 'text', text: (s => s.charAt(0).toUpperCase() + s.slice(1))(askLine(draft)) },
          { type: 'button', label: 'Open the form', url, style: 'primary' },
          { type: 'text', text: 'It saves as you go, so you can finish it later.' },
        ],
      };
      const r = await apiFetch('/api/admin/email/send', { method: 'POST', body: { templateId: 'custom', recordId: leadId, ...(lead?.email ? { to: [lead.email] } : {}), override, reason: `Form: ${draft.title.trim() || 'Untitled form'}` } });
      if (!r.ok) { toast.error(r.data?.error || 'The draft was not made. Try again.'); return; }
      window.dispatchEvent(new CustomEvent('vz:drafts-changed'));
      setSendOpen(false);
      /* The form turns sent only when this email really goes: Send now in the send sheet. */
      if (r.data?.logId && shell?.openSendSheet) shell.openSendSheet({ _id: r.data.logId }, { onChanged: (next) => { if (next?.status === 'sent') onSent('email'); } });
      else toast.success('The email is in Drafts.');
    } finally { setBusy(''); }
  };

  /* Share by link: one op per tap. Turning it on or off, the PIN rule and who manages it each carry Undo; a new link or PIN asks first. */
  const shareOp = async (op, value) => {
    if (op === 'link' && !(await confirm({ title: 'Make a new link?', body: 'The old link stops working right away. Anyone you sent it to needs the new one.', confirmLabel: 'New link' }))) return;
    if (op === 'pin' && !(await confirm({ title: 'Make a new PIN?', body: 'The old PIN stops working right away. Anyone you sent it to needs the new one.', confirmLabel: 'New PIN' }))) return;
    setBusy(op === 'link' || op === 'pin' ? op : 'share');
    try {
      const r = await formsApi.share(formId, op, value);
      if (!r.ok || !r.data?.form) { toast.error(r.data?.error || 'That did not save. Try again.'); return; }
      setStored(s => ({ ...(s || {}), ...r.data.form }));
      const back = { on: ['off'], off: ['on'], pinRequired: ['pinRequired', !value], manage: ['manage', !value] }[op];
      const said = { on: 'Link on.', off: 'Link off.', pinRequired: value ? 'PIN required.' : 'No PIN needed.', manage: value ? `${first || 'They'} can manage it.` : `Only you manage it.`, link: 'New link made.', pin: 'New PIN made.' }[op];
      if (back) toast.undo(said, async () => { const u = await formsApi.share(formId, ...back); if (u.ok && u.data?.form) setStored(s => ({ ...(s || {}), ...u.data.form })); else toast.error('That did not undo. Try again.'); });
      else toast.success(said);
    } finally { setBusy(''); }
  };
  const draftShareEmail = async () => {
    const link = stored?.share?.link; if (!link) return;
    setBusy('share-email');
    try {
      const override = {
        subject: `${draft.title.trim() || 'A form'} for your team, from Rob`,
        preheader: 'A link your team can use.',
        blocks: [
          { type: 'heading', text: 'Hey {{firstName}}' },
          { type: 'text', text: `Here is a link your team can use for ${draft.title.trim() || 'the form'}. Each person adds their own, and nobody sees the others.` },
          { type: 'button', label: 'Open the link', url: link, style: 'primary' },
          ...(stored.share.pinRequired !== false ? [{ type: 'text', text: 'I will text you the PIN to pass on.' }] : []),
        ],
      };
      const r = await apiFetch('/api/admin/email/send', { method: 'POST', body: { templateId: 'custom', recordId: leadId, ...(lead?.email ? { to: [lead.email] } : {}), override, reason: `Team link: ${draft.title.trim() || 'Untitled form'}` } });
      if (!r.ok) { toast.error(r.data?.error || 'The draft was not made. Try again.'); return; }
      window.dispatchEvent(new CustomEvent('vz:drafts-changed'));
      if (r.data?.logId && shell?.openSendSheet) shell.openSendSheet({ _id: r.data.logId }, { onChanged: (next) => { if (next?.status === 'sent') onSent('email'); } });
      else toast.success('The email is in Drafts.');
    } finally { setBusy(''); }
  };
  const markSeen = async () => {
    setBusy('seen');
    try {
      const r = await formsApi.seen(formId);
      if (!r.ok) { toast.error('That did not save. Try again.'); return; }
      const at = new Date().toISOString();
      setResponses(rs => rs.map(x => (x.via === 'link' && !x.seenAt ? { ...x, seenAt: at } : x)));
      toast.success('All marked seen.');
    } finally { setBusy(''); }
  };

  const page = (inner) => (
    <PageShell className="aa-main aa-main--wide fb-page sb-host">
      <ScrollArea wide="form" className="fb-scroll"><div data-forms="builder" className="fb-root">{inner}</div></ScrollArea>
      {ready && <SaveChip status={status} />}
      {confirmEl}
      <Sheet open={moveOpen} onClose={() => setMoveOpen(false)} title="Move to another business" description="Only a form that has not gone out moves. It keeps its questions.">
        <ul className="fb-move" data-forms="move">{moveTo.map(t => <li key={t.id}><ListRow title={t.business} leading={<Icon name="Briefcase01" size={20} />} onClick={() => moveForm(t)} aria-label={`Move to ${t.business}`} /></li>)}</ul>
      </Sheet>
      <style>{saveBarStyles}{builderQuestionStyles}{fbStyles}</style>
    </PageShell>
  );
  if (loading) return page(<BuilderSkeleton phone={phone} />); // nothing has loaded yet (or the audits' forced loading state)
  if (!lead) return page(<EmptyState icon="User01" title="This client is not here" description="They may have been deleted." action={onBack ? { label: 'Back', onClick: onBack } : undefined} />);
  if (phase === 'createError') return page(<Card><ErrorState title="The form was not made" description="Nothing was lost. Try again." onRetry={() => { setPhase('creating'); setTick(t => t + 1); }} /></Card>);
  if (phase === 'error') return page(<Card><ErrorState title="The form did not load" description="Nothing was lost. Try again." onRetry={() => setTick(t => t + 1)} /></Card>);
  if (phase === 'missing') return page(<EmptyState icon="ClipboardCheck" title="This form is not here" description="It may have been deleted." action={onBack ? { label: `Back to ${lead.business || 'the client'}`, onClick: onBack } : undefined} />);
  if (!ready) return page(<BuilderSkeleton phone={phone} />);

  const st = formStatusOf({ ...stored, mode: draft.mode });
  const fields = draft.fields;
  const req = fields.filter(f => f.required).length;
  const previewHref = previewPath('forms', formId);
  const about = <AboutCard draft={draft} first={first} business={lead.business} onSet={set} />;
  const questions = (
    <Card className="fb-card fb-questions" data-step-card="questions">
      <h2 className="fb-h">Questions<span className="fb-h-n">{fields.length}</span></h2>
      <BuilderQuestions fields={fields} onChange={(next) => set({ fields: next })} onAnnounce={setSaid} />
    </Card>
  );
  const options = <OptionsCard draft={draft} onSet={set} />;
  const send = <SendCard stored={stored} draft={draft} first={first} onSend={async () => { await flush(); setSendOpen(true); }} onPreview={() => { flush(); }} previewHref={previewHref} />;
  const answers = responses.length ? <AnswersCard form={{ ...stored, mode: draft.mode, title: draft.title }} fields={fields.length ? fields : stored.fields || []} responses={responses} first={first} business={lead.business} onSeen={markSeen} seenBusy={busy === 'seen'} onRequests={() => push(`/clients/${encodeURIComponent(leadId)}/requests`)} /> : null;
  const shareCard = draft.mode === 'collect' ? <ShareCard stored={stored} draft={draft} first={first} lead={lead} onOp={shareOp} onSent={onSent} onDraftEmail={draftShareEmail} busy={['share', 'link', 'pin', 'share-email'].includes(busy) ? busy : ''} /> : null;
  const views = { about, questions, options, answers, share: shareCard };
  const summaryOf = {
    about: MODE_LABEL[draft.mode],
    questions: fields.length ? `${plural(fields.length, 'question', 'questions')}${req ? `, ${req} required` : ''}` : 'No questions yet',
    options: [draft.dueAt ? `Due ${fmtDate(draft.dueAt)}` : 'No due date', draft.mode === 'change' && draft.usesRound ? 'a revision round' : '', draft.allowRepeat ? (draft.mode === 'change' ? 'more than one change' : 'more than one answer') : ''].filter(Boolean).join(', '),
    share: stored?.share?.on ? 'Link on' : 'Link off',
    answers: `${plural(responses.length, 'answer', 'answers')}${newCountOf(responses) ? `, ${newCountOf(responses)} new` : ''}`,
  };
  const head = (Tag) => (
    <div className="fb-head">
      <Row gap={2} align="center" wrap={false} style={{ minWidth: 0 }}>{Tag && <Tag className="fb-title lay-title">{title}</Tag>}<Pill tone={st.tone} label={st.label} size="sm" icon={false} className="fb-pill" /></Row>
      <p className="fb-sub">{[lead.business, MODE_LABEL[draft.mode]].filter(Boolean).join(' · ')}</p>
    </div>
  );
  return page(
    <>
      <p className="v-sr-only" aria-live="polite" role="status">{said}</p>
      {phone ? (
        inStep && views[step] ? <div className="fb-body fb-step" data-step={step} data-v-enter>{views[step]}</div> : (
          <div className="fb-body fb-over" data-v-enter>
            {head(null) /* the top bar holds the title on a phone */}
            <Stack gap={2}>{STEPS.filter(s => (s.id !== 'answers' || answers) && (s.id !== 'share' || shareCard)).map(s => <ListRow key={s.id} title={s.label} subtitle={summaryOf[s.id]} onClick={() => openStep(s.id)} className="fb-step-row" data-step={s.id} />)}</Stack>
            {send}
          </div>
        )
      ) : (
        <div className="fb-body fb-cols" data-v-enter>
          <div className="fb-col">{head('h1')}{about}{questions}</div>
          <div className="fb-col fb-side">{send}{shareCard}{options}{answers}</div>
        </div>
      )}
      <SendSheet open={sendOpen} onClose={() => setSendOpen(false)} lead={lead} draft={draft} stored={stored} first={first} url={url} link={link} onSent={onSent} onDraftEmail={draftEmail} busy={busy} />
    </>,
  );
}

const fbStyles = `
  .fb-scroll { --v-scroll-extra: var(--sb-scroll-extra); }
  .fb-root { min-width: 0; }
  .fb-body { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  .fb-body[data-v-enter] { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .fb-body[data-v-enter] { animation: none; } }
  .fb-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 380px); align-items: start; gap: var(--v-space-4); }
  .fb-col { display: flex; flex-direction: column; gap: var(--v-space-4); min-width: 0; }
  @media (max-width: 1023px) { .fb-cols { grid-template-columns: minmax(0, 1fr); } }
  .fb-head { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .fb-title { margin: 0; font-family: var(--v-font-display); font-size: var(--v-text-xl); line-height: var(--v-lh-xl); min-width: 0; }
  .fb-sub { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .fb-card { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .fb-h { margin: 0; display: flex; align-items: center; gap: var(--v-space-2); font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fb-h-n { font-size: var(--v-text-sm); color: var(--v-text-3); font-variant-numeric: tabular-nums; }
  .fb-hint { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .fb-label { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fb-modes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--v-space-2); }
  .fb-modes .fb-label { grid-column: 1 / -1; }
  @media (max-width: 520px) { .fb-modes { grid-template-columns: minmax(0, 1fr); } }
  .fb-mode { position: relative; display: flex; align-items: flex-start; gap: var(--v-space-3); min-height: 88px; padding: var(--v-space-3) var(--v-space-4); text-align: left; cursor: pointer;
    border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font: inherit;
    transition: border-color var(--v-dur-fast) var(--v-ease-out), background var(--v-dur-fast) var(--v-ease-out); }
  .fb-mode:hover { border-color: var(--v-border-strong); }
  .fb-mode:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .fb-mode.is-on { border-color: var(--v-red); background: var(--v-red-soft); }
  .fb-mode-ic { display: inline-flex; flex: 0 0 auto; color: var(--v-text-2); padding-top: var(--v-space-1); }
  .fb-mode.is-on .fb-mode-ic { color: var(--v-text); }
  .fb-mode-t { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; padding-right: var(--v-space-5); }
  .fb-mode-t strong { font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); }
  .fb-mode-t span { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .fb-mode-on { position: absolute; top: var(--v-space-3); right: var(--v-space-3); color: var(--v-text); }
  .fb-lands { margin: 0; display: flex; align-items: flex-start; gap: var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .fb-lands > svg { flex: 0 0 auto; margin-top: 2px; }
  .fb-due { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .fb-chips { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .fb-send .v-row > .v-btn { flex: 0 0 auto; }
  .fb-msg { margin: 0; padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); border: 1px solid var(--v-border); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); overflow-wrap: anywhere; }
  .fb-email { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-2); }
  .fb-req-line { justify-content: space-between; }
  .fb-resp { display: flex; flex-direction: column; gap: var(--v-space-2); padding-top: var(--v-space-3); border-top: 1px solid var(--v-border); min-width: 0; }
  .fb-resp-when { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-semibold); color: var(--v-text-3); }
  .fb-resp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .fb-resp-list li { display: flex; flex-direction: column; min-width: 0; }
  .fb-dl { margin: 0; display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .fb-group { margin: 0; display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; }
  .fb-group-n { margin: 0; font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold); color: var(--v-text); }
  .fb-pair { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .fb-pair dt { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .fb-pair dd { margin: 0; color: var(--v-text); overflow-wrap: anywhere; display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .fb-new-n { font-size: var(--v-text-sm); font-weight: var(--v-weight-semibold); color: var(--v-status-new-text); }
  .fb-ans-actions { align-items: center; }
  .fb-resp-top { align-items: center; min-width: 0; }
  .fb-dot { flex: 0 0 auto; width: 8px; height: 8px; border-radius: var(--v-radius-pill); background: var(--v-status-new-solid); }
  .fb-share-row { display: flex; flex-direction: column; gap: var(--v-space-1); min-width: 0; }
  .fb-share-link { margin: 0; padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .fb-share-pin { font-size: var(--v-text-xl); line-height: var(--v-lh-xl); font-weight: var(--v-weight-semibold); letter-spacing: 0.2em; font-variant-numeric: tabular-nums; color: var(--v-text); min-width: 5ch; }
  .fb-file { color: var(--v-text); text-decoration: underline; display: inline-flex; align-items: center; min-height: var(--v-tap); }
`;
