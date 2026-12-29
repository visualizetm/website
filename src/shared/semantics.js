/* ONE source of truth for every enum the admin renders.
 *
 * Each entry: id, label, color token names (solid / soft / text), an
 * Untitled UI icon name, and sort order. Colors are CSS custom properties
 * declared on .lay-root (see docs/TOKENS.md), returned as var() strings so
 * they drop straight into style={{ '--sc': ... }} and color-mix().
 *
 * api/_semantics.js mirrors the ID LISTS below for the serverless
 * sanitizers (Vercel functions cannot import from src/). Keep both in sync.
 */

const tone = (name) => ({
  solid: `var(--v-status-${name}-solid)`,
  soft: `var(--v-status-${name}-soft)`,
  text: `var(--v-status-${name}-text)`,
  /* `color` is what existing screens feed into --sc: keep it the text tone */
  color: `var(--v-status-${name}-text)`,
});

/* ── Call outcome / status (call_leads.callStatus) ─────────────── */
export const CALL_STATUSES = [
  { id: 'not-called', label: 'Not called', icon: 'Phone',           order: 0, ...tone('neutral') },
  { id: 'callback',   label: 'Callback',   icon: 'PhoneIncoming01', order: 1, ...tone('callback') },
  { id: 'no-answer',  label: 'No answer',  icon: 'Voicemail',       order: 2, ...tone('new') },
  { id: 'booked',     label: 'Booked',     icon: 'Check',           order: 3, ...tone('booked') },
  { id: 'no',         label: 'Said no',    icon: 'PhoneHangUp',     order: 4, ...tone('danger') },
  /* Prompt 7: additive. Logging it also stamps phoneNote with the date. */
  { id: 'wrong-number', label: 'Wrong number', icon: 'PhoneX01',      order: 5, ...tone('danger') },
];
export const callStatusOf = (id) => CALL_STATUSES.find(s => s.id === id) || CALL_STATUSES[0];

/* The four outcomes on the console bar, in bar order, with key hints. */
export const OUTCOMES = [
  { ...callStatusOf('booked'),       key: '1' },
  { ...callStatusOf('callback'),     key: '2' },
  { ...callStatusOf('no-answer'),    key: '3' },
  { ...callStatusOf('no'),           key: '4' },
  { ...callStatusOf('wrong-number'), key: '5' },
];
/* Best-window buckets for bestWindow text (Prompt 7). */
export const WINDOWS = [
  { id: 'morning',   label: 'Morning',   icon: 'Sunrise', hours: [5, 11] },
  { id: 'midday',    label: 'Midday',    icon: 'Sun',     hours: [11, 14] },
  { id: 'afternoon', label: 'Afternoon', icon: 'Sun',     hours: [14, 17] },
  { id: 'evening',   label: 'Evening',   icon: 'Sunset',  hours: [17, 24] },
];
export const outcomeOf = (id) => OUTCOMES.find(o => o.id === id);

/* ── Priority (call_leads.priority) ────────────────────────────── */
export const PRIORITIES = [
  { id: 'hot',  label: 'Hot',  icon: 'Zap',      order: 0, ...tone('won') },
  { id: 'warm', label: 'Warm', icon: 'Sun',      order: 1, ...tone('new') },
  { id: 'cold', label: 'Cold', icon: 'Snowflake01', order: 2, ...tone('progress') },
];
export const priorityOf = (id) => PRIORITIES.find(p => p.id === id) || PRIORITIES[1];

/* ── Pipeline stage (call_leads.stage) ─────────────────────────── */
/* CRM revamp, step 1: triage (a scraped record Rob has not looked at), lead
 * (today's calling pool), booked, deal (a proposal out), client, nurture
 * (not now, keep warm), declined (Rob looked and said no, with a reason).
 * won and lost stay for the records that carry them; nothing new writes
 * them. */
