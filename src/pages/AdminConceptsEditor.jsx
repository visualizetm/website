import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PageShell, ScrollArea, Section, Stack, Row, Card, Button, IconButton, Pill, Input, Textarea, Select, SegmentedControl, Toggle, InlineEdit, Tabs, Menu, Sheet,
  EmptyState, ErrorState, Stagger, SkeletonText, useConfirm, useDelayedLoading, useToast, useMediaQuery, Icon, ListRow } from '../ui';
import { COPY } from '../shared/copy';
import { apiFetch } from '../shared/api';
import { useShell } from '../shell/ShellContext';
import { CONCEPT_ITEM_KINDS, CONCEPT_APPROVAL_MODES, conceptSetStatusOf, conceptFeedbackActionOf, conceptDecisionOf } from '../shared/semantics';
import { relativeTime, fmtDateTime } from '../shared/dates';
import { projectsOf, activeProject, revisionsUsed, revisionsMax, extraRoundFeeFor, roundLogPatch, money } from '../lib/projects';
import { cloudinaryEnabled, uploadToCloudinary, ACCEPT_ATTR } from '../lib/cloudinary';
import { safeHref } from '../lib/safeUrl';
import {
  MAX_DIRECTIONS, MAX_ITEMS, approvalModeOf, isReview, needsDecision, isLocked, decisionItems, decisionOf, reviewTally, tallyLine, reviewLine, roundNote, submissionsOf, letterOf, statusOf, setsOf, itemsOf, sendBlockReason, publicUrl, timelineOf, directionLabel, blankDirection, blankItem, nextRoundOf, draftOf, sameDraft,
} from '../lib/concepts';
import { useTopBar } from '../shell/ShellContext';
import { useSelection } from '../shell/nav-history';
import { SaveChip, saveBarStyles } from '../components/SaveBar';
import { useAutoSave } from '../lib/useAutoSave';
import { canShare, sharePayload, shareWasCancelled } from '../lib/linkSend';
import { useRoundLog } from '../components/RoundLog';
import { imageFieldStyles } from '../components/ImageField';

/* The Concepts editor (Concepts rebuild, Part 3), one page per lead at
 * /leads/:id/concepts, reachable from a lead, a booked record or a client
 * record, built on the pattern the Showcase and Planner editors set: the
 * set held here as a draft, an explicit save, the shared save bar, Cmd+S,
 * the browser's own leave guard.
 *
 * Drafted: title, intro, the linked project and every direction and item.
 * Immediate: creating a set, starting the next round, sending, a new link,
 * archiving, and logging a round on the project, because each of those is
 * a thing that happened rather than a field. A dirty draft saves first.
 * The server owns token, tokenCreatedAt, sentAt, lastViewedAt, status
 * changes the client makes and every feedback entry; nothing here sends
 * them, and there is no field that takes a token value. */

const KIND_OPTIONS = CONCEPT_ITEM_KINDS.map(k => ({ id: k.id, label: k.label }));

/* ── One item in a direction ──────────────────────────────────────── */
function ItemCard({ item, letter, index, count, readOnly, onWrite, onMove, onDelete, dragProps }) {
  const toast = useToast();
  const [broken, setBroken] = useState(false);
  const [busy, setBusy] = useState(false); // this item's own upload
  const fileRef = useRef(null);
  /* The upload outlives a render, so the write goes through the latest onWrite: a caption typed while the
     file is on its way is kept, and only the image is set. */
  const writeRef = useRef(onWrite);
  writeRef.current = onWrite;
  useEffect(() => { setBroken(false); }, [item.image]);
  const src = safeHref(item.image);
  const empty = !(src && !broken);
  const canPick = cloudinaryEnabled && !readOnly;
  const fill = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    const res = await uploadToCloudinary(file);
    setBusy(false);
    if (res.url) { writeRef.current({ image: res.url }); toast.success('Image added.'); } else toast.error(res.error);
  };
  const label = `${letter}${index + 1}`;
  return (
    <div className="ce-item" {...dragProps}>
      <span className="img-fit ce-item-img" aria-busy={busy || undefined}>
        {!empty && <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />}
        {empty && (
          <span className="ce-item-empty">
            <span className="ce-item-empty-in" aria-hidden="true">
              <Icon icon={broken ? 'AlertTriangle' : 'Image01'} size="var(--v-icon-md)" />
              {canPick && <span className="ce-item-hint">{busy ? 'Uploading' : 'Tap to add the image'}</span>}
            </span>
            {busy && <span className="ce-item-shimmer" aria-hidden="true" />}
          </span>
        )}
        {broken && <span className="visually-hidden">This image did not load.</span>}
        {canPick && <input ref={fileRef} type="file" accept={ACCEPT_ATTR} hidden onChange={fill} aria-label={`Choose the image for ${label}`} />}
        {empty && canPick && (
          <button type="button" className="v-stretch ce-item-pick" disabled={busy} aria-label={busy ? `Uploading the image for ${label}` : `Add the image for ${label}`} onClick={() => fileRef.current?.click()}>Add the image for {label}</button>
        )}
      </span>
      <Stack gap={2}>
        <Row gap={2} align="center" justify="between" wrap={false}>
          <span className="ce-item-n">{letter}{index + 1}</span>
          {!readOnly && (
            <Menu label={`Item ${letter}${index + 1} actions`} items={[
              { id: 'up', label: 'Move up', icon: 'ChevronLeft', disabled: index === 0, onSelect: () => onMove(-1) },
              { id: 'down', label: 'Move down', icon: 'ChevronDown', disabled: index === count - 1, onSelect: () => onMove(1) },
              ...(canPick && !empty ? [{ id: 'replace', label: 'Replace image', icon: 'Image01', onSelect: () => fileRef.current?.click() }] : []),
              'divider',
              { id: 'del', label: 'Delete image', icon: 'Trash01', danger: true, onSelect: onDelete },
            ]} />
          )}
        </Row>
        <Select label="Kind" options={KIND_OPTIONS} value={item.kind || 'other'} disabled={readOnly} onChange={(e) => onWrite({ kind: e.target.value })} />
        <Input label="Caption" value={item.caption} maxLength={200} disabled={readOnly} placeholder="One line under it"
          onChange={(e) => onWrite({ caption: e.target.value.slice(0, 200) })} />
        <InlineEdit value={item.image || ''} onSave={(v) => onWrite({ image: String(v || '').trim().slice(0, 600) })} label={`Image link for ${letter}${index + 1}`} placeholder="Image link" readOnly={readOnly} className="ce-item-link" />
      </Stack>
    </div>
  );
}

