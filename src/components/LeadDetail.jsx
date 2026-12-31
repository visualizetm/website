/* LeadDetail: ONE record for Leads, Deals and Clients (UI simplification,
 * part A). Laws that hold in every mode at every width:
 *   1. One number, one place. "$150 paid of $350" renders exactly once, in the Money section's header.
 *   2. One way into a section: a tab on the computer, a row on the phone. No folds, no subnav plus accordion, no section buttons on cards.
 *   3. Empty facts do not render. One "Add a detail" ghost button opens a sheet of InlineEdits for the empty ones.
 *   4. At most two pills in the header: one status pill (stage; client status when a client; the newest deal checkpoint when a deal) and priority. Industry is text.
 *   5. At most three controls in the header: one primary, one secondary, one overflow menu.
 *   6. Every section has a one line empty state with one action, never a card per empty thing.
 * The pieces live in src/components/record: RecordHeader, NextActionStrip,
 * FactsGrid, one component per section, and the registry that lists the
 * sections by mode (lead, deal, client). Everything renders from one `rec`
 * object built here from the props this component always had. */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PhoneCall01 from '@untitled-ui/icons-react/build/esm/PhoneCall01';
import Beaker02 from '@untitled-ui/icons-react/build/esm/Beaker02';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';
import Trophy01 from '@untitled-ui/icons-react/build/esm/Trophy01';
import {
  PageShell, ScrollArea, StickyFooterBar, Row, Stack, Card, Button, Chip, Tabs, Sheet, Modal, Textarea, SegmentedControl, Stagger, useConfirm, SkeletonBlock, SkeletonCircle, SkeletonText, useToast, useMediaQuery,
} from '../ui';
import { useShell, useTopBar } from '../shell/ShellContext';
import { usePush, sectionRootOf } from '../shell/nav-history';
import { normalizeLead } from '../lib/leads';
import LeadForm from './LeadForm';
import TaskSheet from './TaskSheet';
import { isTask } from '../lib/tasks';
import CallbackPicker from './CallbackPicker';
import CallStepper from './calls/CallStepper';
import CloserStepper from './calls/CloserStepper';
import { CallSheetCard, PrepCard } from './calls/CallSheet';
import { useDecline } from './DeclineSheet';
import { useSendEmail } from './SendEmailModal';
import { suggestEmail } from '../shared/taskRules';
import { templateName, knownTemplate } from '../lib/compose';
import { useClientWorkspace, copyText } from './ClientWorkspace';
import { liveNextAction, nextActionFor } from '../lib/nextAction';
import { dealOf, metPatch, tickPatch, checkpointOf } from '../lib/deal';
import { wonWithoutPayment } from '../lib/dealConvert';
import { invoiceStatus } from '../lib/invoices';
import { nextUnpaid, brandText } from '../lib/projects';
import { normalizeStage, PRIORITIES, CLIENT_STATUSES } from '../shared/semantics';
import { formatPhone } from '../shared/phone';
import { money } from '../shared/pricing';
import { fmtDate, fmtDateTime } from '../shared/dates';
import { COPY } from '../shared/copy';
import { durationMs } from '../ui/motion';
import { RecordHeader, NextActionStrip, SocialsStrip, FactsGrid, AnglePara, SectionRows, SECTIONS, SECTIONS_BY_MODE, sectionsFor, checkpointAction, runKeyFor, tasksSummary, tasksBar, ProfileCard, ProfileSection, WorkspaceCards, ClientColumns, QuickActions, STICKY_ICON } from './record';
import { clientRecordStyles } from './clients/clients.styles';
import { stickiesOf } from '../lib/stickies';
import { isTest } from '../lib/testClient';
import useTestClient from './clients/useTestClient';
import { plannerStatus, conceptsStatus } from '../lib/workspace';
import { completePatch } from '../lib/taskWrite';
import { socialLinks, openLinks, openAllMessage } from '../lib/socials';

const FIRST = { lead: 'playbook', deal: 'checkpoints', client: 'project' };
/* Next up (CRM revamp, step 2): a row's control opens the record on the section that does the thing. */
const INTENT_TAB = { outcome: 'checkpoints', payments: 'money', checkpoints: 'checkpoints', projects: 'project', retainer: 'retainer', meeting: 'meeting' };
const tidy = (items) => items.filter((it, i, all) => it !== 'divider' || (i > 0 && i < all.length - 1 && all[i - 1] !== 'divider'));

/**
 * @param {object} props
 * @param {object} props.lead
 * @param {Array} [props.submissions]
 * @param {Function} props.onPatch (id, set) => Promise<boolean>   optimistic with rollback (AdminApp)
 * @param {Function} [props.onDelete] (id) => Promise
 * @param {Function} [props.onLinkSubmission]
 * @param {Function} props.onClose back to the list
 * @param {boolean} [props.readOnly]
 * @param {{ projects: Array, onCreateProject: Function, onPatchProject: Function }} [props.client] client mode
 * @param {{ kind: string, n: number }} [props.intent] opens a section on arrival
 */
/* triage (Triage lets you look before you decide): { score, source, onKeep, onLater, onDecline, onBin }. The record opens in lead
 * mode with everything editable, the header shows the source pill and the score, and a decision bar pinned at the bottom
 * replaces the outcome bar. */