export const STAGES = [
  { id: 'triage',   label: 'Triage',   icon: 'Inbox01',         order: 0, ...tone('new') },
  { id: 'lead',     label: 'Lead',     icon: 'Users01',         order: 1, ...tone('neutral') },
  { id: 'booked',   label: 'Booked',   icon: 'CalendarCheck01', order: 2, ...tone('booked') },
  { id: 'deal',     label: 'Deal',     icon: 'Zap',             order: 3, ...tone('won') },
  { id: 'client',   label: 'Client',   icon: 'Briefcase01',     order: 4, ...tone('booked') },
  { id: 'nurture',  label: 'Nurture',  icon: 'Clock',           order: 5, ...tone('progress') },
  { id: 'declined', label: 'Declined', icon: 'SlashCircle01',   order: 6, ...tone('neutral') },
  { id: 'won',      label: 'Won',      icon: 'Trophy01',        order: 7, ...tone('won') },
  { id: 'lost',     label: 'Lost',     icon: 'XClose',          order: 8, ...tone('danger') },
];
export const STAGE_IDS = STAGES.map(s => s.id);
export const stageOf = (id) => STAGES.find(s => s.id === id) || STAGES[1];
/* Why a lead was declined (lead.declined.reason). */
export const DECLINE_REASONS = [
  { id: 'well-branded', label: 'Already well branded', icon: 'Check',          order: 0 },
  { id: 'not-fit',      label: 'Not a fit',            icon: 'UserX01',        order: 1 },
  { id: 'out-of-area',  label: 'Out of area',          icon: 'MarkerPin01',    order: 2 },
  { id: 'budget',       label: 'No budget',            icon: 'CurrencyDollar', order: 3 },
  { id: 'shady',        label: 'Seems shady',          icon: 'AlertTriangle',  order: 4 },
  { id: 'other',        label: 'Other',                icon: 'Edit02',         order: 5 },
];
export const DECLINE_REASON_IDS = DECLINE_REASONS.map(r => r.id);
/* The next action a record carries (CRM revamp, step 2; src/lib/nextAction.js). */
export const NEXT_ACTION_KINDS = [
  { id: 'call',            label: 'Call',               icon: 'PhoneCall01',     order: 0 },
  { id: 'callback',        label: 'Call back',          icon: 'PhoneIncoming01', order: 1 },
  { id: 'build-concepts',  label: 'Build concepts',     icon: 'LayersThree01',   order: 2 },
  { id: 'log-outcome',     label: 'Log the outcome',    icon: 'CheckCircle',     order: 3 },
  { id: 'send-onboarding', label: 'Send onboarding',    icon: 'Send01',          order: 4 },
  { id: 'chase-form',      label: 'Chase the form',     icon: 'Inbox01',         order: 5 },
  { id: 'send-contract',   label: 'Send the contract',  icon: 'File06',          order: 6 },
  { id: 'chase-contract',  label: 'Chase the contract', icon: 'File06',          order: 7 },
  { id: 'send-invoice',    label: 'Send the invoice',   icon: 'CurrencyDollar',  order: 8 },
  { id: 'chase-invoice',   label: 'Chase the invoice',  icon: 'CurrencyDollar',  order: 9 },
  { id: 'kickoff',         label: 'Kick off',           icon: 'Play',            order: 10 },
  { id: 'revision',        label: 'Revision round',     icon: 'Edit02',          order: 11 },
  { id: 'deliver',         label: 'Deliver',            icon: 'Package',         order: 12 },
  { id: 'retainer-pitch',  label: 'Pitch the retainer', icon: 'RefreshCw01',     order: 13 },
  { id: 'review-ask',      label: 'Ask for a review',   icon: 'Star01',          order: 14 },
  { id: 'custom',          label: 'Custom',             icon: 'Edit02',          order: 15 },
];
export const NEXT_ACTION_KIND_IDS = NEXT_ACTION_KINDS.map(k => k.id);
/* The fields a nextAction carries (tasks with a due date add remindAt and notifiedAt); the Remind me choices (src/lib/tasks.js). Mirrored in api/_semantics.js. */
export const NEXT_ACTION_FIELDS = ['kind', 'label', 'dueAt', 'auto', 'doneAt', 'remindAt', 'notifiedAt', 'taskId'];
export const REMIND_CHOICE_IDS = ['at', 'hour', 'morning', 'off'];
export const nextActionKindOf = (id) => NEXT_ACTION_KINDS.find(k => k.id === id) || NEXT_ACTION_KINDS[NEXT_ACTION_KINDS.length - 1];
export const declineReasonOf = (id) => DECLINE_REASONS.find(r => r.id === id) || DECLINE_REASONS[DECLINE_REASONS.length - 1];
/** Stage as stored can be missing OR "" (the nightly enricher writes an
 *  empty string on 249 docs). Anything unknown reads as 'lead'; a legacy
 *  callStatus of 'booked' with no stage reads as 'booked'. */