/* ── One direction ────────────────────────────────────────────────── */
function DirectionCard({ d, index, count, readOnly, desktop, review, locked, onWrite, onMove, onDuplicate, onDelete }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const drag = useRef(null);
  const [progress, setProgress] = useState(null); // { done, total } while a batch uploads
  const letter = letterOf(index);
  const items = itemsOf(d);
  const room = MAX_ITEMS - items.length;

  const writeItems = (next) => onWrite({ items: next.map((it, k) => ({ ...it, order: k })) });
  const addImages = (urls, kind) => {
    const fresh = urls.slice(0, Math.max(0, room)).map((u, k) => blankItem(u, items.length + k, kind));
    if (fresh.length) writeItems([...items, ...fresh]);
    return fresh.length;
  };
  const pick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const batch = files.slice(0, Math.max(0, room));
    if (!batch.length) { toast.error(`A direction holds ${MAX_ITEMS} images.`); return; }
    const urls = [];
    for (let i = 0; i < batch.length; i += 1) {
      setProgress({ done: i, total: batch.length });
      const res = await uploadToCloudinary(batch[i]);  
      if (res.url) urls.push(res.url); else toast.error(res.error);
    }
    setProgress(null);
    const n = addImages(urls);
    if (n) toast.success(n === 1 ? 'Image added.' : `${n} images added.`);
  };
  const moveItem = (i, by) => {
    const j = i + by; if (j < 0 || j >= items.length) return;
    const next = [...items]; const [it] = next.splice(i, 1); next.splice(j, 0, it);
    writeItems(next);
  };

  return (
    <Card className="ce-dir">
      <Row gap={2} align="center" justify="between" wrap={false}>
        <Row gap={2} align="center" wrap={false} style={{ minWidth: 0 }}>
          <span className="ce-letter" aria-hidden="true">{letter}</span>
          <p className="pb-card-h ce-dir-h lay-truncate">Direction {letter}{d.name ? `, ${d.name}` : ''}</p>
        </Row>
        {!readOnly && (
          <Menu label={`Direction ${letter} actions`} items={[
            { id: 'up', label: 'Move up', icon: 'ChevronLeft', disabled: index === 0, onSelect: () => onMove(-1) },
            { id: 'down', label: 'Move down', icon: 'ChevronDown', disabled: index === count - 1, onSelect: () => onMove(1) },
            { id: 'dup', label: 'Duplicate', icon: 'Copy01', disabled: count >= MAX_DIRECTIONS, onSelect: onDuplicate },
            'divider',
            { id: 'del', label: 'Delete direction', icon: 'Trash01', danger: true, onSelect: onDelete },
          ]} />
        )}
      </Row>
      <Input label="Name" value={d.name} maxLength={80} disabled={readOnly} placeholder="Warm and hand drawn"
        hint="What they will call it when they text you back." onChange={(e) => onWrite({ name: e.target.value.slice(0, 80) })} />
      {review && (locked || readOnly
        ? <p className="ce-note">{needsDecision(d) ? 'Needs a decision.' : 'For reference, no answer asked.'}{locked ? ' Locked until you reopen it for review.' : ''}</p>
        : (
          <div className="v-field">
            <span className="v-field-label">What they do with it</span>
            <SegmentedControl label={`Direction ${letter}, what the client does`} size="sm" options={[{ id: 'decide', label: 'Needs a decision' }, { id: 'ref', label: 'For reference' }]}
              value={needsDecision(d) ? 'decide' : 'ref'} onChange={(id) => onWrite({ needsDecision: id === 'decide' })} />
            {!needsDecision(d) && <p className="ce-note">Shown to them, but no answer asked. Good for a mood board or a color study.</p>}
          </div>
        ))}
      <Textarea label="Why this one" rows={3} maxLength={600} value={d.rationale} disabled={readOnly}
        placeholder="Two or three lines on what this direction does for them."
        hint={`They read this before the images. ${d.rationale.length} of 600.`} onChange={(e) => onWrite({ rationale: e.target.value.slice(0, 600) })} />
      <div className="v-field">
        <Row gap={2} align="center" justify="between" wrap>
          <span className="v-field-label">Images ({items.length} of {MAX_ITEMS})</span>
          {!readOnly && (
            <Row gap={2} align="center" wrap>
              {cloudinaryEnabled && (
                <>
                  <input ref={fileRef} type="file" accept={ACCEPT_ATTR} multiple hidden onChange={pick} aria-label={`Add images to Direction ${letter}`} />
                  <Button size="md" variant="secondary" icon="Upload01" loading={!!progress} disabled={room <= 0} onClick={() => fileRef.current?.click()}>
                    {progress ? `${progress.done + 1} of ${progress.total}` : 'Add images'}
                  </Button>
                </>
              )}
              <InlineEdit value="" onSave={(v) => { const u = String(v || '').trim(); if (u && addImages([u])) toast.success('Image added.'); }} label={`Paste an image link for Direction ${letter}`} placeholder="Paste a link" className="ce-paste" />
            </Row>
          )}
        </Row>
        {items.length ? (
          <div className="ce-items">
            {items.map((it, i) => (
              <ItemCard key={it.id} item={it} letter={letter} index={i} count={items.length} readOnly={readOnly}
                onWrite={(next) => writeItems(items.map(x => (x.id === it.id ? { ...x, ...next } : x)))}
                onMove={(by) => moveItem(i, by)}
                onDelete={() => writeItems(items.filter(x => x.id !== it.id))}
                dragProps={!readOnly && desktop ? {
                  draggable: true,
                  onDragStart: () => { drag.current = i; },
                  onDragOver: (e) => e.preventDefault(),
                  onDrop: () => { const from = drag.current; drag.current = null; if (from == null || from === i) return; moveItem(from, i - from); },
                } : {}} />
            ))}
          </div>
        ) : <p className="ce-note">{COPY.concepts.editor.noImages}</p>}
      </div>
    </Card>
  );
}

