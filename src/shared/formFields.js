/* Custom forms, the schema (custom forms job, milestone 1). Mirrored byte for byte in api/_lib/formFields.js (a serverless
 * function cannot import src/); scripts/forms-test.mjs asserts it. Self contained: no imports, so plain Node loads it, and the
 * one thing it cannot know (whether a link or an upload is safe) is handed in by the caller as `check`.
 *
 * A form is a title, a mode and a list of questions (`fields`). An answer set is a list of groups (one per "Change 1",
 * "Change 2" ... when the form lets them add another), each group an object of field id to value. sanitizeForm() is the only
 * way a form gets in and sanitizeAnswers() the only way answers do; requestsFromAnswers() is the only way a change becomes a
 * request.
 *
 *   change   every group becomes one request, every request one task in the lead's Requests list
 *   collect  the answers save on the form: no round, no request, no task but one "Read {form} answers" */

export const FORM_MODES = ['change', 'collect'];
export const FORM_STATUSES = ['draft', 'sent', 'answered', 'closed'];
export const REQUEST_STATUSES = ['new', 'working', 'need_info', 'done'];
export const REQUEST_STATUS_LABEL = { new: 'New', working: 'Working on it', need_info: 'Need more info', done: 'Done' };
export const PRIORITIES = ['low', 'normal', 'high'];
export const PRIORITY_LABEL = { low: 'Whenever', normal: 'Soon', high: 'Urgent' };
export const REQUESTS_LIST = 'Requests';
export const PREFILL_KEYS = ['business', 'hours', 'colors', 'contact'];

export const FORM_CAPS = {
  title: 120, intro: 300, fields: 30, label: 200, hint: 300, options: 12, option: 80,
  short: 300, long: 2000, link: 600, files: 6, page: 120, groups: 20, requestTitle: 80, question: 600, answer: 1000,
};

/* The ten question types and the section heading: what each holds and how a screen names it. */
export const FIELD_TYPES = [
  { id: 'short', label: 'Short answer', icon: 'Type01' },
  { id: 'long', label: 'Long answer', icon: 'AlignLeft' },
  { id: 'choice', label: 'Multiple choice', icon: 'CheckCircle' },
  { id: 'checks', label: 'Checkboxes', icon: 'CheckSquare' },
  { id: 'date', label: 'Date', icon: 'Calendar' },
  { id: 'link', label: 'Link', icon: 'Link01' },
  { id: 'file', label: 'Photo or file', icon: 'Image01' },
  { id: 'page', label: 'Page picker', icon: 'Browser' },
  { id: 'color', label: 'Color', icon: 'Palette' },
  { id: 'priority', label: 'Priority', icon: 'AlertTriangle' },
  /* Portal asks job: a section title over the questions after it. It holds no answer and is never required. */
  { id: 'heading', label: 'Section heading', icon: 'Heading01' },
];
export const FIELD_TYPE_IDS = FIELD_TYPES.map(t => t.id);
/** The ten types that take an answer (every type but the heading). */
export const QUESTION_TYPE_IDS = FIELD_TYPE_IDS.filter(id => id !== 'heading');
/** The one kind a form may carry: an ask (one question Rob asks inside her app). Anything else is no kind. */
export const FORM_KINDS = ['ask'];
export const fieldTypeOf = (id) => FIELD_TYPES.find(t => t.id === id) || null;