export function normalizeStage(lead) {
  const s = lead?.stage;
  if (s && STAGE_IDS.includes(s)) return s;
  if (lead?.callStatus === 'booked') return 'booked';
  /* CRM revamp, step 4: a record nothing has touched (no stage, never called,
     no call log: the scraper writes no stage) is triage, waiting to be sorted. */
  if ((lead?.callStatus || 'not-called') === 'not-called' && !(Array.isArray(lead?.callLog) && lead.callLog.length)) return 'triage';
  return 'lead';
}

/* ── Site submissions (submissions.status) ─────────────────────── */
export const LEAD_STATUSES = [
  { id: 'new',       label: 'New',       icon: 'Bell01',    order: 0, ...tone('new') },
  { id: 'contacted', label: 'Contacted', icon: 'Mail01',    order: 1, ...tone('progress') },
  { id: 'replied',   label: 'Replied',   icon: 'MessageCircle01', order: 2, ...tone('callback') },
  { id: 'landed',    label: 'Landed',    icon: 'Check',     order: 3, ...tone('booked') },
  { id: 'denied',    label: 'Denied',    icon: 'XClose',    order: 4, ...tone('danger') },
];

/* ── Manual contact log (call_leads.contactLog[].type) ─────────── */
export const CONTACT_TYPES = [
  { id: 'call',    label: 'Call',    icon: 'Phone',           order: 0 },
  { id: 'meeting', label: 'Meeting', icon: 'Calendar',        order: 1 },
  { id: 'email',   label: 'Email',   icon: 'Mail01',          order: 2 },
  { id: 'text',    label: 'Text',    icon: 'MessageCircle01', order: 3 },
  { id: 'other',   label: 'Contact', icon: 'User01',          order: 4 },
];
export const contactTypeLabel = (id) => (CONTACT_TYPES.find(t => t.id === id) || CONTACT_TYPES[4]).label;

/* ── Booked workspace enums ────────────────────────────────────── */
export const MEETING_TYPES = [
  { id: 'call',      label: 'Call',      order: 0 },
  { id: 'video',     label: 'Video',     order: 1 },
  { id: 'in-person', label: 'In person', order: 2 },
];
export const PLANS = [
  { id: 'full', label: 'Paid in full',  order: 0 },
  { id: '6mo',  label: '6-month plan',  months: 6,  order: 1 },
  { id: '12mo', label: '12-month plan', months: 12, order: 2 },
];
export const CONCEPT_STATUSES = [
  { id: 'planned',    label: 'Planned',    order: 0, ...tone('neutral') },
  { id: 'generating', label: 'Generating', order: 1, ...tone('progress') },
  { id: 'ready',      label: 'Ready',      order: 2, ...tone('booked') },
  { id: 'shown',      label: 'Shown',      order: 3, ...tone('won') },
];
export const CONCEPT_STATUS_IDS = CONCEPT_STATUSES.map(c => c.id);
export const CONCEPT_PRESETS = ['Logo directions', 'Brand board', 'Social grid', 'Website demo', 'Drive folder'];

