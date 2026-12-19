/* The Responses page, its pure half (docs/PORTAL-ASKS-DECISIONS.md, C7 and C9). Rows come from GET forms?a=responses:
 *   { id, responseId, formId, title, kind, mode, bizId, business, who, whoName, status, answered, total, at, seenAt, answers }
 * status is sent (Sent), progress (a draft, In progress) or waiting (an ask with no answer, Waiting on them).
 *   responseViews     All, New (sent and not opened), Not sent yet (in progress or waiting), each with its count
 *   filterResponses   one view, the search (answers, title, business, case folded), Form, Business and Who (them, team)
 *   responseFilterGroups  the Filter sheet's three groups with their counts
 *   responsesCsv      one line per answer, RFC 4180 quoting, a formula guarded with a leading '
 *   responsePrompt    one response as markdown for Copy as prompt: never an id, a stamp or an em dash
 * No imports: every line is read by a script without a browser. */

const str = (v) => (v === undefined || v === null ? '' : String(v));
const noDash = (s) => str(s).replace(/\s*[\u2014\u2015]\s*/g, ', ').replace(/ \u2013 /g, ', ');
const oneLine = (s) => noDash(s).replace(/\s+/g, ' ').trim();
/* An answer keeps its own line breaks (a long answer reads as she wrote it); spaces inside a line fold to one. */
const keepLines = (s) => noDash(s).replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
const fold = (s) => str(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const list = (v) => (Array.isArray(v) ? v.filter(Boolean).map(String) : v ? [String(v)] : []);
const ms = (v) => Date.parse(v || '') || 0;

export const RESPONSE_VIEWS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'notsent', label: 'Not sent yet' },
];
export const RESPONSE_VIEW_IDS = RESPONSE_VIEWS.map(v => v.id);
export const STATUS_TONE = { sent: 'booked', progress: 'progress', waiting: 'callback' };

export const isUnseen = (r) => r?.status === 'sent' && !r.seenAt;
export const isNotSent = (r) => r?.status === 'progress' || r?.status === 'waiting';
/** An ask waiting on them has no response yet: its id is 'ask-<formId>', and it is never marked seen. */
export const isWaitingAsk = (r) => /^ask-/.test(str(r?.id));

/** Sent, In progress or Waiting on them. */
export function statusWord(r) {
  if (r?.status === 'progress') return 'In progress';
  if (r?.status === 'waiting') return 'Waiting on them';
  return 'Sent';
}

/** "5 of 12 answered" ('' when the form has no question). */
export function answerLine(r) {
  const total = Math.max(0, Number(r?.total) || 0);
  if (!total) return '';
  const answered = Math.min(total, Math.max(0, Number(r?.answered) || 0));
  return `${answered} of ${total} answered`;
}

/** Who sent it: the client's first name (They when none), or a team member's name with (team). */
export function whoLabel(r) {
  const name = oneLine(r?.whoName);
  if (r?.who === 'team') return `${name || 'Someone'} (team)`;
  return name || 'They';
}

/** The three views with their counts. */
export function responseViews(rows = []) {
  const all = Array.isArray(rows) ? rows : [];
  const n = { all: all.length, new: all.filter(isUnseen).length, notsent: all.filter(isNotSent).length };
  return RESPONSE_VIEWS.map(v => ({ ...v, count: n[v.id] }));
}

const valueText = (v) => {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.map(valueText).filter(Boolean).join(', ');
  if (typeof v === 'object') return Object.values(v).map(valueText).filter(Boolean).join(', ');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return keepLines(v);
};
export const answerText = (a) => valueText(a?.value);
const answersOf = (r) => (Array.isArray(r?.answers) ? r.answers : []);

/** Newest first, then the view, the search, and the Filter sheet's choices (each an id or a list of ids; empty is everything). */
export function filterResponses(rows = [], { view = 'all', q = '', form = [], biz = [], who = [] } = {}) {
  const forms = list(form); const bizs = list(biz); const whos = list(who);
  const needle = fold(q).trim();
  return (Array.isArray(rows) ? rows : [])
    .filter(r => {
      if (view === 'new' && !isUnseen(r)) return false;
      if (view === 'notsent' && !isNotSent(r)) return false;
      if (forms.length && !forms.includes(str(r.formId))) return false;
      if (bizs.length && !bizs.includes(str(r.bizId))) return false;
      if (whos.length && !whos.includes(r.who === 'team' ? 'team' : 'them')) return false;
      if (!needle) return true;
      const hay = [r.title, r.business, ...answersOf(r).map(answerText)].map(fold).join('\n');
      return hay.includes(needle);
    })
    .sort((a, b) => ms(b.at) - ms(a.at));
}