/* ── The page ─────────────────────────────────────────────────────── */
export default function AdminConceptsEditor({
  lead, sets = [], projects = [], loading = false, error = false, onRetry, onCreate, onPatch, onPatchProject, onBack, setId: setIdProp = '', readOnly = false,
}) {
  const toast = useToast();
  const shell = useShell();
  const [confirm, confirmDialog] = useConfirm();
  const showSkel = useDelayedLoading(loading);
  const desktop = useMediaQuery('(hover: hover) and (pointer: fine)');
  /* The client answers while this page is open somewhere: take what the server holds when the page comes back into view. */
  useEffect(() => {
    if (!onRetry) return undefined;
    const back = () => { if (document.visibilityState === 'visible') onRetry(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
  }, [onRetry]);
  const roundLog = useRoundLog({ onPatchProject });

  const mine = useMemo(() => setsOf(sets, lead?._id), [sets, lead]);
  const byRound = useMemo(() => [...mine].sort((a, b) => (a.round || 0) - (b.round || 0)), [mine]);
  const [activeId, setActiveId] = useState(setIdProp);
  const active = mine.find(s => String(s._id) === String(activeId)) || mine.find(s => !s.archived) || mine[0] || null;
  useEffect(() => { if (setIdProp) setActiveId(setIdProp); }, [setIdProp]);

  const saved = useMemo(() => draftOf(active), [active]);
  const [draft, setDraft] = useState(saved);
  const dirty = !!active && !sameDraft(draft, saved);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);

  /* Re-seed against the set the draft was seeded FROM (the Planner's
     lesson): a switch of set, or a record that changed underneath with no
     local edits, takes the stored copy; local edits stay. */
  const seededFrom = useRef(saved);
  const seededId = useRef(active?._id);
  useEffect(() => {
    if (seededFrom.current === saved && seededId.current === active?._id) return;
    const prev = seededFrom.current; const same = seededId.current === active?._id;
    seededFrom.current = saved; seededId.current = active?._id;
    setDraft(d => (!same || sameDraft(d, prev) ? saved : d));
  }, [saved, active]);

  const write = useCallback((next) => setDraft(d => ({ ...d, ...next })), []);
  const writeDirections = useCallback((next) => setDraft(d => ({ ...d, directions: next.map((x, i) => ({ ...x, order: i })) })), []);

  const save = useCallback(async (opts) => {
    if (saving || !active) return false;
    setSaving(true);
    const ok = await onPatch(active._id, draft);
    setSaving(false);
    if (ok) { if (!opts?.quiet) toast.success('Saved.'); } else if (!opts?.quiet) toast.error(COPY.error.save);
    return ok;
  }, [saving, active, draft, onPatch, toast]);
  const saveFirst = useCallback(async () => (dirtyRef.current ? save({ quiet: true }) : true), [save]);
  const saveStatus = useAutoSave({ dirty, saving, save, watch: draft });

  /* Back saves first; only a save that fails asks before the changes are let go. */
  const leave = useCallback(async () => {
    if (!dirtyRef.current) { onBack(); return; }
    if (await save({ quiet: true })) { onBack(); return; }
    const yes = await confirm({ title: 'Leave without saving?', body: 'Your changes to these concepts could not be saved yet.', confirmLabel: 'Leave', danger: true });
    if (yes) onBack();
  }, [confirm, onBack, save]);
  /* A phone (milestone 4): the sets and a row per part (Setup, each direction, Send, Feedback); a row opens that part on its own screen
     with a Done. One draft lives here and carries across; Save is on the overview. */
  const phone = useMediaQuery('(max-width: 767px)');
  const { selId: step, open: openStep, close: closeStep } = useSelection('concepts-step');
  const inStep = phone && !!step;
  const stepTitle = step ? (step.startsWith('dir:') ? `Direction ${'ABCDEF'[Math.max(0, draft.directions.findIndex(d => `dir:${d.id}` === step))] || ''}`.trim() : step) : undefined;
  useTopBar({ title: inStep ? stepTitle : undefined, back: inStep ? closeStep : leave, actions: inStep ? [{ id: 'done', label: 'Done', icon: 'Check', onClick: closeStep }] : undefined });
  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); if (dirtyRef.current) save(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);
  useEffect(() => {
    const onUnload = (e) => { if (!dirtyRef.current) return undefined; e.preventDefault(); e.returnValue = ''; return ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  /* Immediate actions. */
  const switchTo = useCallback(async (id) => {
    if (String(id) === String(active?._id)) return;
    if (dirtyRef.current && !(await save({ quiet: true }))) {
      const yes = await confirm({ title: 'Switch sets without saving?', body: 'Your changes to this set could not be saved yet.', confirmLabel: 'Switch', danger: true });
      if (!yes) return;
    }
    setActiveId(String(id));
  }, [active, confirm, save]);
  const newSet = useCallback(async () => {
    if (!lead || busy) return;
    if (!(await saveFirst())) return;
    setBusy(true);
    const item = await onCreate({ leadId: String(lead._id), title: '', round: 1, intro: '', directions: [blankDirection(0)] });
    setBusy(false);
    if (item) { setActiveId(String(item._id)); toast.success('New set started.'); } else toast.error(COPY.error.save);
  }, [lead, busy, saveFirst, onCreate, toast]);
  const nextRound = useCallback(async () => {
    if (!active || busy) return;
    if (!(await saveFirst())) return;
    setBusy(true);
    const item = await onCreate(nextRoundOf({ ...active, ...draft }));
    setBusy(false);
    if (item) { setActiveId(String(item._id)); toast.success(`Round ${item.round} started from round ${active.round}. It is a draft until you send it.`); }
    else toast.error(COPY.error.save);
  }, [active, busy, draft, saveFirst, onCreate, toast]);
  /* Send to client (email safety, prompt 1 of 3): a confirm, then the link works, then Tell them: Email it opens Compose on the concepts
     ready email (its Send writes a draft the send sheet shows before anything goes), Text it writes a text draft with the link and opens
     the send sheet, whose Text it opens Messages with it filled. Nothing here sends an email. */
  const [tell, setTell] = useState(false);
  const send = useCallback(async () => {
    if (!active || busy) return;
    if (!(await saveFirst())) return;
    const yes = await confirm({ title: 'Send these concepts?', body: 'Their link starts working and the time is stamped. Then tell them: email it or text them the link. Nothing goes out until you tap Send on the email or the text.', confirmLabel: 'Send to client' });
    if (!yes) return;
    setBusy(true);
    const ok = await onPatch(active._id, { status: 'sent' });
    setBusy(false);
    if (!ok) { toast.error(COPY.error.save); return; }
    toast.success(COPY.concepts.editor.sent);
    setTell(true);
  }, [active, busy, saveFirst, onPatch, toast, confirm]);
  const shareIt = async () => {
    if (!lead || !active) return;
    const first = String(lead.askFor || '').trim().split(/[\s,]+/)[0];
    const text = `Hey${first ? ` ${first}` : ''}, your concepts are ready: ${publicUrl(active)}`;
    try { await navigator.share(sharePayload('Your concepts', text, publicUrl(active))); setTell(false); } catch (e) { if (!shareWasCancelled(e)) toast.error('The share sheet would not open.'); }
  };
  const emailIt = () => { setTell(false); if (lead) shell?.openCompose?.(lead, { templateId: 'concepts_ready' }); };
  const textIt = async () => {
    if (!lead || !active) return;
    const first = String(lead.askFor || '').trim().split(/[\s,]+/)[0];
    const r = await apiFetch('/api/admin/email/drafts', { method: 'POST', body: { channel: 'text', recordId: String(lead._id), subject: 'Your concepts are ready', body: `Hey${first ? ` ${first}` : ''}, your concepts are ready: ${publicUrl(active)}`, reason: 'Concepts sent' } });
    if (!r.ok) { toast.error(r.data?.error || COPY.error.save); return; }
    setTell(false);
    shell?.openSendSheet?.({ _id: r.data.logId });
  };
  const regenerate = useCallback(async () => {
    if (!active) return;
    const yes = await confirm({ title: 'Make a new link?', body: 'The link they have stops working immediately. Anyone still holding the old one gets a not active page, and you will need to send them the new one.', confirmLabel: 'Make a new link', danger: true });
    if (!yes) return;
    const ok = await onPatch(active._id, { regenerate: true });
    if (ok) toast.success('New link made. The old one stopped working.'); else toast.error(COPY.error.save);
  }, [active, confirm, onPatch, toast]);
  const archive = useCallback(async () => {
    if (!active) return;
    const yes = await confirm({ title: 'Archive this set?', body: 'Their link stops working and the set leaves the list. Nothing is deleted; the feedback stays on the record.', confirmLabel: 'Archive', danger: true });
    if (!yes) return;
    const ok = await onPatch(active._id, { archived: true });
    if (ok) toast.success('Set archived.'); else toast.error(COPY.error.save);
  }, [active, confirm, onPatch, toast]);
  const reopen = useCallback(async () => {
    if (!active) return;
    const yes = await confirm({ title: 'Reopen for review?', body: 'Their answers are cleared from the items and kept in the history below. The set goes back to sent, so the same link lets them answer again.', confirmLabel: 'Reopen for review' });
    if (!yes) return;
    if (!(await saveFirst())) return;
    const ok = await onPatch(active._id, { reopen: true });
    if (ok) toast.success('Reopened. Their old answers are kept in history.'); else toast.error(COPY.error.save);
  }, [active, confirm, saveFirst, onPatch, toast]);
  const copyLink = useCallback(async (url) => {
    try { await navigator.clipboard.writeText(url); toast.success('Link copied.'); } catch { toast.error(COPY.error.copy); }
  }, [toast]);

  /* Directions. */
  const addDirection = () => { if (draft.directions.length < MAX_DIRECTIONS) writeDirections([...draft.directions, blankDirection(draft.directions.length)]); };
  const moveDirection = (i, by) => { const j = i + by; if (j < 0 || j >= draft.directions.length) return; const next = [...draft.directions]; const [d] = next.splice(i, 1); next.splice(j, 0, d); writeDirections(next); };
  const duplicateDirection = (i) => {
    if (draft.directions.length >= MAX_DIRECTIONS) return;
    const d = draft.directions[i];
    const copy = { ...d, id: blankDirection().id, name: d.name ? `${d.name} copy` : '', items: d.items.map((it, k) => ({ ...it, id: blankItem('').id, order: k })) };
    const next = [...draft.directions]; next.splice(i + 1, 0, copy); writeDirections(next);
  };
  const deleteDirection = async (i) => {
    const d = draft.directions[i];
    const yes = await confirm({ title: `Delete Direction ${letterOf(i)}?`, body: d.items.length ? `Its ${d.items.length} image${d.items.length === 1 ? '' : 's'} go with it. This is part of your draft until you save.` : 'This is part of your draft until you save.', confirmLabel: 'Delete', danger: true });
    if (yes) writeDirections(draft.directions.filter((_, k) => k !== i));
  };

  /* Revision awareness: the linked project, else the client's active one. */
  const leadProjects = useMemo(() => projectsOf(projects, lead?._id), [projects, lead]);
  const project = leadProjects.find(p => String(p._id) === String(draft.projectId)) || activeProject(projects, lead?._id);
  const logExtraRound = useCallback(async () => {
    if (!project) return;
    const fee = extraRoundFeeFor(project);
    const yes = await confirm({ title: 'Log an extra round?', body: `${money(fee)} lands on ${project.name}'s schedule as an unpaid line, and the round is written to its log.`, confirmLabel: 'Log the round' });
    if (!yes) return;
    const ok = await onPatchProject(project._id, roundLogPatch(project, { note: `Concepts round ${active?.round || 1}, from the editor`, extra: true }));
    if (ok) toast.success(`Extra round logged. ${money(fee)} added to the schedule.`); else toast.error(COPY.error.save);
  }, [project, confirm, onPatchProject, active, toast]);

  if (!lead) {
    return (
      <PageShell className="aa-main aa-main--wide">
        <ScrollArea wide="form">
          {loading
            ? <Section title="Concepts" description=" " loading><Stack gap={3}>{[1, 2, 3].map(i => <Card key={i}><SkeletonText lines={3} /></Card>)}</Stack></Section>
            : <EmptyState icon="LayersThree01" title="Record not found" description="That record is not in the list any more." action={<Button onClick={onBack}>Back</Button>} />}
        </ScrollArea>
      </PageShell>
    );
  }

  const name = lead.showcase?.displayName || lead.business || 'Client';
  const status = active ? statusOf(active) : null;
  const st = status ? conceptSetStatusOf(status) : null;
  const url = active ? publicUrl(active) : '';
  const isDraft = status === 'draft';
  const blocked = active ? sendBlockReason({ ...active, ...draft }) : 'No set yet.';
  const timeline = active ? timelineOf(active) : [];
  const approvedId = active?.approvedDirectionId || '';
  const used = project ? revisionsUsed(project) : 0;
  const max = project ? revisionsMax(project) : 0;
  const C = COPY.concepts.editor;
  const review = isReview(draft);
  const locked = !!active && isLocked(active);
  const toAnswer = decisionItems(draft).length;
  const forRef = draft.directions.length - toAnswer;
  /* The live line under the mode: what the client will be asked, as it stands in the draft. */
  const previewLine = review
    ? (toAnswer ? `Client will review ${toAnswer} item${toAnswer === 1 ? '' : 's'}${forRef ? `, ${forRef} for reference` : ''}.` : 'Nothing needs a decision yet, so this cannot be sent.')
    : `Client will pick one of ${draft.directions.length} direction${draft.directions.length === 1 ? '' : 's'}.`;
  const modeLabel = (CONCEPT_APPROVAL_MODES.find(m => m.id === approvalModeOf(draft)) || CONCEPT_APPROVAL_MODES[0]).label;
  const setupCard = (
              <Card className="ce-setup">
                <p className="pb-card-h">Setup</p>
                <Input label="Title" value={draft.title} maxLength={120} disabled={readOnly} placeholder={`Concepts for ${name}`}
                  hint="The page heading. Leave it empty for the default." onChange={(e) => write({ title: e.target.value.slice(0, 120) })} />
                <Textarea label="Intro" rows={3} maxLength={600} value={draft.intro} disabled={readOnly}
                  placeholder="Here are three directions for the new look. Each one comes from what you told me on the call."
                  hint={`This is the first thing they read. ${draft.intro.length} of 600.`} onChange={(e) => write({ intro: e.target.value.slice(0, 600) })} />
                {leadProjects.length > 0 && (
                  <Select label="Linked project" hint="Optional. Revision rounds count against it." disabled={readOnly} value={draft.projectId}
                    options={[{ id: '', label: 'None' }, ...leadProjects.map(p => ({ id: String(p._id), label: p.name || 'Project' }))]}
                    onChange={(e) => write({ projectId: e.target.value })} />
                )}
                <div className="ce-mode">
                  <span className="v-field-label">Approval mode</span>
                  {locked || readOnly ? (
                    <>
                      <p className="ce-mode-now">{modeLabel}{review && draft.allowPass ? ', Not this one allowed' : ''}{locked ? ', locked' : ''}</p>
                      {locked && <p className="ce-note">{name} has sent their answers, so the mode and which items need one stay as they were. Reopen for review to change them. Their old answers stay in history.</p>}
                      {locked && !readOnly && <Row gap={2} wrap><Button variant="secondary" size="md" icon="RefreshCw01" onClick={reopen} className="ce-reopen">Reopen for review</Button></Row>}
                    </>
                  ) : (
                    <>
                      <SegmentedControl label="Approval mode" full options={CONCEPT_APPROVAL_MODES.map(m => ({ id: m.id, label: m.label }))} value={approvalModeOf(draft)} onChange={(id) => write({ approvalMode: id })} />
                      <p className="ce-note">{(CONCEPT_APPROVAL_MODES.find(m => m.id === approvalModeOf(draft)) || {}).hint}</p>
                      {review && <Toggle checked={!!draft.allowPass} onChange={(v) => write({ allowPass: v })} label={'Allow "Not this one"'} description="They can pass on an item instead of approving it or asking for changes." className="ce-pass" />}
                    </>
                  )}
                  <p className={`ce-preview${review && !toAnswer ? ' is-warn' : ''}`} role="status">{previewLine}</p>
                </div>
              </Card>
  );
  const dirCard = (d, i) => (
    <DirectionCard key={d.id} d={d} index={i} count={draft.directions.length} readOnly={readOnly} desktop={desktop} review={review} locked={locked}
                  onWrite={(next) => writeDirections(draft.directions.map(x => (x.id === d.id ? { ...x, ...next } : x)))}
                  onMove={(by) => moveDirection(i, by)} onDuplicate={() => duplicateDirection(i)} onDelete={() => deleteDirection(i)} />
  );
  const dirCards = (<>
    {draft.directions.map((d, i) => dirCard(d, i))}
              {!readOnly && (
                <Row gap={2} align="center" wrap>
                  <Button variant="secondary" icon="Plus" onClick={addDirection} disabled={draft.directions.length >= MAX_DIRECTIONS} className="ce-add-dir">Add direction</Button>
                  {draft.directions.length >= MAX_DIRECTIONS && <span className="dt-muted">Six is the most a client can weigh at once.</span>}
                </Row>
              )}
  </>);
  const sendCard = !active ? null : (
              <Card className="ce-send">
                <p className="pb-card-h">Send</p>
                {isDraft ? (
                  <>
                    <Row gap={2} align="center" wrap>
                      <Button icon="Send01" onClick={send} disabled={!!blocked || readOnly} loading={busy}>Send to client</Button>
                      {blocked && <span className="ce-note">{blocked}</span>}
                    </Row>
                    <p className="ce-note">{C.sendHelp}</p>
                  </>
                ) : (
                  <>
                    <div className="v-field">
                      <span className="v-field-label">Their link</span>
                      <Row gap={1} align="center" wrap>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="sc-url lay-truncate">{url}</a>
                        <IconButton icon="Copy01" label="Copy concepts link" variant="ghost" onClick={() => copyLink(url)} />
                      </Row>
                      <p className="ce-note">{C.textIt}</p>
                    </div>
                    <Row gap={2} align="center" wrap>
                      <span className="dt-muted">{active.sentAt ? `Sent ${relativeTime(active.sentAt)}.` : ''} {active.lastViewedAt ? `Last opened ${relativeTime(active.lastViewedAt)}.` : 'Not opened yet.'}</span>
                    </Row>
                    {!readOnly && !active.archived && (
                      <Row gap={2} wrap>
                        <Button variant="secondary" size="md" icon="RefreshCw01" onClick={regenerate}>Make a new link</Button>
                        <Button variant="ghost" size="md" icon="Archive" onClick={archive}>Archive this set</Button>
                      </Row>
                    )}
                  </>
                )}
              </Card>
  );
  /* Review each: what the client answered, item by item, and the one action their change requests lead to. */
  const tally = active ? reviewTally(active) : null;
  const sentIn = !!(active && isLocked(active));
  const resultsLine = active && isReview(active) ? (sentIn ? (tallyLine(tally) || 'Answers in') : (['draft', 'archived'].includes(status) ? '' : reviewLine(active))) : '';
  const changeNote = active ? roundNote(active) : '';
  const logAsRound = () => { if (project) roundLog.open(project, changeNote); };
  const resultsCard = !active || !isReview(active) ? null : (
              <Card className="ce-results">
                <Row gap={2} align="center" justify="between" wrap>
                  <p className="pb-card-h">{sentIn ? 'Their answers' : 'Their answers so far'}</p>
                  {sentIn && active.submittedAt && <span className="dt-muted">Sent {relativeTime(active.submittedAt)}</span>}
                </Row>
                {resultsLine ? <p className="ce-results-line" role="status">{resultsLine}</p> : <p className="ce-note">{isDraft ? 'Nothing yet. Answers arrive here once they open the link.' : 'Nothing answered yet.'}</p>}
                {!sentIn && tally && tally.answered > 0 && <p className="ce-note">Not sent yet. They can still change these before they send.</p>}
                <ol className="ce-answers">
                  {decisionItems(active).map((d) => {
                    const a = decisionOf(d); const info = a ? conceptDecisionOf(a.status) : null;
                    return (
                      <li key={d.id} className={`ce-ans${a ? ` ce-ans--${a.status}` : ''}`}>
                        <Row gap={2} align="center" wrap>
                          <span className="ce-ans-dir">{directionLabel(active, d.id)}</span>
                          {info ? <Pill tone={info.tone} label={info.label} size="sm" icon={info.icon} variant={a.status === 'pass' ? 'soft' : 'solid'} /> : <Pill tone="neutral" label="Waiting" size="sm" icon={false} variant="soft" />}
                          {a?.decidedAt && <span className="dt-muted">{fmtDateTime(a.decidedAt)}</span>}
                        </Row>
                        {a?.note ? <p className="ce-fb-body">{a.note}</p> : null}
                      </li>
                    );
                  })}
                </ol>
                {draft.directions.some(d => !needsDecision(d)) && <p className="ce-note">{draft.directions.filter(d => !needsDecision(d)).length} for reference, no answer asked.</p>}
                {sentIn && tally && tally.changes > 0 && !readOnly && (
                  <div className="ce-loground">
                    <Row gap={2} align="center" wrap>
                      <Button variant="secondary" size="md" icon="Plus" onClick={logAsRound} disabled={!project} className="ce-log-round">Log as a round</Button>
                      <span className="ce-note">{project ? 'Opens Log a round with their change notes filled in as one round. Nothing is logged until you confirm it.' : 'Link a project in Setup first, so the round has somewhere to land.'}</span>
                    </Row>
                  </div>
                )}
                {submissionsOf(active).length > 0 && (
                  <details className="ce-history">
                    <summary>Answer history ({submissionsOf(active).length})</summary>
                    <ol className="ce-answers">
                      {submissionsOf(active).map((sb) => (
                        <li key={sb.id || sb.at} className="ce-ans">
                          <span className="ce-ans-dir">{fmtDateTime(sb.at)}{sb.name ? `, ${sb.name}` : ''}</span>
                          <p className="ce-note">{tallyLine({ approved: (sb.answers || []).filter(x => x.status === 'approved').length, changes: (sb.answers || []).filter(x => x.status === 'changes').length, pass: (sb.answers || []).filter(x => x.status === 'pass').length })}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </Card>
  );
  const feedbackCard = !active ? null : (
              <Card className="ce-feedback">
                <p className="pb-card-h">Feedback</p>
                {approvedId && (
                  <div className="ce-approved">
                    <Icon icon="Check" size={16} />
                    <span>{name} picked {directionLabel(active, approvedId)}{active.approvedAt ? `, ${relativeTime(active.approvedAt)}` : ''}.</span>
                  </div>
                )}
                {timeline.length ? (
                  <ol className="ce-timeline">
                    {timeline.map((f, i) => {
                      const a = conceptFeedbackActionOf(f.action);
                      return (
                        <li key={`${f.at}-${i}`} className={`ce-fb ce-fb--${f.action}`}>
                          <Row gap={2} align="center" wrap>
                            <Pill tone={a.tone} label={a.label} size="sm" icon={a.icon} variant={f.action === 'note' ? 'soft' : 'solid'} />
                            {f.directionId && <span className="ce-fb-dir">{directionLabel(active, f.directionId)}</span>}
                            <span className="dt-muted">{f.name ? `${f.name}, ` : ''}{fmtDateTime(f.at)}</span>
                          </Row>
                          {f.note && <p className="ce-fb-body">{f.note}</p>}
                        </li>
                      );
                    })}
                  </ol>
                ) : <p className="ce-note">{isDraft ? C.feedbackDraft : C.feedbackNone}</p>}
                {project && (
                  <div className={`ce-rounds${used >= max ? ' is-over' : ''}`}>
                    <Row gap={2} align="center" justify="between" wrap>
                      <span className="ce-rounds-h">Revision rounds on {project.name}: {used} of {max} used</span>
                      {!readOnly && <Button size="md" variant={used >= max ? 'primary' : 'secondary'} onClick={logExtraRound}>Log extra round on the project</Button>}
                    </Row>
                    {used >= max
                      ? <p className="ce-note">Both included rounds are used. The next one is {money(extraRoundFeeFor(project))} and lands on the schedule as an unpaid line. Never discount by cutting price.</p>
                      : <p className="ce-note">Each change request the client sends is usually one round. Log it on the project so the count stays honest.</p>}
                  </div>
                )}
              </Card>
  );

  return (
    <PageShell className="aa-main aa-main--wide pl-page sb-host">
      <ScrollArea wide="form" className="pl-scroll">
        <div className="pl-topbar">
          <Row gap={2} align="center" justify="between" wrap>
            <Row gap={2} align="center" wrap style={{ minWidth: 0 }}>
              <h1 className="pl-page-title lay-title">{name}</h1>
              {st && <Pill tone={st.tone} label={st.label} size="sm" icon={false} variant={status === 'approved' || status === 'changes' ? 'solid' : 'soft'} />}
            </Row>
            <Row gap={2} align="center" wrap>
              <Button variant="secondary" icon="LinkExternal01" disabled={!url || isDraft} title={isDraft ? C.previewDraft : undefined}
                onClick={() => window.open(url, '_blank', 'noopener')}>Preview</Button>
              <Button variant="secondary" icon="Monitor01" disabled={!url || isDraft} title={isDraft ? C.previewDraft : 'Opens the client page with the approve and feedback controls hidden, for showing in a meeting.'}
                onClick={() => window.open(`${url}?present=1`, '_blank', 'noopener')}>Present</Button>
            </Row>
          </Row>
        </div>

        <div className="pl-page-body">
          {error && !mine.length ? (
            <Card><ErrorState title={COPY.error.sets.title} description={COPY.error.sets.description} onRetry={onRetry} /></Card>
          ) : showSkel ? (
            <Stack gap={3} aria-busy="true">{[1, 2, 3].map(i => <Card key={i}><SkeletonText lines={3} /></Card>)}</Stack>
          ) : !active ? (
            <Stagger className="v-stack"><Card><EmptyState icon="LayersThree01" title={COPY.empty['concepts.lead'].title} description={COPY.empty['concepts.lead'].description}
              action={readOnly ? undefined : { label: COPY.empty['concepts.lead'].action, onClick: newSet }} /></Card></Stagger>
          ) : (
            <Stagger className="v-stack" style={{ gap: 'var(--v-space-4)' }}>
              {!inStep && (<Card className="ce-sets">
                <Row gap={2} align="center" justify="between" wrap>
                  <Tabs label="Sets" value={String(active._id)} onChange={switchTo}
                    tabs={byRound.map(s => ({ id: String(s._id), label: `Round ${s.round || 1}${s.archived ? ', archived' : ''}` }))} />
                  {!readOnly && (
                    <Row gap={2} align="center" wrap>
                      <Button size="md" variant="secondary" icon="Plus" onClick={newSet} loading={busy}>New set</Button>
                      <Button size="md" variant="secondary" icon="RefreshCw01" onClick={nextRound} loading={busy} disabled={!draft.directions.length}>Start next round</Button>
                    </Row>
                  )}
                </Row>
              </Card>)}

              {(!phone || step === 'Setup') && setupCard}
              {!inStep && phone && (
                <Stack gap={2}>
                  <ListRow title="Setup" subtitle={draft.title || `Concepts for ${name}`} onClick={() => openStep('Setup')} />
                  {draft.directions.map((d, i) => <ListRow key={d.id} title={`Direction ${'ABCDEF'[i]}`} subtitle={`${d.name || 'Not named yet'}${review && !needsDecision(d) ? ', for reference' : ''}`} onClick={() => openStep(`dir:${d.id}`)} />)}
                  {!readOnly && <Button variant="secondary" icon="Plus" onClick={addDirection} disabled={draft.directions.length >= MAX_DIRECTIONS} className="ce-add-dir">Add direction</Button>}
                  <ListRow title="Send" subtitle={isDraft ? (blocked || 'Ready to send') : (active.sentAt ? `Sent ${relativeTime(active.sentAt)}` : 'Sent')} onClick={() => openStep('Send')} />
                  <ListRow title="Feedback" subtitle={isReview(active) ? (reviewLine(active) || 'Nothing answered yet') : approvedId ? `Picked ${directionLabel(active, approvedId)}` : `${timeline.length} ${timeline.length === 1 ? 'note' : 'notes'}`} onClick={() => openStep('Feedback')} />
                </Stack>
              )}
              {!phone && dirCards}
              {phone && step && step.startsWith('dir:') && draft.directions.map((d, i) => (`dir:${d.id}` === step ? dirCard(d, i) : null))}
              {(!phone || step === 'Send') && sendCard}
              {(!phone || step === 'Feedback') && resultsCard}
              {(!phone || step === 'Feedback') && feedbackCard}
            </Stagger>
          )}
        </div>
      </ScrollArea>

      <SaveChip status={saveStatus} />
      {tell && lead && (
        <Sheet open onClose={() => setTell(false)} title="Tell them" label="Tell them the concepts are ready" description="Their link works now. Pick how to send it; you read it before anything goes." width={440} className="ce-tell"
          footer={<Button variant="ghost" onClick={() => setTell(false)}>Later</Button>}>
          <Stack gap={2}>
            <ListRow leading={<Icon icon="Mail01" size="var(--v-icon-md)" />} title="Email it" subtitle="The concepts ready email, in Compose" onClick={emailIt} className="ce-tell-email" />
            <ListRow leading={<Icon icon="MessageCircle01" size="var(--v-icon-md)" />} title="Text it" subtitle={lead.phone ? 'The link in a text, from Messages' : 'No phone on the record'} onClick={lead.phone ? textIt : undefined} className="ce-tell-text" />
            {canShare() && <ListRow leading={<Icon icon="Share01" size="var(--v-icon-md)" />} title="Share" subtitle="The link in the phone's share sheet" onClick={shareIt} className="ce-tell-share" />}
          </Stack>
        </Sheet>
      )}
      {confirmDialog}
      {roundLog.modal}
      <style>{saveBarStyles + imageFieldStyles + ceStyles}</style>
    </PageShell>
  );
}

export const ceStyles = `
  .pl-scroll { --v-scroll-extra: var(--sb-scroll-extra); }
  .pl-topbar { position: sticky; top: 0; z-index: 5; padding: var(--v-space-3) 0; background: var(--v-surface-1); border-bottom: 1px solid var(--v-border-1); }
  .pl-page-title { font-size: var(--v-text-lg); font-weight: 700; color: var(--v-text-1); margin: 0; min-width: 0; }
  .pl-page-body { padding-top: var(--v-space-4); }
  .ce-mode { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .ce-mode-now { margin: 0; font-weight: var(--v-weight-bold); color: var(--v-text-1); }
  .ce-preview { margin: 0; font-size: var(--v-text-sm); color: var(--v-text-2); }
  .ce-preview.is-warn { color: var(--v-status-danger-text); }
  .ce-note { margin: var(--v-space-1) 0 0; font-size: var(--v-text-xs); color: var(--v-text-3); }
  .ce-sets .v-tabs { border-bottom: 0; }
  .ce-letter {
    display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
    width: 32px; height: 32px; border-radius: var(--v-radius-md);
    background: var(--v-status-callback-soft); color: var(--v-status-callback-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-sm);
  }
  .ce-dir-h { margin: 0; min-width: 0; }
  .ce-items { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--v-space-3); margin-top: var(--v-space-2); }
  @media (min-width: 768px) { .ce-items { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); } }
  .ce-item { display: flex; flex-direction: column; gap: var(--v-space-2); min-width: 0; padding: var(--v-space-2); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .ce-item-img { aspect-ratio: 1 / 1; background: var(--v-surface-3); border: 1px solid var(--v-border); }
  .ce-item-img img { object-fit: contain; }
  .ce-item-empty { position: relative; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; color: var(--v-text-3); }
  .ce-item-empty-in { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-2); padding: var(--v-space-2); text-align: center; }
  .ce-item-hint { font-size: var(--v-text-sm); color: var(--v-text-2); }
  .ce-item-shimmer { position: absolute; inset: 0; background: linear-gradient(105deg, transparent 38%, var(--v-surface-2) 50%, transparent 62%); background-size: 240% 100%; animation: ce-shimmer calc(var(--v-dur-slow) * 4) linear infinite; }
  @keyframes ce-shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
  @media (prefers-reduced-motion: reduce) { .ce-item-shimmer { animation: none; } }
  [data-v-motion='reduce'] .ce-item-shimmer { animation: none; }
  .ce-item-img:has(> .ce-item-pick:focus-visible) { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .ce-item-pick:focus-visible { outline: 0; }
  .ce-item-pick:disabled { cursor: progress; }
  .ce-item-n { font-size: var(--v-text-xs); font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .ce-item-link { max-width: 100%; min-width: 0; }
  .ce-item-link .v-inline-text, .ce-paste .v-inline-text { font-size: var(--v-text-xs); }
  .ce-item-link .v-inline-text { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ce-approved {
    display: flex; align-items: center; gap: var(--v-space-2);
    padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md);
    background: var(--v-status-booked-soft); color: var(--v-status-booked-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-sm);
  }
  .ce-timeline { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .ce-fb { padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-3); }
  .ce-fb--change { background: var(--v-status-danger-soft); }
  .ce-fb--approve { background: var(--v-status-booked-soft); }
  .ce-fb-dir { font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text-1); }
  .ce-fb-body { margin: var(--v-space-1) 0 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); overflow-wrap: anywhere; }
  .ce-results-line { margin: 0; font-size: var(--v-text-lg); font-weight: var(--v-weight-bold); color: var(--v-text-1); }
  .ce-answers { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--v-space-2); }
  .ce-ans { padding: var(--v-space-2) var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-3); }
  .ce-ans--changes { background: var(--v-status-danger-soft); }
  .ce-ans--approved { background: var(--v-status-booked-soft); }
  .ce-ans-dir { font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text-1); }
  .ce-loground { padding-top: var(--v-space-1); }
  .ce-history summary { min-height: var(--v-tap); display: flex; align-items: center; cursor: pointer; font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text-2); }
  .ce-rounds { padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); border: 1px solid var(--v-border); }
  .ce-rounds.is-over { border-color: var(--v-status-danger-text); }
  .ce-rounds-h { font-size: var(--v-text-sm); font-weight: var(--v-weight-bold); color: var(--v-text-1); }
`;