/* ── Clients module enums (Prompt 10) ─────────────────────────── */
export const PROJECT_KINDS = [
  { id: 'brand',    label: 'Brand',    icon: 'Palette',     order: 0, ...tone('callback') },
  { id: 'web',      label: 'Web',      icon: 'Globe01',     order: 1, ...tone('progress') },
  { id: 'combined', label: 'Combined', icon: 'Zap',         order: 2, ...tone('won') },
  { id: 'print',    label: 'Print',    icon: 'Package',     order: 3, ...tone('new') },
  { id: 'retainer', label: 'Retainer', icon: 'RefreshCw01', order: 4, ...tone('booked') },
];
export const projectKindOf = (id) => PROJECT_KINDS.find(k => k.id === id) || PROJECT_KINDS[0];
export const PROJECT_STAGES = [
  { id: 'kickoff',   label: 'Kickoff',   icon: 'Play',       order: 0, ...tone('neutral') },
  { id: 'design',    label: 'Design',    icon: 'Palette',    order: 1, ...tone('progress') },
  { id: 'revisions', label: 'Revisions', icon: 'Edit02',     order: 2, ...tone('callback') },
  { id: 'build',     label: 'Build',     icon: 'Columns03',  order: 3, ...tone('progress') },
  { id: 'delivery',  label: 'Delivery',  icon: 'Package',    order: 4, ...tone('new') },
  { id: 'delivered', label: 'Delivered', icon: 'Check',      order: 5, ...tone('booked') },
];
export const projectStageOf = (id) => PROJECT_STAGES.find(s => s.id === id) || PROJECT_STAGES[0];
/* Invoice statuses (CRM revamp, step 5): draft and sent are stored, due and
   past due are computed on read from a sent line's day (src/lib/invoices.js
   invoiceStatus), paid is stored. upcoming is the shape from before step 5. */
export const SCHEDULE_STATUSES = [
  { id: 'paid',     label: 'Paid',     icon: 'Check',          order: 0, ...tone('booked') },
  { id: 'due',      label: 'Due',      icon: 'Clock',          order: 1, ...tone('new') },
  { id: 'past-due', label: 'Past due', icon: 'ClockRewind',    order: 2, ...tone('danger') },
  { id: 'sent',     label: 'Sent',     icon: 'Send01',         order: 3, ...tone('progress') },
  { id: 'draft',    label: 'Draft',    icon: 'File06',         order: 4, ...tone('neutral') },
  { id: 'upcoming', label: 'Upcoming', icon: 'Calendar',       order: 5, ...tone('neutral') },
];
export const INVOICE_STATUSES = SCHEDULE_STATUSES;
export const RETAINER_STATUSES = [
  { id: 'active',    label: 'Active',    icon: 'RefreshCw01', order: 0, ...tone('booked') },
  { id: 'paused',    label: 'Paused',    icon: 'Clock',       order: 1, ...tone('new') },
  { id: 'ending',    label: 'Ending',    icon: 'ClockRewind', order: 2, ...tone('callback') },
  { id: 'cancelled', label: 'Cancelled', icon: 'XClose',      order: 3, ...tone('neutral') },
];
export const CLIENT_STATUSES = [
  { id: 'active',    label: 'Active',    icon: 'Zap',        order: 0, ...tone('progress') },
  { id: 'paused',    label: 'Paused',    icon: 'Clock',      order: 1, ...tone('new') },
  { id: 'delivered', label: 'Delivered', icon: 'Check',      order: 2, ...tone('booked') },
];
export const PROJECT_KIND_IDS = PROJECT_KINDS.map(k => k.id);
export const PROJECT_STAGE_IDS = PROJECT_STAGES.map(s => s.id);
export const SCHEDULE_STATUS_IDS = SCHEDULE_STATUSES.map(s => s.id);
export const RETAINER_STATUS_IDS = RETAINER_STATUSES.map(s => s.id);
export const CLIENT_STATUS_IDS = CLIENT_STATUSES.map(s => s.id);