/** The Filter sheet: Form, Business (only with two or more) and Who, each option with its count over the rows given. */
export function responseFilterGroups(rows = [], { forms = [], businesses = [] } = {}) {
  const all = Array.isArray(rows) ? rows : [];
  const count = (pred) => all.filter(pred).length;
  const formOpts = (Array.isArray(forms) && forms.length ? forms : [...new Map(all.map(r => [str(r.formId), { id: r.formId, title: r.title }])).values()])
    .map(f => ({ id: str(f.id), label: oneLine(f.title) || 'Untitled form', count: count(r => str(r.formId) === str(f.id)) }))
    .filter(o => o.id && o.count > 0);
  const bizOpts = (Array.isArray(businesses) && businesses.length ? businesses : [...new Map(all.map(r => [str(r.bizId), { id: r.bizId, name: r.business }])).values()])
    .map(b => ({ id: str(b.id), label: oneLine(b.name) || 'A business', count: count(r => str(r.bizId) === str(b.id)) }))
    .filter(o => o.id);
  const groups = [];
  if (formOpts.length) groups.push({ id: 'form', label: 'Form', options: formOpts });
  if (bizOpts.length > 1) groups.push({ id: 'biz', label: 'Business', options: bizOpts });
  groups.push({ id: 'who', label: 'Who', options: [
    { id: 'them', label: 'Them', count: count(r => r.who !== 'team') },
    { id: 'team', label: 'Team', count: count(r => r.who === 'team') },
  ] });
  return groups;
}

/* CSV: RFC 4180 (every field quoted when it holds a quote, a comma or a line break; a quote doubled; CRLF between lines), and a
   value a spreadsheet would run as a formula (= + - @, a tab or a carriage return first) gets a leading ' so it stays text. */
export function csvCell(v) {
  let s = str(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const CSV_HEADER = ['Form', 'Business', 'Who', 'Status', 'Date', 'Question', 'Answer'];

/** The header, then one line per answer (a row with no answer yet is one line with the question and answer empty). */
export function responsesCsv(rows = []) {
  const lines = [CSV_HEADER];
  for (const r of Array.isArray(rows) ? rows : []) {
    const head = [oneLine(r.title), oneLine(r.business), whoLabel(r), statusWord(r), str(r.at)];
    const answers = answersOf(r).filter(a => answerText(a));
    if (!answers.length) { lines.push([...head, '', '']); continue; }
    for (const a of answers) lines.push([...head, oneLine(a.label), answerText(a)]);
  }
  return lines.map(l => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** The answers in field order, a repeat group's answers under "Group n" from the second group on. */
export function answerGroups(r) {
  const groups = new Map();
  for (const a of answersOf(r)) {
    const g = Math.max(0, Number(a?.group) || 0);
    if (!answerText(a)) continue;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(a);
  }
  return [...groups.entries()].sort((x, y) => x[0] - y[0]).map(([g, answers]) => ({ group: g, label: groups.size > 1 ? `Group ${g + 1}` : '', answers }));
}

/** One response as markdown: a heading with the form and the business, who sent it and the status, then each question and
 *  answer. '' when nothing is answered yet. */
export function responsePrompt(r) {
  const groups = answerGroups(r);
  if (!groups.length) return '';
  const business = oneLine(r?.business);
  const out = [`# ${oneLine(r?.title) || 'Answers'}${business ? ` for ${business}` : ''}`, '', `From ${whoLabel(r)}. ${statusWord(r)}.`];
  for (const g of groups) {
    if (g.label) out.push('', `## ${g.label}`);
    out.push('');
    for (const a of g.answers) out.push(`- ${oneLine(a.label) || 'Question'}: ${oneLine(answerText(a))}`);
  }
  return out.join('\n');
}

/** A safe file name for the CSV: the business and the day, letters, digits and hyphens only. */
export function csvFileName(business = '', now = new Date()) {
  const slug = fold(business).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'client';
  const d = now instanceof Date && !Number.isNaN(now.getTime()) ? now.toISOString().slice(0, 10) : '';
  return `responses-${slug}${d ? `-${d}` : ''}.csv`;
}

/** The pill on a task the client added ("From Maria", else "From them"): the record's askFor, else its contact's first word. */
export function clientFromLabel(lead) {
  const first = oneLine(lead?.askFor).split(/[\s,]+/)[0] || oneLine(lead?.contactName).split(/[\s,]+/)[0] || '';
  return first ? `From ${first}` : 'From them';
}