export default function LeadDetail({ lead: rawLead, submissions = [], onPatch, onDelete, onLinkSubmission, onClose, readOnly = false, client = null, intent = null, triage = null }) {
  const lead = normalizeLead(rawLead);
  const leadId = lead._id;
  const shell = useShell();
  const toast = useToast();
  const phone = useMediaQuery('(max-width: 767px)');
  const computer = useMediaQuery('(min-width: 1024px)');
  const stage = normalizeStage(lead);
  const clientMode = !!client && (stage === 'client' || stage === 'won');
  const cols = clientMode && computer; // a client on a computer (desktop job, Part 4): the three columns under the header
  const dealMode = !clientMode && (stage === 'booked' || stage === 'deal');
  const mode = clientMode ? 'client' : dealMode ? 'deal' : 'lead';
  /* Stickies (stickies job): the section is listed only while this record has a note (law 3). */
  const ids = sectionsFor(mode, lead, stickiesOf(shell?.stickiesApi?.items, leadId).length);
  const deal = dealOf(lead);
  const [confirm, confirmDialog] = useConfirm();
  const test = useTestClient(confirm);
  // Two write paths: `patch` toasts on failure (buttons, menus, checkboxes); `patchRaw` is for InlineEdit, which shows its own failure toast.
  const patchRaw = (set) => (readOnly ? Promise.resolve(false) : onPatch(leadId, set));
  const patch = async (set) => { const ok = await patchRaw(set); if (!ok && !readOnly) toast.error(COPY.error.save); return ok; };

  /* The section that is open: the tab on a computer, the row on a phone (none until tapped). */
  const first = FIRST[mode];
  const [tabState, setTabState] = useState(first);
  useEffect(() => { setTabState(first); }, [leadId, first]);
  const intentN = intent?.n; const intentKind = intent?.kind;
  /* A phone (mobile revamp): the record is a first screen, and each other section is a screen of its own, a history entry that carries
     `sec` (Back returns to the first screen, and closing the record for good goes back past both). An intent (chase the invoice, open the
     checkpoints) opens its section at once, with nothing to unfold and nothing to shift. A computer keeps its tabs in state. */
  const location = useLocation(); const navigate = useNavigate(); const pushEntry = usePush();
  const entryOpen = location.state?.open || null;
  const entryDriven = phone && !!entryOpen;
  const intentTarget = intentKind && ids.includes(INTENT_TAB[intentKind]) && INTENT_TAB[intentKind] !== first ? INTENT_TAB[intentKind] : null; // the stage's own section is already on the first screen
  const secEntry = entryDriven && entryOpen.sec && ids.includes(entryOpen.sec) ? entryOpen.sec : null;
  const localSec = phone && !entryDriven && tabState !== first ? tabState : null; // a phone with no history entry behind it (an embedded record): the same screens, held in state
  const phoneTab = entryDriven ? (secEntry || intentTarget) : localSec;
  const tab = phone ? (phoneTab || first) : tabState;
  const openTab = (id) => {
    if (!ids.includes(id)) return;
    if (!entryDriven) { setTabState(id); return; }
    if (id === tab) return;
    pushEntry(location.pathname + (location.search || ''), { open: { ...entryOpen, sec: id, intent: null, recordOrigin: !!entryOpen.recordOrigin || !!location.state?.origin, n: Date.now() }, selectedId: leadId });
  };
  const setTab = openTab;
  /* A section opens at its top; the first screen comes back where it was left. */
  const scrollMemo = useRef(0);
  useEffect(() => {
    const el = phone ? document.querySelector('.dt-scroll') : null;
    if (!el) return undefined;
    el.scrollTop = phoneTab ? 0 : scrollMemo.current;
    return () => { if (!phoneTab) scrollMemo.current = el.scrollTop; };
  }, [phoneTab, phone]);
  useEffect(() => {
    if (phone) return undefined;
    const target = intentTarget;
    if (!target) return undefined;
    const t = setTimeout(() => setTabState(target), 60);
    return () => clearTimeout(t);
  }, [intentN, intentKind, intentTarget, leadId, phone]);
  /* Closing the record for good: from a section screen that is two entries back (the section, then the record); a record reached by a deep
     link has no list behind it, so it goes to its section's root. */
  const closeRecord = () => {
    if (!secEntry) { onClose?.(); return; }
    if (entryOpen.recordOrigin) navigate(-2); else navigate(sectionRootOf(location.pathname), { replace: true });
  };
  const backFn = secEntry ? () => navigate(-1) : localSec ? () => setTabState(first) : onClose;
  const activeSectionLabel = phone && phoneTab ? (SECTIONS[phoneTab]?.label || '') : '';
  useTopBar({ title: activeSectionLabel || lead.business, back: backFn });

  const email = useSendEmail({ lead, patch: patchRaw, onSent: () => shell?.refreshLeads?.() });
  const cw = useClientWorkspace({ lead, projects: client?.projects || [], patch, patchRaw, onCreateProject: client?.onCreateProject, onPatchProject: client?.onPatchProject, readOnly, openTab });
  const decline = useDecline({ onPatch: (id, set) => (readOnly ? Promise.resolve(false) : onPatch(id, set)), onDeclined: () => closeRecord() });
  /* Offer concepts (the email system, milestone 5): the stamp, then Compose on the concepts in progress email. */
  const offerConcepts = async () => { const ok = await patch({ conceptsOffered: new Date().toISOString() }); if (ok) shell?.openCompose?.(lead, { templateId: 'concepts_in_progress' }); };
  const suggested = shell?.openCompose && !readOnly ? knownTemplate(suggestEmail(lead, { project: cw.current || null, sets: shell?.sets || [], projects: shell?.projects || [] })) : null;
  const [editAll, setEditAll] = useState(false);
  const [cbOpen, setCbOpen] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false); // the call stepper (prompt 2 of 3), a sheet over the record
  const [closerOpen, setCloserOpen] = useState(false);
  const [editDirty, setEditDirty] = useState(false); // Edit all warns before discarding (prompt 2 of 3, audit item 20) // the concept call stepper, from Start the concept call and the meeting reminder's tap (intent closer)
  useEffect(() => { if (intentKind === 'closer') setCloserOpen(true); }, [intentN, intentKind]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false); // the Set task sheet (tasks with a due date)
  /* The full profile (workspace redesign): a side panel on a computer; a phone pushes the profile section. `profileFocus` names the field a dimmed button on the profile card asked for. */
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileFocus, setProfileFocus] = useState('');
  const [outcome, setOutcome] = useState(null); // 'won' | 'lost'
  const [outcomeNote, setOutcomeNote] = useState('');
  const [wonPulse, setWonPulse] = useState(false);
  const [busy, setBusy] = useState('');
  const [invoiceReq, setInvoiceReq] = useState(null); // { n, kind, inv } for the Money tab's card
  const wonClose = () => { setWonPulse(true); setTimeout(() => { setWonPulse(false); closeRecord(); }, durationMs('--v-dur-slow') * 2 + 60); };

  const actionCtx = { projects: shell?.projects || [], sets: shell?.sets || [], leads: [lead] };
  const next = liveNextAction(lead, actionCtx);
  /* One runner for every action button on the record: the strip, the header's primary, the outcome bar and the Checkpoints rows. */
  const run = async (what) => {
    const [kind, arg] = String(what).split(':');
    if (kind === 'call') { if (lead.phone) shell?.go('calls', { ids: [leadId], autostart: true }); return; }
    if (kind === 'build') { shell?.openConcepts?.(lead); return; }
    if (kind === 'tab') { openTab(arg); return; }
    if (kind === 'email') { email.open(arg); return; }
    if (kind === 'clear') { await patchRaw({ nextAction: nextActionFor(lead, actionCtx) }); return; }
    /* A task behind the action (the task system): finishing it is the checklist write, which clears the pin and lets the rule pick the next one. */
    if (kind === 'done') { if (next?.taskId) await patch(completePatch(lead, next.taskId, true, actionCtx)); else if (next) await patch({ nextAction: { ...next, doneAt: new Date().toISOString() } }); return; }
    if (kind === 'task') { setTaskOpen(true); return; }
    if (kind === 'met') { setBusy(what); const ok = await patch(metPatch(lead)); setBusy(''); if (ok) { toast.success(`Met them. ${lead.business} is a deal.`); openTab('checkpoints'); } return; }
    if (kind === 'tick') { setBusy(what); const ok = await patch(tickPatch(lead, arg)); setBusy(''); if (ok) toast.success(`${checkpointOf(arg)?.label || 'Step'} ticked.`); }
  };
  const requestInvoice = (kind, inv = null) => { setInvoiceReq({ n: Date.now(), kind, inv }); openTab('money'); };

  /* Outcomes */
  const openOutcome = (kind) => { setOutcomeNote(''); setOutcome(kind); };
  const closeOut = async () => {
    const at = new Date().toISOString();
    const prevStage = lead.stage;
    if (outcome === 'won') {
      /* Mark won without payment (CRM revamp, step 5): the conversion with no invoice and no ledger entry; the project starts too. */
      const conv = wonWithoutPayment(lead);
      const ok = await patch({ ...conv.leadSet, bookedOutcome: { ...conv.leadSet.bookedOutcome, reason: outcomeNote.trim() || 'Pro bono' } });
      if (ok) {
        if (shell?.projectOps?.create) shell.projectOps.create(conv.projectDoc);
        setOutcome(null);
        toast.success(`${lead.business} is a client.`, { action: { label: 'Open in Clients', onClick: () => shell?.go('clients') } });
        wonClose();
      }
    } else {
      // explicit: true, because a booked, won or client record leaving its stage is the guard's business.
      const ok = await patch({ stage: 'lost', bookedOutcome: { result: 'lost', reason: outcomeNote.trim(), at }, explicit: true });
      if (ok) { toast.undo(`${lead.business} marked lost.`, () => onPatch(leadId, { stage: prevStage || 'booked', bookedOutcome: { result: 'lost', reason: '', at: '' }, explicit: true }), { seconds: 6 }); setOutcome(null); closeRecord(); }
    }
  };
  const closeEditAll = async () => { if (editDirty && !(await confirm({ title: 'Discard the changes?', body: 'What you typed since the last save goes away.', danger: true, confirmLabel: 'Discard' }))) return; setEditDirty(false); setEditAll(false); };
  const openTask = () => setTaskOpen(true);
  const taskNow = isTask(next) && !next.doneAt ? next : null;
  const del = async () => { if (!onDelete) return; if (await confirm({ title: `Delete ${lead.business}?`, body: 'It moves to Recently deleted in Settings and can be restored for 30 days.', danger: true, confirmLabel: 'Delete' })) await onDelete(leadId); };

  const openProfile = (field = '') => { setProfileFocus(field); if (phone) openTab('profile'); else setProfileOpen(true); };
  const rec = { lead, stage, mode, clientMode, dealMode, projects: client?.projects || [], readOnly, deal, patch, patchRaw, onPatch, onLinkSubmission, submissions, shell, toast, email, confirm, cw, next, run, busy, has: (id) => ids.includes(id), openTab, wonClose, invoiceReq, triage, openTask, taskNow, openEditAll: readOnly ? null : () => setEditAll(true) };

  /* The header's three controls by mode (law 5). */
  const ca = dealMode ? checkpointAction(lead, { canBuild: !!shell?.openConcepts }) : null;
  let primary = null; let secondary = null;
  if (mode === 'lead') {
    primary = stage === 'client' || stage === 'won'
      ? <Button icon="User01" onClick={() => shell?.openRecord?.(lead)} className="rc-primary">Open client record</Button>
      : <Button icon={PhoneCall01} onClick={() => setScriptOpen(true)} className="rc-primary">Run the script</Button>;
    if (!readOnly && stage === 'lead' && shell?.openListPicker) secondary = <Button variant="secondary" icon="Rows01" onClick={() => shell.openListPicker([lead])} className="rc-secondary">{lead.listId ? 'Move list' : 'Add to list'}</Button>;
  } else if (mode === 'deal') {
    /* A booked lead that has not been met (prompt 2 of 3): the primary is the concept call; the checkpoint action keeps its place once met. */
    if (!readOnly && stage === 'booked' && !deal?.metAt) primary = <Button icon={PhoneCall01} onClick={() => setCloserOpen(true)} className="rc-primary rc-closer">Start the concept call</Button>;
    else if (ca && !readOnly) primary = <Button icon={ca.icon} loading={busy === runKeyFor(ca)} onClick={() => run(runKeyFor(ca))} className={`rc-primary${ca.kind === 'met' ? ' dt-met' : ''}`} aria-label={ca.label === 'Tick' ? `Tick ${ca.checkpoint.label.toLowerCase()}` : undefined}>{ca.label}</Button>;
    secondary = <Button variant="secondary" icon="CurrencyDollar" onClick={() => openTab('money')} className="rc-secondary">Invoices</Button>;
  } else {
    const cur = cw.current; const nx = cur ? nextUnpaid(cur) : null;
    if (!readOnly) {
      primary = !cur ? <Button icon="Plus" onClick={cw.openNew} className="rc-primary cw-new-project">New project</Button>
        : !nx ? <Button icon="Plus" onClick={() => requestInvoice('add')} className="rc-primary">Add invoice</Button>
          : invoiceStatus(nx) === 'draft' ? <Button icon="Send01" onClick={() => requestInvoice('send', nx)} className="rc-primary">Send invoice</Button>
            : <Button icon="Check" onClick={() => requestInvoice('pay', nx)} className="rc-primary">Mark paid</Button>;
      if (cur) secondary = <Button variant="secondary" icon="Plus" onClick={() => cw.openRound(cur)} className="rc-secondary">Log a round</Button>;
    }
  }

  /* The overflow menu, in the approved order; a group with nothing in it takes its divider with it. */
  const social = (k) => lead.socials?.[k] || '';
  const openUrl = (u) => window.open(u, '_blank', 'noopener');
  /* The status lines a lead or a deal still shows in its menu read the same selectors the client's workspace cards read (src/lib/workspace.js). */
  const plannerLabel = plannerStatus(shell?.posts || [], lead).label;
  const conceptLabel = conceptsStatus(shell?.sets || [], leadId).label;
  /* Add a sticky (stickies job): the one composer, attached to this record; an item in the menu, never a fourth header control (law 5). */
  const stickyItem = shell?.stickiesApi?.openSticky ? [{ id: 'sticky', label: COPY.stickies.addSticky, icon: STICKY_ICON, onSelect: () => shell.stickiesApi.openSticky({ leadId }) }] : [];
  /* The test client (desktop job, Part 7): make this record the one, or turn it off. A record that plainly has real work on it is not offered it; the server refuses the rest (api/_lib/testReset.js). */
  const worked = rec.projects.length || lead.retainer || lead.meeting?.date || ['purchases', 'contactLog', 'callLog'].some(k => lead[k]?.length);
  const testItem = !shell?.leadOps?.testReset ? [] : isTest(lead) ? [{ id: 'test-off', label: COPY.testClient.off, icon: Beaker02, disabled: test.busy, onSelect: () => test.off(lead) }]
    : worked ? [] : [{ id: 'test', label: COPY.testClient.make, icon: Beaker02, disabled: test.busy, onSelect: () => test.make(lead) }];
  /* A client (workspace redesign): the menu keeps Edit all, Priority and status, Add a sticky and Delete; everything else moved onto the page. */
  const menu = clientMode ? tidy([
    ...(!readOnly ? [
      { id: 'edit', label: 'Edit all', icon: 'Edit02', onSelect: () => setEditAll(true) },
      { id: 'status', label: 'Priority and status', icon: 'Zap', onSelect: () => setStatusOpen(true) },
      ...stickyItem,
    ] : []),
    'divider',
    ...(!readOnly ? testItem : []),
    ...(onDelete && !readOnly ? [{ id: 'del', label: 'Delete', icon: 'Trash01', danger: true, onSelect: del }] : []),
  ]) : tidy([
    ...(!readOnly ? [
      { id: 'edit', label: 'Edit all', icon: 'Edit02', onSelect: () => setEditAll(true) },
      { id: 'status', label: clientMode ? 'Priority and status' : 'Priority', icon: 'Zap', onSelect: () => setStatusOpen(true) },
      { id: 'task', label: taskNow ? 'Edit task' : 'Set task', icon: 'CheckCircle', onSelect: openTask },
      ...stickyItem,
    ] : []),
    { id: 'text', label: 'Text', icon: 'MessageCircle01', disabled: !lead.phone, onSelect: () => { window.location.href = `sms:${String(lead.phone).replace(/[^0-9+]/g, '')}`; } },
    { id: 'mail', label: 'Email', icon: 'Mail01', disabled: !shell?.openCompose && !lead.email, onSelect: () => { if (shell?.openCompose) shell.openCompose(lead, { project: cw.current || null }); else window.location.href = `mailto:${lead.email}`; } },
    { id: 'ig', label: 'Instagram', icon: 'Camera01', disabled: !social('instagram'), onSelect: () => openUrl(social('instagram')) },
    { id: 'fb', label: 'Facebook', icon: 'ThumbsUp', disabled: !social('facebook'), onSelect: () => openUrl(social('facebook')) },
    { id: 'web', label: 'Website', icon: 'Globe01', disabled: !social('website'), onSelect: () => openUrl(social('website')) },
    { id: 'maps', label: 'Maps', icon: 'MarkerPin01', disabled: !social('google'), onSelect: () => openUrl(social('google')) },
    ...(socialLinks(lead).length > 1 ? [{ id: 'openall', label: `Open all ${socialLinks(lead).length} links`, icon: 'LinkExternal01', onSelect: () => { const r = openLinks(socialLinks(lead).map(l => l.url)); (r.blocked ? toast.error : toast.success)(openAllMessage(r)); } }] : []),
    { id: 'copy', label: 'Copy phone', icon: 'Copy01', disabled: !lead.phone, onSelect: () => copyText(toast, formatPhone(lead.phone), 'Number') },
    ...(clientMode ? [{ id: 'brand', label: 'Copy brand', icon: 'Copy01', onSelect: () => copyText(toast, brandText(lead), 'Brand block') }] : []),
    'divider',
    ...(!readOnly && shell?.openCompose && (stage === 'lead' || stage === 'triage') ? [{ id: 'offer', label: lead.conceptsOffered ? `Concepts offered ${fmtDate(lead.conceptsOffered)}` : 'Offer concepts', icon: 'LayersThree01', disabled: !!lead.conceptsOffered, onSelect: offerConcepts }] : []),
    ...(shell?.openPlanner && stage === 'won' ? [{ id: 'planner', label: `Planner, ${plannerLabel}`, icon: 'Calendar', onSelect: () => shell.openPlanner(lead) }] : []),
    ...(shell?.openTasks ? [{ id: 'tasks', label: `Tasks, ${tasksSummary(rec)}`, icon: 'CheckDone01', onSelect: () => shell.openTasks(lead) }] : []),
    ...(shell?.openConcepts ? [{ id: 'concepts', label: `Concepts, ${conceptLabel}`, icon: 'LayersThree01', onSelect: () => shell.openConcepts(lead) }] : []),
    'divider',
    ...(!readOnly && !clientMode && stage !== 'client' && stage !== 'won' && shell?.openListPicker ? [{ id: 'list', label: lead.listId ? 'Move list' : 'Add to list', icon: 'Rows01', onSelect: () => shell.openListPicker([lead]) }] : []),
    ...(!readOnly ? [{ id: 'callback', label: lead.callbackAt ? `Callback, ${fmtDateTime(lead.callbackAt)}` : 'Set a callback', icon: 'PhoneIncoming01', onSelect: () => setCbOpen(true) }] : []),
    ...(!readOnly && mode === 'lead' && lead.phone ? [{ id: 'console', label: 'Open in Call Console', icon: 'PhoneCall01', onSelect: () => run('call') }] : []),
    ...(!readOnly && mode === 'deal' ? [{ id: 'closer', label: 'Concept call script', icon: 'PhoneCall01', onSelect: () => setCloserOpen(true) }] : []),
    ...(!readOnly && mode !== 'client' && shell?.openQuote ? [{ id: 'quote', label: lead.deal?.quote?.total ? `Quote, ${money(lead.deal.quote.total)}` : 'Quote', icon: 'CurrencyDollar', onSelect: () => shell.openQuote(lead) }] : []),
    ...(!readOnly && !clientMode && !['declined', 'won', 'client'].includes(stage) ? [{ id: 'decline', label: 'Decline', icon: 'SlashCircle01', onSelect: () => decline.open(lead) }] : []),
    ...(dealMode && !readOnly ? [{ id: 'lost', label: 'Mark as lost', icon: 'XClose', danger: true, onSelect: () => openOutcome('lost') }, { id: 'won', label: 'Mark won without payment', icon: 'Trophy01', onSelect: () => openOutcome('won') }] : []),
    ...(clientMode && !readOnly ? [{ id: 'newproj', label: 'New project', icon: 'Plus', onSelect: cw.openNew }, ...(!cw.ret || cw.ret.status === 'cancelled' ? [{ id: 'ret', label: 'Start a retainer', icon: 'RefreshCw01', onSelect: cw.openRet }] : [])] : []),
    ...(stage === 'client' && !clientMode && shell?.openRecord ? [{ id: 'openclient', label: 'Open client record', icon: 'User01', onSelect: () => shell.openRecord(lead) }] : []),
    'divider',
    ...(!readOnly ? testItem : []),
    ...(onDelete && !readOnly ? [{ id: 'del', label: 'Delete', icon: 'Trash01', danger: true, onSelect: del }] : []),
  ]);

  /* The sections of this mode: one component and one summary each. */
  const sections = ids.map(id => { const s = SECTIONS[id]; return { id, label: s.label, summary: s.summary(rec), bar: s.bar ? s.bar(rec) : null, body: <s.Component rec={rec} focus={id === 'profile' ? profileFocus : undefined} /> }; });
  const tabs = sections.filter(s => s.id !== 'details' && s.id !== 'profile');
  const active = tabs.find(s => s.id === tab) || tabs[0];
  const firstSection = sections.find(x => x.id === first);
  /* A client (workspace redesign): the Tasks tab and the Tasks row open the Tasks screen, the same view the Tasks card opens, so old habits still land. */
  const tasksLink = clientMode && !!shell?.openTasks;
  const tabList = [...tabs.map(t => ({ id: t.id, label: t.label })), ...(tasksLink ? [{ id: 'tasks', label: 'Tasks' }] : [])];
  const pickTab = (id) => { if (id === 'tasks' && tasksLink) { shell.openTasks(lead); return; } setTab(id); };
  const otherSections = [...sections.filter(x => x.id !== first && x.id !== 'profile'), ...(tasksLink ? [{ id: 'tasks', label: 'Tasks', summary: tasksSummary(rec), bar: tasksBar(rec) }] : [])];
  const openRow = (id) => { if (id === 'tasks' && tasksLink) { shell.openTasks(lead); return; } openTab(id); };
  const quick = clientMode && !readOnly ? [
    { id: 'callback', label: lead.callbackAt ? `Callback, ${fmtDateTime(lead.callbackAt)}` : 'Set a callback', icon: 'PhoneIncoming01', onClick: () => setCbOpen(true) },
    shell?.openCompose && !cols ? { id: 'email', label: 'Email', icon: 'Mail01', onClick: () => shell.openCompose(lead, { project: cw.current || null }) } : null,
    { id: 'newproj', label: 'New project', icon: 'Plus', onClick: cw.openNew },
    (!cw.ret || cw.ret.status === 'cancelled') ? { id: 'ret', label: 'Start a retainer', icon: 'RefreshCw01', onClick: cw.openRet } : null,
    { id: 'task', label: taskNow ? 'Edit task' : 'Set task', icon: 'CheckCircle', onClick: openTask },
    { id: 'status', label: 'Priority and status', icon: 'Zap', onClick: () => setStatusOpen(true) },
  ] : [];
  const header = <RecordHeader rec={rec} primary={primary} secondary={secondary} menu={menu} phone={phone} cols={cols} pulse={wonPulse} />;
  /* The suggested email (the email system): one chip under the next action, from the shared rule; it opens Compose on that template. */
  const suggestChip = suggested && shell?.openCompose ? <div className="rc-suggest"><Chip icon="Mail01" label={`Suggested email: ${templateName(suggested)}`} onClick={() => shell.openCompose(lead, { templateId: suggested, project: cw.current || null })} className="rc-suggest-chip" /></div> : null;
  const workspace = cols ? <ClientColumns rec={rec} suggest={suggestChip} onOpenProfile={openProfile} /> : clientMode ? (
    <div className="rc-ws">
      <ProfileCard rec={rec} onOpenProfile={() => openProfile('')} onAdd={(field) => openProfile(field)} />
      <WorkspaceCards rec={rec} />
    </div>
  ) : null;

  return (
    <PageShell className="dt">
      <ScrollArea bare className="dt-scroll" key={leadId}>
        {/* The entrance: the header, the strip and the sections step in once per record (Stagger, the kit's one entrance). */}
        <Stagger className={`rc-inner${clientMode ? ' rc-inner--ws' : ''}`} cap={5}>
          {!(phone && phoneTab) && header}
          {!cols && !(phone && phoneTab) && next && !next.doneAt ? <NextActionStrip rec={rec} /> : null}
          {!cols && !(phone && phoneTab) ? suggestChip : null}
          {mode === 'lead' && !(phone && phoneTab) ? <SocialsStrip rec={rec} onAdd={() => setEditAll(true)} /> : null}
          {/* The call sheet and the prep card (prompt 2 of 3, milestone 5): every answer the steppers saved, and what to know before dialing. */}
          {!clientMode && !(phone && phoneTab) && <CallSheetCard lead={lead} next={next} onRun={mode === 'lead' && !readOnly && stage !== 'client' && stage !== 'won' ? () => setScriptOpen(true) : null} onCloser={mode === 'deal' && !readOnly ? () => setCloserOpen(true) : null} onQuote={!readOnly && shell?.openQuote ? () => shell.openQuote(lead) : null} />}
          {mode === 'lead' && !(phone && phoneTab) && <PrepCard lead={lead} />}
          {/* A client (workspace redesign): the profile card and the workspace cards, then the quick actions, under the strip; on a computer the same pieces in three columns. */}
          {!(phone && phoneTab) && workspace}
          {!(phone && phoneTab) && quick.length > 0 && <QuickActions items={quick} />}
          {phone && !phoneTab && firstSection && <div className="rc-first" role="region" aria-label={firstSection.label}>{firstSection.body}</div>}
          {phone && !phoneTab && <SectionRows sections={otherSections} onOpen={openRow} />}
          {phone && phoneTab && <div className="rc-secscreen" role="region" aria-label={activeSectionLabel}>{(sections.find(x => x.id === phoneTab) || {}).body}</div>}
          {!phone && !clientMode && <FactsGrid rec={rec} />}
          {!phone && !clientMode && lead.angle ? <AnglePara rec={rec} /> : null}
          {!phone && <Tabs label="Sections" tabs={tabList} value={active.id} onChange={pickTab} className="rc-tabs" />}
          {!phone && <div className="rc-panel" role="tabpanel" aria-label={active.label}>{active.body}</div>}
        </Stagger>
      </ScrollArea>
      {triage && !readOnly && (
        <StickyFooterBar className="dt-outbar dt-triagebar">
          <Row gap={2} wrap className="dt-outbar-row dt-triagebar-row">
            <Button icon="Check" onClick={triage.onKeep} className="tr-keep">Keep</Button>
            <Button variant="secondary" icon="Clock" onClick={triage.onLater} className="tr-later">Later</Button>
            <Button variant="secondary" icon="SlashCircle01" onClick={triage.onDecline} className="tr-decline">Decline</Button>
            <Button variant="danger" icon="Trash01" onClick={triage.onBin} className="tr-bin">Bin</Button>
          </Row>
        </StickyFooterBar>
      )}
      {dealMode && !readOnly && (
        <StickyFooterBar className="dt-outbar">
          <Row gap={2} className="dt-outbar-row">
            {primary}
            <Button variant="danger" icon={XClose} onClick={() => openOutcome('lost')}>Mark as lost</Button>
          </Row>
        </StickyFooterBar>
      )}
      {cols && <style>{clientRecordStyles}</style>}
      {confirmDialog}
      {email.modal}
      {cw.modals}
      {decline.sheet}
      {profileOpen && !phone && clientMode && <Sheet open onClose={() => { setProfileOpen(false); setProfileFocus(''); }} title="Profile" description={lead.business} tall width={640} className="rc-profile-sheet"><ProfileSection rec={rec} focus={profileFocus} /></Sheet>}
      {editAll && <Sheet open onClose={closeEditAll} title="Edit lead" description={lead.business} tall width={640}><LeadForm lead={lead} saveOnBlur onDirty={setEditDirty} onSave={async (v, o) => { const ok = await onPatch(leadId, v); if (ok && !o?.stay) { setEditDirty(false); setEditAll(false); } return ok; }} onCancel={closeEditAll} onDelete={onDelete ? async (id) => { await onDelete(id); setEditAll(false); } : undefined} /></Sheet>}
      {scriptOpen && <CallStepper key={`cs-${leadId}`} open lead={lead} onClose={() => setScriptOpen(false)} onPatch={patch} />}
      {closerOpen && <CloserStepper key={`cl-${leadId}`} open lead={lead} onClose={() => setCloserOpen(false)} onPatch={patch} />}
      {cbOpen && <CallbackPicker open onClose={() => setCbOpen(false)} value={lead.callbackAt} business={lead.business} onSave={async (v) => { const ok = await patch({ callbackAt: v || '' }); if (ok) { setCbOpen(false); toast.success(v ? `Callback set for ${fmtDateTime(v)}.` : 'Callback cleared.'); } }} />}
      <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title={clientMode ? 'Priority and status' : 'Priority'} description={lead.business} footer={<Button variant="ghost" onClick={() => setStatusOpen(false)}>Done</Button>}>
        <Stack gap={3}>
          <SegmentedControl label="Priority" full options={PRIORITIES.map(p => ({ id: p.id, label: p.label, icon: p.icon }))} value={lead.priority || 'warm'} onChange={(id) => patch({ priority: id })} />
          {clientMode && <SegmentedControl label="Client status" full options={CLIENT_STATUSES.map(c => ({ id: c.id, label: c.label }))} value={lead.clientStatus || 'active'} onChange={(id) => patch({ clientStatus: id })} />}
        </Stack>
      </Modal>
      {taskOpen && <TaskSheet business={lead.business} task={taskNow} onClose={() => setTaskOpen(false)} onSave={(na) => patch({ nextAction: na })} onDone={taskNow ? async () => { await run('done'); return true; } : null} />}
      <Modal open={!!outcome} onClose={() => setOutcome(null)} title={outcome === 'won' ? `Mark ${lead.business} won without payment?` : `Mark ${lead.business} as lost?`} danger={outcome === 'lost'} description={outcome === 'won' ? 'Pro bono: they become a client now and the project starts with no invoice and nothing on the ledger.' : 'They leave Booked. Undo is available for six seconds.'}
        footer={<><Button variant="ghost" onClick={() => setOutcome(null)}>Cancel</Button><Button variant={outcome === 'lost' ? 'danger' : 'primary'} icon={outcome === 'won' ? Trophy01 : XClose} onClick={closeOut}>{outcome === 'won' ? 'Won, no payment' : 'Mark lost'}</Button></>}>
        <Textarea label="Note (optional)" rows={2} value={outcomeNote} onChange={(e) => setOutcomeNote(e.target.value)} placeholder={outcome === 'won' ? 'Went with Web Complete plus Site Care.' : 'Chose their nephew.'} data-autofocus />
      </Modal>
    </PageShell>
  );
}