/* ── Studio enums (Prompt 11): print orders, the retired concept packs, reviews ── */
export const PRINT_ORDER_STATUSES = [
  { id: 'new',       label: 'New',       icon: 'Bell01',    order: 0, ...tone('new') },
  { id: 'designed',  label: 'Designed',  icon: 'Palette',   order: 1, ...tone('progress') },
  { id: 'cut',       label: 'Cut',       icon: 'Scissors01', order: 2, ...tone('callback') },
  { id: 'packed',    label: 'Packed',    icon: 'Package',   order: 3, ...tone('booked') },
  { id: 'delivered', label: 'Delivered', icon: 'Check',     order: 4, ...tone('booked') },
  { id: 'cancelled', label: 'Cancelled', icon: 'XClose',    order: 5, ...tone('neutral') },
];
export const PRINT_ORDER_STATUS_IDS = PRINT_ORDER_STATUSES.map(s => s.id);
export const printOrderStatusOf = (id) => PRINT_ORDER_STATUSES.find(s => s.id === id) || PRINT_ORDER_STATUSES[0];
export const ORDER_SOURCES = [
  { id: 'shop',    label: 'Shop',    icon: 'Package',      order: 0, ...tone('progress') },
  { id: 'client',  label: 'Client',  icon: 'Briefcase01',  order: 1, ...tone('booked') },
  { id: 'walk-in', label: 'Walk in', icon: 'User01',       order: 2, ...tone('neutral') },
  { id: 'import',  label: 'Import',  icon: 'Download01',   order: 3, ...tone('neutral') },
];
export const ORDER_SOURCE_IDS = ORDER_SOURCES.map(s => s.id);
export const CONCEPT_KINDS = [
  { id: 'logo',        label: 'Logo',        icon: 'Palette',    order: 0, ...tone('won') },
  { id: 'brand-board', label: 'Brand board', icon: 'Colors',     order: 1, ...tone('callback') },
  { id: 'social',      label: 'Social',      icon: 'Camera01',   order: 2, ...tone('progress') },
  { id: 'website',     label: 'Website',     icon: 'Globe01',    order: 3, ...tone('progress') },
  { id: 'signage',     label: 'Signage',     icon: 'MarkerPin01', order: 4, ...tone('new') },
  { id: 'apparel',     label: 'Apparel',     icon: 'User01',     order: 5, ...tone('new') },
  { id: 'vehicle',     label: 'Vehicle',     icon: 'Package',    order: 6, ...tone('neutral') },
  { id: 'packaging',   label: 'Packaging',   icon: 'Package',    order: 7, ...tone('neutral') },
  { id: 'ads',         label: 'Ads',         icon: 'Zap',        order: 8, ...tone('booked') },
  { id: 'other',       label: 'Other',       icon: 'Image01',    order: 9, ...tone('neutral') },
];
export const CONCEPT_KIND_IDS = CONCEPT_KINDS.map(k => k.id);
/* Concepts, rebuilt as a client presentation: a set is one presentation
 * sent to a client (docs/CONCEPTS-AUDIT.md, docs/ARCHITECTURE.md). */
