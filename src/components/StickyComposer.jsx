import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, IconButton, Textarea, Icon, Pill, useMediaQuery, useToast, DESKTOP_QUERY } from '../ui';
import ListSearch from './ListSearch';
import { SaveChip, saveBarStyles } from './SaveBar';
import { useAutoSave, EDIT_AUTOSAVE_MS } from '../lib/useAutoSave';
import { STICKY_COLORS, COLOR_LABEL, MAX_TEXT, colorOf, attachedLine, meetingStartMs, meetingAtOf, meetingDay, meetingTime } from '../lib/stickies';
import { matchesSearch } from '../lib/leads';
import { normalizeStage } from '../shared/semantics';
import { toMs } from '../shared/dates';
import { COPY } from '../shared/copy';

/* The sticky composer (stickies job): ONE everywhere, opened by stickiesApi.openSticky(init) and mounted by the shell while
 * stickiesApi.open is set. A bottom sheet on a phone (under 768px, where the tab bar is), a small floating panel bottom right
 * on a computer (360px, above the content, never over the top bar, not modal: the page stays usable behind it). Inside: the
 * note with the cursor in it, five paper colours, and one Attach row that opens the picker in place (None, an upcoming meeting
 * in the next 14 days, a client or lead, recent first). No Save button: it saves itself through useAutoSave, the SaveChip says
 * so in a live region. The note is created on the first text (never an empty note on the server), then patched with only what
 * changed. Closing saves first; a note emptied and closed goes to Recently Deleted (the route hides an empty one there).
 * Opened with { leadId } or { leadId, meetingAt } it starts attached; with { id } it edits that note ({ id, attach: true } opens on
 * the picker, the Stickies page's Attach).
 * Test hooks: data-sticky="composer|text|attach|picker|close", data-sticky-color, data-sticky-pick. */
const FIRST_SAVE_MS = 400; // the first text makes the note almost at once; edits after it wait the editors' pause
const DAY = 864e5;
const snap = (d) => ({ text: d.text, color: d.color, leadId: d.leadId || '', meetingAt: d.meetingAt || '' });
const same = (a, b) => a.text === b.text && a.color === b.color && a.leadId === b.leadId && a.meetingAt === b.meetingAt;
const recent = (l) => toMs(l.updatedAt) || toMs(l.createdAt) || 0;