const str = (v, max) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const oneLine = (v, max) => str(v, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const idOf = (v) => String(v ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
const uid = (seed = '') => `${seed}${Math.random().toString(36).slice(2, 10)}`;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#[0-9a-f]{6}$/i;
const okInstant = (v) => { const s = String(v ?? '').trim(); if (!s) return ''; const t = Date.parse(s); return Number.isNaN(t) ? '' : new Date(t).toISOString(); };

/** One question, cleaned: { id, type, label, hint, required, options, prefill }. null for a type outside the ten. */
export function sanitizeField(f, i = 0) {
  if (!f || typeof f !== 'object' || !FIELD_TYPE_IDS.includes(f.type)) return null;
  const label = oneLine(f.label, FORM_CAPS.label) || `Question ${i + 1}`;
  const out = { id: idOf(f.id) || `q${i + 1}${uid().slice(0, 4)}`, type: f.type, label, hint: oneLine(f.hint, FORM_CAPS.hint), required: f.type !== 'heading' && !!f.required };
  if (f.type === 'choice' || f.type === 'checks') {
    const opts = (Array.isArray(f.options) ? f.options : []).map(o => oneLine(o, FORM_CAPS.option)).filter(Boolean);
    out.options = [...new Set(opts)].slice(0, FORM_CAPS.options);
    if (!out.options.length) out.options = f.type === 'checks' ? ['Yes'] : ['Yes', 'No'];
  }
  if (PREFILL_KEYS.includes(f.prefill)) out.prefill = f.prefill;
  return out;
}

export const okEstimate = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 120 ? n : 0; };
/** A form as the builder may write it. `prev` is the stored form: the mode decides what the switches may say. */
export function sanitizeForm(input, prev = {}) {
  const b = input && typeof input === 'object' ? input : {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const mode = FORM_MODES.includes(b.mode) ? b.mode : FORM_MODES.includes(prev.mode) ? prev.mode : 'change';
  const raw = has('fields') ? b.fields : prev.fields;
  const seen = new Set();
  const fields = (Array.isArray(raw) ? raw : []).slice(0, FORM_CAPS.fields).map((f, i) => sanitizeField(f, i)).filter(Boolean).map(f => {
    let id = f.id; while (seen.has(id)) id = `${f.id.slice(0, 18)}${uid().slice(0, 4)}`; seen.add(id); return { ...f, id };
  });
  const kind = FORM_KINDS.includes(has('kind') ? b.kind : prev.kind) ? (has('kind') ? b.kind : prev.kind) : '';
  return {
    ...(kind ? { kind } : {}),
    title: oneLine(has('title') ? b.title : prev.title, FORM_CAPS.title) || 'Untitled form',
    intro: oneLine(has('intro') ? b.intro : prev.intro, FORM_CAPS.intro),
    mode,
    usesRound: mode === 'change' && !!(has('usesRound') ? b.usesRound : prev.usesRound),
    allowRepeat: !!(has('allowRepeat') ? b.allowRepeat : prev.allowRepeat),
    dueAt: okInstant(has('dueAt') ? b.dueAt : prev.dueAt),
    /* About how long it takes, in whole minutes (portal UX fixes): 1 to 120, else 0 for none. It puts "Start · 5 min" on the
       client's Needs you and "It takes about 5 minutes" on the share page. */
    estimateMin: okEstimate(has('estimateMin') ? b.estimateMin : prev.estimateMin),
    fields,
  };
}

/** One answer for one question, cleaned, or undefined when there is nothing usable. `check.url(v)` and `check.file(v)` return
 *  the safe link or '' (the caller's safeUrl and its own upload check). */
function answerOf(f, v, check) {
  switch (f.type) {
    case 'short': case 'page': { const s = oneLine(v, f.type === 'page' ? FORM_CAPS.page : FORM_CAPS.short); return s || undefined; }
    case 'long': { const s = str(v, FORM_CAPS.long); return s || undefined; }
    case 'choice': { const s = oneLine(v, FORM_CAPS.option); return f.options.includes(s) ? s : undefined; }
    case 'checks': { const picked = (Array.isArray(v) ? v : []).map(x => oneLine(x, FORM_CAPS.option)).filter(x => f.options.includes(x)); return picked.length ? [...new Set(picked)] : undefined; }
    case 'date': { const s = String(v ?? '').trim(); return DATE.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) ? s : undefined; }
    case 'link': { const s = check?.url ? check.url(String(v ?? '').trim().slice(0, FORM_CAPS.link)) : ''; return s || undefined; }
    case 'file': { const list = (Array.isArray(v) ? v : v ? [v] : []).slice(0, FORM_CAPS.files).map(x => (check?.file ? check.file(String(x ?? '').trim()) : '')).filter(Boolean); return list.length ? list : undefined; }
    case 'color': { const s = String(v ?? '').trim(); return HEX.test(s) ? s.toLowerCase() : undefined; }
    case 'priority': return PRIORITIES.includes(v) ? v : undefined;
    default: return undefined;
  }
}
/* A required Checkboxes question with every box needed is a consent: "Okay to post this on the website?" must be ticked. */
const unanswered = (f, v) => v === undefined || (f.type === 'checks' && f.required && f.options.length === 1 && !(Array.isArray(v) && v.includes(f.options[0])));

/** Answers as the door may store them: { ok, groups, missing }. Only the form's own field ids survive; a field the form does not
 *  know is dropped. `strict` (a send) requires every required question in every group; a saved draft does not. One group unless
 *  the form lets them add another, at most twenty. A bad upload or link is dropped and, on a send, counts as unanswered. */
export function sanitizeAnswers(form, groups, { strict = false, check = null } = {}) {
  const fields = Array.isArray(form?.fields) ? form.fields : [];
  const max = form?.allowRepeat ? FORM_CAPS.groups : 1;
  const list = (Array.isArray(groups) ? groups : []).slice(0, max);
  const out = []; const missing = [];
  list.forEach((g, gi) => {
    const src = g && typeof g === 'object' && !Array.isArray(g) ? g : {};
    const clean = {};
    for (const f of fields) {
      const v = Object.prototype.hasOwnProperty.call(src, f.id) ? answerOf(f, src[f.id], check) : undefined;
      if (v !== undefined) clean[f.id] = v;
      if (strict && f.required && unanswered(f, v)) missing.push({ group: gi, field: f.id, label: f.label });
    }
    out.push(clean);
  });
  const empty = out.every(g => !Object.keys(g).length);
  if (strict && (!out.length || empty)) missing.push({ group: 0, field: '', label: 'Answer at least one question' });
  return { ok: !strict || !missing.length, groups: out, missing };
}

/** How far along an answer set is: { answered, total }. total counts the questions that take an answer (no heading);
 *  answered counts those with a non-empty answer in any group. The client's Home card and Rob's Responses page read it. */
export function answeredCount(form, groups) {
  const qs = (Array.isArray(form?.fields) ? form.fields : []).filter(f => f && f.type !== 'heading');
  const list = (Array.isArray(groups) ? groups : []).filter(g => g && typeof g === 'object');
  const filled = (v) => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v !== undefined && v !== null && v !== '');
  return { answered: qs.filter(f => list.some(g => filled(g[f.id]))).length, total: qs.length };
}