export const CONCEPT_SET_STATUSES = [
  { id: 'draft',    label: 'Draft',             icon: 'Edit02',        order: 0, ...tone('neutral') },
  { id: 'sent',     label: 'Sent',              icon: 'Send01',        order: 1, ...tone('progress') },
  { id: 'viewed',   label: 'Viewed',            icon: 'Eye',           order: 2, ...tone('callback') },
  { id: 'changes',  label: 'Changes requested', icon: 'Edit02',        order: 3, ...tone('danger') },
  { id: 'approved', label: 'Approved',          icon: 'Check',         order: 4, ...tone('booked') },
  { id: 'archived', label: 'Archived',          icon: 'Archive',       order: 5, ...tone('neutral') },
];
export const CONCEPT_SET_STATUS_IDS = CONCEPT_SET_STATUSES.map(s => s.id);
export const conceptSetStatusOf = (id) => CONCEPT_SET_STATUSES.find(s => s.id === id) || CONCEPT_SET_STATUSES[0];
export const CONCEPT_ITEM_KINDS = [
  { id: 'logo',   label: 'Logo',        icon: 'Palette',  order: 0 },
  { id: 'board',  label: 'Brand board', icon: 'Colors',   order: 1 },
  { id: 'mockup', label: 'Mockup',      icon: 'Image01',  order: 2 },
  { id: 'social', label: 'Social',      icon: 'Camera01', order: 3 },
  { id: 'web',    label: 'Website',     icon: 'Globe01',  order: 4 },
  { id: 'print',  label: 'Print',       icon: 'Package',  order: 5 },
  { id: 'other',  label: 'Other',       icon: 'Image01',  order: 6 },
];
export const CONCEPT_ITEM_KIND_IDS = CONCEPT_ITEM_KINDS.map(k => k.id);
export const conceptItemKindOf = (id) => CONCEPT_ITEM_KINDS.find(k => k.id === id) || CONCEPT_ITEM_KINDS[CONCEPT_ITEM_KINDS.length - 1];
export const CONCEPT_FEEDBACK_ACTIONS = [
  { id: 'approve', label: 'Approved',          icon: 'Check',  order: 0, ...tone('booked') },
  { id: 'change',  label: 'Changes requested', icon: 'Edit02', order: 1, ...tone('danger') },
  { id: 'note',    label: 'Note',              icon: 'MessageCircle01', order: 2, ...tone('neutral') },
  { id: 'submit',  label: 'Sent their answers', icon: 'Send01', order: 3, ...tone('progress') },
];
/* Approval mode (Review each): pick one for the whole set, or an answer on every direction. */
export const CONCEPT_APPROVAL_MODES = [
  { id: 'pick',   label: 'Pick one',    hint: 'They choose one direction, or ask for changes.' },
  { id: 'review', label: 'Review each', hint: 'They answer on every item that needs a decision.' },
];
export const CONCEPT_APPROVAL_MODE_IDS = CONCEPT_APPROVAL_MODES.map(m => m.id);
/* A client's answer on one direction. */
export const CONCEPT_DECISIONS = [
  { id: 'approved', label: 'Approved',      icon: 'Check',  ...tone('booked') },
  { id: 'changes',  label: 'Needs changes', icon: 'Edit02', ...tone('danger') },
  { id: 'pass',     label: 'Not this one',  icon: 'XClose', ...tone('neutral') },
];
export const CONCEPT_DECISION_IDS = CONCEPT_DECISIONS.map(d => d.id);
export const conceptDecisionOf = (id) => CONCEPT_DECISIONS.find(d => d.id === id) || null;
export const CONCEPT_FEEDBACK_ACTION_IDS = CONCEPT_FEEDBACK_ACTIONS.map(a => a.id);
export const conceptFeedbackActionOf = (id) => CONCEPT_FEEDBACK_ACTIONS.find(a => a.id === id) || CONCEPT_FEEDBACK_ACTIONS.find(a => a.id === 'note');
export const REVIEW_CHANNELS = [
  { id: 'nfc',       label: 'NFC card',  icon: 'CreditCard01',    order: 0 },
  { id: 'text',      label: 'Text',      icon: 'MessageCircle01', order: 1 },
  { id: 'email',     label: 'Email',     icon: 'Mail01',          order: 2 },
  { id: 'in-person', label: 'In person', icon: 'User01',          order: 3 },
];
export const REVIEW_CHANNEL_IDS = REVIEW_CHANNELS.map(c => c.id);
export const REVIEW_RESULTS = [
  { id: 'asked',    label: 'Asked',    icon: 'Send01',  order: 0, ...tone('progress') },
  { id: 'left',     label: 'Left',     icon: 'Star01',  order: 1, ...tone('booked') },
  { id: 'declined', label: 'Declined', icon: 'XClose',  order: 2, ...tone('neutral') },
];
export const REVIEW_RESULT_IDS = REVIEW_RESULTS.map(r => r.id);

/* ── Showcase testimonial sources (Site Prompt 2) ─────────────────
   Where a testimonial's text came from, distinct from REVIEW_CHANNELS
   (which is how a review ASK went out). */
export const TESTIMONIAL_SOURCES = [
  { id: 'nfc',       label: 'NFC card',  icon: 'CreditCard01',    order: 0 },
  { id: 'text',      label: 'Text',      icon: 'MessageCircle01', order: 1 },
  { id: 'email',     label: 'Email',     icon: 'Mail01',          order: 2 },
  { id: 'in-person', label: 'In person', icon: 'User01',          order: 3 },
  { id: 'website',   label: 'Website',   icon: 'Globe01',         order: 4 },
  { id: 'google',    label: 'Google',    icon: 'Star01',          order: 5 },
];
export const TESTIMONIAL_SOURCE_IDS = TESTIMONIAL_SOURCES.map(s => s.id);
export const TESTIMONIAL_STATUS_IDS = ['pending', 'approved', 'hidden'];