export default function StickyComposer({ api, init, leads = [] }) {
  const toast = useToast();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const ops = api.ops;
  const start = useMemo(() => {
    const item = init?.id ? (api.items || []).find(s => String(s._id) === String(init.id)) : null;
    if (item) return { id: String(item._id), draft: snap({ text: item.text || '', color: colorOf(item), leadId: item.leadId || '', meetingAt: item.meetingAt || '' }) };
    return { id: null, draft: snap({ text: '', color: 'yellow', leadId: init?.leadId ? String(init.leadId) : '', meetingAt: init?.leadId && init?.meetingAt ? String(init.meetingAt) : '' }) };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(start.draft);
  const [saved, setSaved] = useState(start.draft);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState(init?.attach && start.id ? 'pick' : 'note'); // 'note' | 'pick' (the Stickies page's Attach opens on the picker)
  const [closing, setClosing] = useState(false);
  const idRef = useRef(start.id);
  const draftRef = useRef(draft); draftRef.current = draft;
  const savedRef = useRef(saved); savedRef.current = saved;
  const inflight = useRef(null);
  const failedClose = useRef(false);
  const textRef = useRef(null);
  const boxRef = useRef(null);
  /* What had focus when it opened, read after the commit: a menu that opened it has handed focus back to its own button by then. */
  const opener = useRef(null);
  useEffect(() => { const a = document.activeElement; opener.current = a && a !== document.body && !boxRef.current?.contains(a) ? a : null; }, []);

  /* One request at a time: a save waits for the one in flight, then writes what the draft is by then. */
  const saveOnce = useCallback(async () => {
    const d = draftRef.current;
    if (!idRef.current) {
      if (!d.text.trim()) return true; // never an empty note on the server
      setSaving(true);
      const item = await ops.create({ text: d.text, color: d.color, leadId: d.leadId || null, meetingAt: d.meetingAt || null });
      setSaving(false);
      if (!item) return false;
      idRef.current = String(item._id);
      savedRef.current = d; setSaved(d);
      return true;
    }
    const was = savedRef.current;
    const set = {};
    if (d.text !== was.text) set.text = d.text;
    if (d.color !== was.color) set.color = d.color;
    if (d.leadId !== was.leadId || d.meetingAt !== was.meetingAt) { set.leadId = d.leadId || null; set.meetingAt = d.meetingAt || null; }
    if (!Object.keys(set).length) return true;
    setSaving(true);
    const r = await ops.patch(idRef.current, set);
    setSaving(false);
    if (!r.ok) return false;
    savedRef.current = d; setSaved(d);
    return true;
  }, [ops]);
  const save = useCallback(async () => {
    while (inflight.current) await inflight.current;
    const p = saveOnce();
    inflight.current = p;
    try { return await p; } finally { inflight.current = null; }
  }, [saveOnce]);

  const dirty = idRef.current ? !same(draft, saved) : !!draft.text.trim();
  const status = useAutoSave({ dirty, saving, save, watch: draft, delay: idRef.current ? EDIT_AUTOSAVE_MS : FIRST_SAVE_MS });

  /* Closing saves first. A note emptied and closed is removed (soft); one never written is simply gone. A save that fails keeps
     the composer open once, with the text, so nothing is lost by accident; a second close leaves it. */
  const close = useCallback(async () => {
    if (closing) return;
    setClosing(true);
    const empty = !draftRef.current.text.trim();
    let ok = true;
    if (empty) { while (inflight.current) await inflight.current; if (idRef.current) ok = await ops.remove(idRef.current); }
    else ok = await save();
    if (!ok && !failedClose.current) { failedClose.current = true; toast.error(COPY.stickies.notSaved); setClosing(false); return; }
    if (empty) idRef.current = null; // removed (or never written): nothing is left for the unmount to send
    api.closeSticky();
    if (desktop) { const o = opener.current; setTimeout(() => { if (o && document.contains(o)) o.focus?.({ preventScroll: true }); }, 0); }
  }, [closing, ops, save, toast, api, desktop]);
  /* Unmounted some other way (opened again over itself, signed out): whatever is unsaved still goes out. */
  const liveRef = useRef(null);
  liveRef.current = { save, ops, dirty };
  useEffect(() => () => {
    const { save: s, ops: o, dirty: d } = liveRef.current;
    if (!idRef.current && !draftRef.current.text.trim()) return;
    if (idRef.current && !draftRef.current.text.trim()) { o.remove(idRef.current); return; }
    if (d) s();
  }, []);

  /* The cursor is in the note on open and on the way back from the picker. In the picker a computer's cursor goes to its search;
     a phone's goes to None, so the keyboard drops and the meetings are in view. */
  useEffect(() => {
    const t = setTimeout(() => {
      if (mode === 'note') textRef.current?.focus({ preventScroll: true });
      else boxRef.current?.querySelector(desktop ? '[data-sticky="picker"] input' : '[data-sticky-pick="none"]')?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => setDraft(d => ({ ...d, ...patch }));
  const byId = useMemo(() => new Map((leads || []).map(l => [String(l._id), l])), [leads]);
  const lead = draft.leadId ? byId.get(draft.leadId) || null : null;
  const line = attachedLine(draft, lead) || COPY.stickies.attachNone;
  const pick = (patch) => { set(patch); setMode('note'); };
  /* Escape is one level: the picker back to the note, the note closed (after it saves). */
  const onEscape = () => { if (mode === 'pick') setMode('note'); else close(); };

  const head = (
    <div className="skc-head">
      {mode === 'pick'
        ? <IconButton icon="ArrowLeft" label={COPY.stickies.pickBack} onClick={() => setMode('note')} tooltip={false} className="skc-back" />
        : null}
      <h2 className="skc-title" id="skc-title">{mode === 'pick' ? COPY.stickies.attachTitle : COPY.stickies.newNote}</h2>
      <div className="skc-chip"><SaveChip status={status} /></div>
      <IconButton icon="XClose" label={COPY.stickies.close} onClick={close} tooltip={false} data-sticky="close" className="skc-x" />
    </div>
  );
  const body = mode === 'pick'
    ? <Picker leads={leads} draft={draft} onPick={pick} />
    : (
      <div className={`skc-note is-${draft.color}`}>
        <Textarea ref={textRef} aria-label={COPY.stickies.textLabel} placeholder={COPY.stickies.placeholder} value={draft.text} rows={desktop ? 7 : 6} maxLength={MAX_TEXT}
          onChange={(e) => set({ text: e.target.value.slice(0, MAX_TEXT) })} data-sticky="text" data-autofocus className="skc-text" />
        <Colours value={draft.color} onChange={(c) => set({ color: c })} />
        <button type="button" className="skc-attach" data-sticky="attach" onClick={() => setMode('pick')} aria-label={`${COPY.stickies.attach}: ${line}`}>
          <Icon icon="Link01" size="var(--v-icon-sm)" />
          <span className="skc-attach-k">{COPY.stickies.attach}</span>
          <span className="skc-attach-v lay-truncate">{line}</span>
          <Icon icon="ChevronRight" size="var(--v-icon-sm)" />
        </button>
      </div>
    );

  if (!desktop) {
    return (
      <Sheet open onClose={onEscape} label={COPY.stickies.newNote} className="skc-sheet">
        <div ref={boxRef} className="skc" data-sticky="composer">{head}{body}</div>
        <style>{saveBarStyles}{skcStyles}</style>
      </Sheet>
    );
  }
  return (
    <div ref={boxRef} className="skc skc-float" role="dialog" aria-modal="false" aria-labelledby="skc-title" data-sticky="composer" data-v-enter=""
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEscape(); } }}>
      {head}
      <div className="skc-scroll">{body}</div>
      <style>{saveBarStyles}{skcStyles}</style>
    </div>
  );
}

/* Five paper colours as one radio group: arrows move and choose, each dot a 44px target. */
function Colours({ value, onChange }) {
  const refs = useRef([]);
  const move = (i) => { const n = (i + STICKY_COLORS.length) % STICKY_COLORS.length; onChange(STICKY_COLORS[n]); refs.current[n]?.focus(); };
  return (
    <div className="skc-colours" role="radiogroup" aria-label={COPY.stickies.colours}>
      {STICKY_COLORS.map((c, i) => (
        <button key={c} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === c} tabIndex={value === c ? 0 : -1}
          aria-label={COPY.stickies.colorLabel(COLOR_LABEL[c])} data-sticky-color={c} className={`skc-dot is-${c}${value === c ? ' is-on' : ''}`}
          onClick={() => onChange(c)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(i + 1); }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(i - 1); }
          }}>
          <span className="skc-dot-in" aria-hidden="true">{value === c && <Icon icon="Check" size="var(--v-icon-sm)" />}</span>
        </button>
      ))}
    </div>
  );
}