/** The text a request is made of, from one group: the first long answer, else the first short one. */
const firstOf = (form, g, type) => (form.fields || []).filter(f => f.type === type).map(f => g[f.id]).find(v => typeof v === 'string' && v);
/** Change mode: one request per group. Collect mode: none, ever. */
export function requestsFromAnswers(form, groups, { now = Date.now(), makeId = uid } = {}) {
  if (!form || form.mode !== 'change') return [];
  const at = new Date(now).toISOString();
  return (Array.isArray(groups) ? groups : []).filter(g => g && Object.keys(g).length).map(g => {
    const text = firstOf(form, g, 'long') || firstOf(form, g, 'short') || '';
    const pageField = (form.fields || []).find(f => f.type === 'page');
    const prioField = (form.fields || []).find(f => f.type === 'priority');
    const files = (form.fields || []).filter(f => f.type === 'file').flatMap(f => (Array.isArray(g[f.id]) ? g[f.id] : [])).slice(0, FORM_CAPS.files);
    const title = oneLine(text, FORM_CAPS.requestTitle) || oneLine(form.title, FORM_CAPS.requestTitle) || 'A change';
    return {
      id: makeId('r'), title, page: pageField ? oneLine(g[pageField.id], FORM_CAPS.page) : '', priority: prioField && PRIORITIES.includes(g[prioField.id]) ? g[prioField.id] : 'normal',
      text: str(text, FORM_CAPS.long), files, status: 'new', question: '', answer: '', taskId: '', createdAt: at, updatedAt: at, askedAt: '', answeredAt: '', doneAt: '',
    };
  });
}
/** A request's task text, in Rob's list. */
export const requestTaskText = (req, business = '') => `${business ? `${business}: ` : ''}${req.page ? `${req.page}, ` : ''}${req.title}`.slice(0, 300);