/* ── Submission types (Prompt 12) ──────────────────────────────── */
export const SUBMISSION_TYPES = [
  { id: 'start',      label: 'Brief',     icon: 'Inbox01',   order: 0, ...tone('progress') },
  { id: 'contact',    label: 'Contact',   icon: 'Mail01',    order: 1, ...tone('callback') },
  { id: 'review',     label: 'Review',    icon: 'Star01',    order: 2, ...tone('won') },
  { id: 'shop-order', label: 'Shop order', icon: 'Package',  order: 3, ...tone('booked') },
  { id: 'other',      label: 'Other',     icon: 'File06',    order: 4, ...tone('neutral') },
];
export const SUBMISSION_TYPE_IDS = SUBMISSION_TYPES.map(t => t.id);
export const submissionTypeOf = (id) => SUBMISSION_TYPES.find(t => t.id === id) || SUBMISSION_TYPES[4];

/* ── Content Planner (planner prompt 1) ────────────────────────────
   One posts document per scheduled social post. PLATFORMS is where it goes,
   POST_STATUSES is where it is in the loop: Rob makes it, the client sees it
   in review, the client approves it, Rob posts it.

   A note on the tones: there is no `done` tone token, and `neutral` IS the
   muted grey a finished post wants, so `making` and `posted` share it. They
   are told apart by icon and by order, which is how the two ends of a
   pipeline usually read anyway. */
export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', icon: 'Camera01',        order: 0, ...tone('won') },
  { id: 'facebook',  label: 'Facebook',  icon: 'Globe01',         order: 1, ...tone('progress') },
  { id: 'tiktok',    label: 'TikTok',    icon: 'Play',            order: 2, ...tone('callback') },
  { id: 'other',     label: 'Other',     icon: 'File06',          order: 3, ...tone('neutral') },
];
export const platformOf = (id) => PLATFORMS.find(p => p.id === id) || PLATFORMS[3];
export const POST_STATUSES = [
  { id: 'making',   label: 'Making',   icon: 'Edit02',      order: 0, ...tone('neutral') },
  { id: 'review',   label: 'In review', icon: 'Clock',      order: 1, ...tone('new') },
  { id: 'approved', label: 'Approved', icon: 'Check',       order: 2, ...tone('booked') },
  { id: 'posted',   label: 'Posted',   icon: 'Send01',      order: 3, ...tone('neutral') },
  /* Ads only (planner dashboard): running on Meta, and done. A post never carries these. */
  { id: 'live',     label: 'Live',     icon: 'Play',        order: 4, ...tone('booked'), adOnly: true },
  { id: 'finished', label: 'Finished', icon: 'Check',       order: 5, ...tone('neutral'), adOnly: true },
];
/* What the client posts, and what Rob runs for them (planner dashboard). */
export const POST_KINDS = [
  { id: 'post', label: 'Post', icon: 'Image01', order: 0, ...tone('progress') },
  { id: 'ad',   label: 'Ad',   icon: 'Zap',     order: 1, ...tone('callback') },
];
export const POST_KIND_IDS = POST_KINDS.map(k => k.id);
export const postKindOf = (id) => POST_KINDS.find(k => k.id === id) || POST_KINDS[0];
export const AD_GOALS = [
  { id: 'calls', label: 'Get more calls', client: 'More calls' },
  { id: 'messages', label: 'Get messages', client: 'More messages' },
  { id: 'visits', label: 'Get visits', client: 'More visits' },
  { id: 'offer', label: 'Promote an offer', client: 'Promote an offer' },
  { id: 'awareness', label: 'Awareness', client: 'Get seen' },
];
export const AD_GOAL_IDS = AD_GOALS.map(g => g.id);
export const adGoalOf = (id) => AD_GOALS.find(g => g.id === id) || AD_GOALS[4];
export const AD_PLACEMENTS = [{ id: 'feed', label: 'Feed' }, { id: 'stories', label: 'Stories' }, { id: 'reels', label: 'Reels' }];
export const AD_PLACEMENT_IDS = AD_PLACEMENTS.map(p => p.id);
/* A client's idea (planner dashboard, Ideas tab): what it is, what it should do, and what happened to it. */
export const SUGGESTION_KINDS = [{ id: 'post', label: 'Post' }, { id: 'ad', label: 'Ad' }, { id: 'video', label: 'Video' }];
export const SUGGESTION_KIND_IDS = SUGGESTION_KINDS.map(k => k.id);
export const SUGGESTION_GOALS = [
  { id: 'calls', label: 'Get more calls' }, { id: 'offer', label: 'Promote an offer' }, { id: 'work', label: 'Show my work' }, { id: 'slow', label: 'Fill a slow day' }, { id: 'other', label: 'Something else' },
];
export const SUGGESTION_GOAL_IDS = SUGGESTION_GOALS.map(g => g.id);
export const SUGGESTION_STATUSES = [
  { id: 'new', label: 'Sent', client: 'Sent', ...tone('new') },
  { id: 'planned', label: 'In the plan', client: 'In the plan', ...tone('booked') },
  { id: 'declined', label: 'Not this time', client: 'Not this time', ...tone('neutral') },
];
export const SUGGESTION_STATUS_IDS = SUGGESTION_STATUSES.map(s => s.id);
export const suggestionStatusOf = (id) => SUGGESTION_STATUSES.find(s => s.id === id) || SUGGESTION_STATUSES[0];
/* Where a task came from (the checklists on a lead and a project). */
export const TASK_SOURCE_IDS = ['manual', 'template', 'suggestion'];
export const postStatusOf = (id) => POST_STATUSES.find(s => s.id === id) || POST_STATUSES[0];
/* What shape the post is. Every post written before this existed reads as a
   portrait post, which is what they all were. The aspect is what the image
   previews at, in the editor and on the client's page, so a story is never
   cropped into a square nobody will ever see. */