/* Attach to: None, the meetings of the next 14 days across every lead (by start, each naming the business; picking one sets
   the client and the meeting), then clients and leads, recent first. One search narrows both. */
function Picker({ leads, draft, onPick }) {
  const [q, setQ] = useState('');
  const now = Date.now();
  const live = useMemo(() => (leads || []).filter(l => l && !l.deleted), [leads]);
  const meetings = useMemo(() => live
    .map(l => ({ lead: l, at: meetingStartMs(l.meeting) }))
    .filter(m => Number.isFinite(m.at) && m.at + 3600e3 > now && m.at <= now + 14 * DAY && (!q.trim() || matchesSearch(m.lead, q)))
    .sort((a, b) => a.at - b.at), [live, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => live.filter(l => !q.trim() || matchesSearch(l, q)).sort((a, b) => recent(b) - recent(a)).slice(0, q.trim() ? 40 : 12), [live, q]);
  const isClient = (l) => ['won', 'client'].includes(normalizeStage(l));
  const opt = (key, on, title, sub, onClick, trailing = null) => (
    <button key={key} type="button" className={`skc-opt${on ? ' is-on' : ''}`} data-sticky-pick={key} aria-current={on || undefined} onClick={onClick}>
      <span className="skc-opt-main"><span className="skc-opt-t lay-truncate">{title}</span>{sub && <span className="skc-opt-s lay-truncate">{sub}</span>}</span>
      {trailing}
      {on && <Icon icon="Check" size="var(--v-icon-sm)" className="skc-opt-check" />}
    </button>
  );
  return (
    <div className="skc-pick" data-sticky="picker">
      {opt('none', !draft.leadId, COPY.stickies.none, COPY.stickies.attachNone, () => onPick({ leadId: '', meetingAt: '' }))}
      <ListSearch value={q} onChange={setQ} placeholder={COPY.stickies.pickSearch} label={COPY.stickies.pickSearch} />
      <section className="skc-group" aria-label={COPY.stickies.meeting}>
        <h3 className="skc-group-h">{COPY.stickies.meeting}</h3>
        {meetings.length === 0
          ? <p className="skc-hint">{q.trim() ? COPY.stickies.noLeads(q.trim()) : COPY.stickies.noMeetings}</p>
          : meetings.map(({ lead: l }) => {
            const at = meetingAtOf(l);
            return opt(`meeting:${l._id}`, draft.leadId === String(l._id) && draft.meetingAt === at, l.business || l.name || 'A client', COPY.stickies.meetingLine(meetingDay(at), meetingTime(at)), () => onPick({ leadId: String(l._id), meetingAt: at }));
          })}
      </section>
      <section className="skc-group" aria-label={COPY.stickies.clientOrLead}>
        <h3 className="skc-group-h">{COPY.stickies.clientOrLead}</h3>
        {people.length === 0
          ? <p className="skc-hint">{COPY.stickies.noLeads(q.trim())}</p>
          : people.map(l => opt(`lead:${l._id}`, draft.leadId === String(l._id) && !draft.meetingAt, l.business || l.name || 'A client', l.contact || l.askFor || '', () => onPick({ leadId: String(l._id), meetingAt: '' }),
            isClient(l) ? <Pill tone="booked" label="Client" size="sm" icon={false} variant="soft" /> : null))}
      </section>
    </div>
  );
}

const skcStyles = `
  .skc { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .skc-head { display: flex; align-items: center; gap: var(--v-space-2); min-height: var(--v-tap); }
  .skc-title { margin: 0; flex: 1 1 auto; min-width: 0; font-family: var(--v-font-display); font-size: var(--v-text-lg); line-height: var(--v-lh-lg); font-weight: var(--v-weight-bold); color: var(--v-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .skc-chip { flex: 0 0 auto; display: flex; align-items: center; }
  /* The SaveChip sits in the composer's head here, not floating over the page. */
  .skc-chip .sb-bar { position: static; transform: none; box-shadow: none; border: 0; background: transparent; padding: 0; transition: opacity var(--v-dur-fast) var(--v-ease-out); }
  .skc-chip .sb-msg { font-size: var(--v-text-sm); font-weight: var(--v-weight-medium, 500); color: var(--v-text-3); white-space: nowrap; }
  .skc-chip .sb-chip.is-failed .sb-msg { color: var(--v-status-danger-text); }
  .skc-note { display: flex; flex-direction: column; gap: var(--v-space-3); --skc-paper: var(--v-sticky-yellow); }
  .skc-note.is-pink { --skc-paper: var(--v-sticky-pink); } .skc-note.is-blue { --skc-paper: var(--v-sticky-blue); }
  .skc-note.is-green { --skc-paper: var(--v-sticky-green); } .skc-note.is-gray { --skc-paper: var(--v-sticky-gray); }
  .skc-text .v-field-shell { background: var(--skc-paper); border-color: transparent; transition: background-color var(--v-dur-base) var(--v-ease-out); }
  .skc-text .v-field-control { color: var(--v-sticky-ink); font-size: var(--v-text-md); line-height: var(--v-lh-md); resize: none; }
  .skc-text .v-field-control::placeholder { color: var(--v-sticky-ink); opacity: 0.84; }
  .skc-text .v-field-shell:focus-within { border-color: var(--v-border-focus); }
  .skc-colours { display: flex; gap: var(--v-space-1); flex-wrap: wrap; }
  .skc-dot { width: var(--v-tap); height: var(--v-tap); display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; background: transparent; border-radius: var(--v-radius-pill); cursor: pointer; }
  .skc-dot:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 0; }
  .skc-dot-in { width: 28px; height: 28px; border-radius: var(--v-radius-pill); display: inline-flex; align-items: center; justify-content: center; color: var(--v-sticky-ink); box-shadow: 0 0 0 1px var(--v-border-strong); transition: transform var(--v-dur-fast) var(--v-ease-out); }
  .skc-dot.is-on .skc-dot-in { box-shadow: 0 0 0 2px var(--v-surface-2), 0 0 0 4px var(--v-text); }
  .skc-dot.is-yellow .skc-dot-in { background: var(--v-sticky-yellow); } .skc-dot.is-pink .skc-dot-in { background: var(--v-sticky-pink); }
  .skc-dot.is-blue .skc-dot-in { background: var(--v-sticky-blue); } .skc-dot.is-green .skc-dot-in { background: var(--v-sticky-green); }
  .skc-dot.is-gray .skc-dot-in { background: var(--v-sticky-gray); }
  .skc-attach { display: flex; align-items: center; gap: var(--v-space-2); width: 100%; min-height: var(--v-tap); padding: 0 var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-1); color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); text-align: left; cursor: pointer; }
  .skc-attach:hover { background: var(--v-surface-3); }
  .skc-attach:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  .skc-attach-k { flex: 0 0 auto; font-weight: var(--v-weight-bold); color: var(--v-text); }
  .skc-attach-v { flex: 1 1 auto; min-width: 0; color: var(--v-text-2); }
  .skc-pick { display: flex; flex-direction: column; gap: var(--v-space-3); min-width: 0; }
  .skc-group { display: flex; flex-direction: column; gap: var(--v-space-1); }
  .skc-group-h { margin: 0; font-size: var(--v-text-xs); line-height: var(--v-lh-xs); letter-spacing: var(--v-ls-xs); text-transform: uppercase; font-weight: var(--v-weight-bold); color: var(--v-text-3); }
  .skc-hint { margin: 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .skc-opt { display: flex; align-items: center; gap: var(--v-space-2); width: 100%; min-height: var(--v-tap); padding: var(--v-space-1) var(--v-space-3); border: 0; border-radius: var(--v-radius-md); background: transparent; color: var(--v-text); font: inherit; text-align: left; cursor: pointer; }
  .skc-opt:hover { background: var(--v-surface-3); }
  .skc-opt:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: -2px; }
  .skc-opt.is-on { background: var(--v-surface-3); }
  .skc-opt-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
  .skc-opt-t { font-size: var(--v-text-md); line-height: var(--v-lh-md); }
  .skc-opt-s { font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-3); }
  .skc-opt-check { color: var(--v-red-highlight); flex: 0 0 auto; }
  /* A computer: a small panel bottom right, above the content and below every sheet, never up into the top bar. */
  .skc-float { position: fixed; right: var(--v-space-4); bottom: calc(var(--v-inset-bottom) + var(--v-space-4)); z-index: calc(var(--v-z-sheet) - 1);
    width: 360px; max-width: calc(100vw - var(--v-space-8)); max-height: min(560px, calc(100dvh - var(--v-control-h) * 2 - var(--v-space-8)));
    padding: var(--v-space-3) var(--v-space-3) var(--v-space-4) var(--v-space-4); gap: var(--v-space-2);
    background: var(--v-surface-2); border: 1px solid var(--v-border-strong); border-radius: var(--v-radius-lg); box-shadow: var(--v-shadow-3);
    animation: skc-in var(--v-dur-enter) var(--v-ease-out) both; }
  .skc-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-right: var(--v-space-1); }
  @keyframes skc-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: none; } }
`;