/** What a request's status may become, and what each status needs: Need more info needs the question. */
export function requestPatch(req, { status, question } = {}, now = Date.now()) {
  if (!REQUEST_STATUSES.includes(status)) return null;
  const at = new Date(now).toISOString();
  const q = oneLine(question, FORM_CAPS.question);
  if (status === 'need_info' && !q) return null;
  return {
    ...req, status, updatedAt: at,
    ...(status === 'need_info' ? { question: q, askedAt: at, answer: '', answeredAt: '' } : {}),
    doneAt: status === 'done' ? (req.doneAt || at) : '',
  };
}
/** The client's reply to Need more info: back to Working on it. null when the request is not waiting on them. */
export function requestReply(req, text, now = Date.now()) {
  const a = str(text, FORM_CAPS.answer);
  if (!req || req.status !== 'need_info' || !a) return null;
  const at = new Date(now).toISOString();
  return { ...req, answer: a, answeredAt: at, status: 'working', updatedAt: at };
}
/** What the client may read of a request: no task id, no internal stamp. */
export const clientRequest = (r) => ({ id: r.id, title: r.title, page: r.page, priority: r.priority, text: r.text, files: r.files || [], status: r.status, question: r.status === 'need_info' ? r.question : '', answer: r.answer || '', createdAt: r.createdAt, updatedAt: r.updatedAt });