export const POST_FORMATS = [
  { id: 'portrait', label: 'Portrait post', icon: 'Image01', aspect: 'img-fit--4x5', ratio: '4:5', blurb: 'The standard feed post.', order: 0, ...tone('progress') },
  { id: 'story',    label: 'Story',         icon: 'Zap',     aspect: 'img-fit--9x16', ratio: '9:16', blurb: 'Disappears in 24 hours.', order: 1, ...tone('callback') },
  /* Planner dashboard: a video post or ad. A planned one carries only a concept and a length until the file exists. */
  { id: 'video',    label: 'Video',         icon: 'Play',    aspect: 'img-fit--9x16', ratio: '9:16', blurb: 'A clip, vertical. Plan it now, add the file later.', order: 2, ...tone('won') },
];
export const postFormatOf = (id) => POST_FORMATS.find(f => f.id === id) || POST_FORMATS[0];
export const POST_FORMAT_IDS = POST_FORMATS.map(f => f.id);
export const PLATFORM_IDS = PLATFORMS.map(p => p.id);
export const POST_STATUS_IDS = POST_STATUSES.map(s => s.id);

/* ── Industry normalization ────────────────────────────────────── */
/** The nightly enricher writes lowercase industries ("food & beverage")
 *  while spreadsheet imports keep Title Case. Compare and group on this
 *  key; display with displayIndustry(). Behavior-preserving today: callers
 *  still show the raw value until Prompt 5 adopts it. */
export const industryKey = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
export const displayIndustry = (v) => industryKey(v).replace(/\b\w/g, c => c.toUpperCase());

/* ── Legacy enum ID lists for anything that only needs the ids ─── */
export const CALL_STATUS_IDS = CALL_STATUSES.map(s => s.id);
export const PRIORITY_IDS = PRIORITIES.map(p => p.id);
export const CONTACT_TYPE_IDS = CONTACT_TYPES.map(t => t.id);
export const MEETING_TYPE_IDS = MEETING_TYPES.map(t => t.id);
export const PLAN_IDS = PLANS.map(p => p.id);

/** The sets a label is looked up in when only its id is given (src/ui/semantic.js), in the pipeline's order. */
export const ID_LISTS = [CALL_STATUSES, PRIORITIES, STAGES, LEAD_STATUSES, CONTACT_TYPES];