/** LeadDetail.Skeleton: the record's shape while a deep link resolves, at both widths, by mode.
 * It renders the real header, facts, tabs and row classes with skeleton blocks inside, so the
 * loaded record lands on the same rows: the header, the strip on a deal, the facts grid (four
 * rows for a lead, five for a deal, eight for a client at the audit's fixtures), the angle, the
 * tabs and the first block of the first section; on a phone the header, the strip and one
 * 56px row per section. */
const SKELETON_FACTS = { lead: 4, deal: 5, client: 8 };
LeadDetail.Skeleton = function LeadDetailSkeleton({ mode = 'lead', deal = false, triage = false, sec = '' }) {
  const m = deal ? 'deal' : mode;
  const phone = useMediaQuery('(max-width: 767px)');
  const cols = useMediaQuery('(min-width: 1024px)') && m === 'client';
  /* A refresh on a phone's Profile screen (a section is a history entry): the screen's own shape, not the record's first screen under it. */
  if (phone && m === 'client' && sec === 'profile') {
    return (
      <PageShell className="dt">
        <ScrollArea bare className="dt-scroll">
          <div className="rc-inner" aria-busy="true" aria-hidden="true">
            <div className="rc-secscreen">
              <div className="rc-profile">
                <Row gap={2} align="center" justify="between" wrap className="rc-profile-head"><span className="rc-profile-h">Profile</span><Row gap={2} wrap><SkeletonBlock width={131} height={44} radius="var(--v-radius-md)" /><SkeletonBlock width={100} height={44} radius="var(--v-radius-md)" /></Row></Row>
                {/* Four groups (contact, online, business, brand) at the height a typical client's rows make them. */}
                {[135, 90, 315, 225].map((h, i) => (
                  <section key={i} className="rc-pf-group"><p className="rc-label"><SkeletonBlock width={72} height={16} /></p><div className="rc-facts rc-pf-facts" style={{ minHeight: h }}>{Array.from({ length: Math.max(2, Math.round(h / 45)) }, (_, k) => <div key={k} className="rc-fact"><SkeletonBlock width={60} height={10} /><SkeletonBlock width={k % 2 ? '50%' : '70%'} height={14} /></div>)}</div></section>
                ))}
              </div>
            </div>
          </div>
        </ScrollArea>
      </PageShell>
    );
  }
  const btn = (w, k) => <SkeletonBlock key={k} width={w} height={44} radius="var(--v-radius-md)" />;
  const ctxH = phone ? (m === 'client' ? 0 : triage ? 42 : 36) : m === 'client' ? 10 : m === 'deal' ? 32 : 18;
  const head = (
    <header className={`rc-head${phone ? ' rc-head--phone' : ''}${cols ? ' rc-head--cols' : ''}`}>
      {cols ? <SkeletonBlock width={96} height={96} radius="var(--v-radius-lg)" /> : !phone && <span className="rc-avatar"><SkeletonCircle size={44} /></span>}
      <div className="rc-head-main">
        <div className="rc-head-top">{!phone && <SkeletonBlock width="40%" height={34} />}<span className="rc-pills">{[72, 56].map((w, i) => <SkeletonBlock key={i} width={w} height={22} radius="var(--v-radius-pill)" />)}</span></div>
        {/* The context line: two lines on a phone's lead or deal, two on a computer's deal (the package and the stall), one short line on a client's computer header, none on a client's phone header. */}
        {ctxH > 0 && <div className="rc-ctx" style={{ height: ctxH }}><SkeletonBlock width={phone ? '90%' : '55%'} height={Math.min(14, ctxH)} style={{ margin: ctxH > 14 ? '2px 0' : 0 }} /></div>}
      </div>
      <div className="rc-head-actions">{btn(96, 1)}{btn(112, 2)}{btn(44, 3)}</div>
    </header>
  );
  /* The Next up strip rides on a deal and on a client (its task due soonest); the suggested email chip (the email system) sits under it on both. */
  const strip = m === 'deal' || m === 'client' ? <div className="rc-next"><SkeletonBlock width={18} height={18} /><span className="rc-next-text" style={{ height: phone ? 54 : 26 }}><SkeletonBlock width={160} height={16} /></span><SkeletonBlock width={72} height={44} radius="var(--v-radius-md)" /></div> : null;
  const suggest = m === 'deal' || m === 'client' ? <div className="rc-suggest"><SkeletonBlock width={m === 'deal' ? 269 : 275} height={44} radius="var(--v-radius-pill)" className="rc-suggest-chip" /></div> : null;
  const first = m === 'client'
    /* The project card runs the height of a project with its tasks and invoices (about 490px at 390). */
    ? <Card style={{ minHeight: phone ? 493 : undefined }}><SkeletonBlock width="40%" height={24} /><SkeletonText lines={2} /><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></Card>
    : m === 'deal'
      ? <div className="rc-cp-pkg"><SkeletonBlock width="100%" height={68} radius="var(--v-radius-md)" /></div>
      : m === 'lead'
        /* Triage opens on the Playbook: four groups (accomplishments, gaps, drop these, before you dial), each a label, its items (1, 2, 0, 1 as a typical scraped lead) and the add row, under the pinned decision bar. */
        ? <>{(triage ? [1, 2, 0, 1] : [0, 0, 0, 1]).map((n, k) => <div key={k} className="rc-group"><SkeletonBlock width={120} height={16} />{Array.from({ length: n }, (_, i) => <div key={i} style={{ height: 40 }}><SkeletonBlock width="60%" height={18} style={{ margin: '11px 0' }} /></div>)}<Row gap={1}><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" style={{ flex: 1, minWidth: 0 }} /><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></Row></div>)}</>
        : <div className="rc-group"><SkeletonBlock width={120} height={16} /><Row gap={1}><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" style={{ flex: 1, minWidth: 0 }} /><SkeletonBlock width={44} height={44} radius="var(--v-radius-md)" /></Row></div>;
  /* A lead or triage record opens with its socials (two or three rows is the usual find), between the header and the rest. */
  const socials = m === 'lead' ? <div className="rc-soc"><p className="rc-soc-head"><SkeletonBlock width={64} height={12} /></p><ul className="rc-soc-list">{Array.from({ length: triage ? 3 : 2 }, (_, i) => <li key={i}><div className="rc-soc-link"><SkeletonBlock width={18} height={18} /><span className="rc-soc-text"><SkeletonBlock width="35%" height={16} /><SkeletonBlock width="55%" height={16} style={{ marginTop: 4 }} /></span></div></li>)}</ul></div> : null;
  /* A client (workspace redesign): the profile card, the workspace cards and the quick action chips sit between the strip and the sections at every width,
   * each at the lines the audit's client makes them: the name and three lines (the name wraps in the computer's column), the seven channel buttons (a
   * sideways row on a phone, two lines in the column), the three foot buttons (the last one right aligned), the four cards (the showcase and planner
   * bodies, then the taller tasks and concepts bodies), the portal card, the docs card, and six quick chips (the email system added Email). */
  const bodies = phone ? [120, 120, 192, 192] : [72, 72, 174, 174];
  const quickSk = <div className="rc-quick">{(cols ? [144, 131, 150, 106, 173] : [144, 91, 131, 150, 106, 173]).map((w, i) => <SkeletonBlock key={i} width={w} height={44} radius="var(--v-radius-pill)" />)}</div>;
  const workspace = cols ? <><ClientColumns.Skeleton />{quickSk}<style>{clientRecordStyles}</style></> : m === 'client' ? (
    <>
      <div className="rc-ws">
        <div className="rc-pf"><div className="rc-pf-top"><SkeletonBlock width={64} height={64} radius="var(--v-radius-lg)" /><div className="rc-pf-id"><SkeletonBlock width="70%" height={phone ? 26 : 25} />{!phone && <SkeletonBlock width="45%" height={25} />}<SkeletonBlock width="50%" height={18} /><SkeletonBlock width="80%" height={phone ? 18 : 36} /><SkeletonBlock width="60%" height={18} /></div></div><div className="rc-pf-actions">{Array.from({ length: 7 }, (_, i) => <span key={i} className="v-ibtn v-ibtn--secondary v-ibtn--md rc-skel-ibtn" aria-hidden="true" />)}</div><div className="rc-pf-foot">{btn(132, 1)}{btn(129, 2)}<SkeletonBlock width={134} height={44} radius="var(--v-radius-md)" style={{ marginLeft: 'auto' }} /></div></div>
        <div className="rc-ws-grid">{['showcase', 'planner', 'tasks', 'concepts'].map((id, i) => <div key={id} className="rc-ws-card"><div className="rc-ws-head" style={{ minHeight: 21 }}><SkeletonBlock width={16} height={16} /><SkeletonBlock width={64} height={14} /></div><div className="rc-ws-body" style={{ minHeight: bodies[i] }}><SkeletonBlock width={72} height={22} radius="var(--v-radius-pill)" /><SkeletonBlock width="90%" height={14} /></div><div className="rc-ws-foot"><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></div></div>)}
          <div className="rc-ws-card rc-ws-card--portal"><div className="rc-ws-head" style={{ minHeight: 21 }}><SkeletonBlock width={16} height={16} /><SkeletonBlock width={64} height={14} /></div><div className="rc-ws-body" style={{ minHeight: 48 }}><SkeletonBlock width="90%" height={14} /></div><div className="rc-ws-foot"><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></div></div>
          <div className="rc-ws-card rc-docs"><div className="rc-docs-head"><div className="rc-ws-head" style={{ minHeight: 21 }}><SkeletonBlock width={16} height={16} /><SkeletonBlock width={48} height={14} /></div><SkeletonBlock width={116} height={44} radius="var(--v-radius-md)" /></div><div className="rc-docs-rows">{['var(--sk-a)', 'var(--sk-b)', 'var(--sk-a)'].map((h, i) => <SkeletonBlock key={i} height={h} radius="var(--v-radius-md)" />)}</div><div className="rc-docs-foot"><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></div></div>
        </div>
      </div>
      {quickSk}
    </>
  ) : null;
  const outbar = triage ? <StickyFooterBar className="dt-outbar dt-triagebar"><Row gap={2} wrap className="dt-outbar-row dt-triagebar-row">{[0, 1, 2, 3].map(k => <SkeletonBlock key={k} height={44} radius="var(--v-radius-md)" />)}</Row></StickyFooterBar> : m === 'deal' ? <StickyFooterBar className="dt-outbar"><Row gap={2} className="dt-outbar-row"><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /><SkeletonBlock width="100%" height={44} radius="var(--v-radius-md)" /></Row></StickyFooterBar> : null;
  return (
    <PageShell className="dt">
      <ScrollArea bare className="dt-scroll">
        <div className={`rc-inner${m === 'client' ? ' rc-inner--ws' : ''}`} aria-busy="true" aria-hidden="true">
          {head}
          {!cols && strip}
          {!cols && suggest}
          {socials}
          {workspace}
          {phone ? (
            <>
              <div className="rc-first">{first}</div>
              {/* A lead, triage or deal record: its first section runs past the first screen, so the skeleton stops there. */}
              {m === 'client' && <div className="rc-rows">{[...SECTIONS_BY_MODE[m].filter(id => id !== FIRST[m] && id !== 'profile'), 'tasks'].map(id => <Card key={id} padding={0} className="rc-row"><div className="rc-row-btn"><span className="rc-row-text"><SkeletonBlock width={90} height={16} /><SkeletonBlock width="70%" height={13} /></span></div></Card>)}</div>}
            </>
          ) : (
            <>
              {m !== 'client' && <div className="rc-facts">{Array.from({ length: SKELETON_FACTS[m] * 2 }, (_, i) => <div key={i} className="rc-fact"><SkeletonBlock width={60} height={10} /><SkeletonBlock width={i % 2 ? '50%' : '70%'} height={14} /></div>)}</div>}
              {/* The angle: three lines on a lead, four on a triage record (the scraped pitch runs longer, and Inter sets wider than the system face that painted before it) and on a deal. */}
              {m !== 'client' && <div className="rc-angle" style={{ minHeight: triage || m === 'deal' ? 90 : 68 }}><SkeletonText lines={triage || m === 'deal' ? 4 : 3} /></div>}
              <div className="v-tabs rc-tabs" style={{ minHeight: 45 }}>{[...SECTIONS_BY_MODE[m].filter(id => id !== 'details' && id !== 'profile'), ...(m === 'client' ? ['tasks'] : [])].map(id => <SkeletonBlock key={id} width={72} height={16} />)}</div>
              <div className="rc-panel">{first}</div>
            </>
          )}
        </div>
      </ScrollArea>
      {outbar}
    </PageShell>
  );
};

/* recordStyles lives in src/ui/lead.styles.js (uiStyles). */