/* The eight templates. Each is a form before sanitizeForm (it fills ids). */
const q = (type, label, extra = {}) => ({ type, label, required: false, hint: '', ...extra });
export const FORM_TEMPLATES = [
  { id: 'website-change', title: 'Website change request', mode: 'change', usesRound: true, allowRepeat: true, intro: 'Tell me what to change on your site, one change at a time.', fields: [
    q('page', 'Which page?', { required: true }), q('long', 'What should change?', { required: true, hint: 'The more exact, the faster I can do it.' }), q('file', 'A screenshot or photo', { hint: 'Optional, it helps.' }), q('priority', 'How soon?') ] },
  { id: 'brand-intake', title: 'Brand intake', mode: 'collect', usesRound: false, allowRepeat: false, intro: 'A few things I need before I start on your brand.', fields: [
    q('short', 'Business name', { required: true, prefill: 'business' }), q('long', 'What do you do, in a few lines?', { required: true }), q('long', 'Your opening hours', { prefill: 'hours' }), q('long', 'Who are your best customers?'), q('color', 'A color you love', { prefill: 'colors' }), q('link', 'A brand you like the look of'), q('file', 'Your current logo, if you have one') ] },
  { id: 'content-request', title: 'Content or post request', mode: 'change', usesRound: false, allowRepeat: true, intro: 'Tell me what you want posted and when.', fields: [
    q('long', 'What is the post about?', { required: true }), q('date', 'When should it go up?'), q('file', 'Photos to use'), q('priority', 'How soon?') ] },
  { id: 'design-feedback', title: 'Feedback on a design', mode: 'change', usesRound: true, allowRepeat: true, intro: 'Tell me what to change on the design, one change at a time.', fields: [
    q('long', 'What should change?', { required: true }), q('file', 'Mark it up, if it helps'), q('priority', 'How important is it?') ] },
  { id: 'print-order', title: 'Print order', mode: 'collect', usesRound: false, allowRepeat: false, intro: 'What you need printed and where it goes.', fields: [
    q('choice', 'What do you need?', { required: true, options: ['Business cards', 'Flyers', 'Yard signs', 'Stickers', 'Something else'] }), q('short', 'How many?', { required: true }), q('short', 'Ship to', { prefill: 'contact' }), q('date', 'Needed by') ] },
  { id: 'files-needed', title: 'Photos and files needed', mode: 'collect', usesRound: false, allowRepeat: false, intro: 'The photos and files I need from you.', fields: [
    q('file', 'Photos of your work', { required: true }), q('file', 'Your logo files'), q('long', 'Anything I should know about them?') ] },
  { id: 'testimonials', title: 'Testimonials', mode: 'collect', usesRound: false, allowRepeat: true, intro: 'A few words from your customers, in their words.', fields: [
    q('short', 'Name or initials to show', { required: true }), q('long', 'What changed for you?', { required: true }), q('short', 'Which service?'),
    q('checks', 'Okay to post this on the website?', { required: true, options: ['Yes, okay to post'] }), q('choice', 'Star rating', { options: ['5 stars', '4 stars', '3 stars', '2 stars', '1 star'] }) ] },
  /* Portal asks job: the trucking business questions, four sections of three or four, every question optional. */
  { id: 'business-questions-trucking', title: 'Business questions', mode: 'collect', usesRound: false, allowRepeat: false, intro: 'A few questions about your business, so the site says it right. Skip any you are not sure of.', fields: [
    q('heading', 'The business'),
    q('short', 'Business name, exactly as it should show on the site', { hint: 'Spelled and capitalized the way you want it.', prefill: 'business' }), q('short', 'How long have you been running?', { hint: 'Since 2015, or 8 years.' }), q('short', 'USDOT and MC numbers (if you want them shown)', { hint: 'USDOT 1234567, MC 123456' }), q('short', 'Where do you run?', { hint: 'Local, regional, or the states you cover.' }),
    q('heading', 'What you haul'),
    q('long', 'What do you haul?', { hint: 'Dry van, flatbed, reefer, equipment, and anything you will not take.' }), q('short', 'How many trucks and trailers?', { hint: '3 trucks, 5 trailers' }),
    q('heading', 'Customers'),
    q('long', 'Who hires you?', { hint: 'Brokers, shippers, local businesses, and the kind of loads they send.' }), q('short', 'Phone and email for the site', { hint: 'The ones customers should use.', prefill: 'contact' }), q('short', 'Hours or dispatch times', { hint: 'Mon to Fri, 6 AM to 6 PM', prefill: 'hours' }),
    q('heading', 'The website'),
    q('short', 'Should customers be able to ask for a quote on the site?', { hint: 'Yes or no, and what you need to know to quote.' }), q('long', 'Are you hiring drivers? What do they need?', { hint: 'CDL class, years of experience, home time.' }), q('long', 'Any websites you like the look of?', { hint: 'Paste a link or two, and what you like about them.' }) ] },
];
export const formTemplateOf = (id) => FORM_TEMPLATES.find(t => t.id === id) || null;
/** A new form from a template (or blank): sanitized, with fresh ids. */
export function formFromTemplate(id) {
  const t = formTemplateOf(id);
  if (!t) return sanitizeForm({ title: 'Untitled form', mode: 'collect', fields: [] });
  return sanitizeForm({ ...t, fields: t.fields.map((f, i) => ({ ...f, id: `q${i + 1}` })) });
}

/** The answers Rob already has, for the fields that ask: { fieldId: value }. `facts` is { business, hours, colors, contact }. */
export function prefillFor(form, facts = {}) {
  const out = {};
  for (const f of (form?.fields || [])) {
    if (!f.prefill) continue;
    const v = facts[f.prefill];
    if (f.type === 'color') { if (HEX.test(String(v || ''))) out[f.id] = String(v).toLowerCase(); }
    else if (typeof v === 'string' && v.trim()) out[f.id] = oneLine(v, f.type === 'long' ? FORM_CAPS.long : FORM_CAPS.short);
  }
  return out;
}

/** "This uses round 2 of 2", or the extra round line when the rounds are used up. `price` comes from pricing.js, never typed. */
export function roundLine({ used = 0, max = 0, price = 0 } = {}) {
  const next = Number(used) + 1;
  if (!(Number(max) > 0)) return '';
  if (next <= Number(max)) return `This uses round ${next} of ${max}.`;
  return `Your included rounds are used. This one is an extra round, $${Number(price).toLocaleString('en-US')}.`;
}
/** The send button's words: "Send 3 changes to Rob". */
export const sendLabel = (form, n) => (form?.mode === 'change' ? `Send ${n} ${n === 1 ? 'change' : 'changes'} to Rob` : 'Send to Rob');
