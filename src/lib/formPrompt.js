import { safeHref } from './safeUrl.js';
import { isOpenRequest, sortRequests, priorityLabel, requestTitleOf } from './formRequests.js';

/* Custom forms, Copy as prompt (docs/FORMS-CONTRACT.md): a client's open requests as markdown Rob pastes into a Claude Code
 * prompt, built the way docPlainText builds a doc's markdown. Per client: a heading with the business, the site (the record's
 * website, through safeHref, http and https only), then each open request, most urgent first: its title, the page, the
 * priority, what they wrote, the files (each through safeHref) and Rob's question with their answer. Never a task id, a
 * response id, a stamp or a status code, and never an em dash (one in the client's own words turns into a comma).
 * scripts/form-prompt-test.mjs checks the exact text. */

const noDash = (s) => String(s ?? '').replace(/\s*[\u2014\u2015]\s*/g, ', ').replace(/ \u2013 /g, ', ');
const clean = (s) => noDash(s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const oneLine = (s) => clean(s).replace(/\s+/g, ' ');
const webHref = (v) => { const h = safeHref(v); return /^https?:\/\//i.test(h) ? h : ''; };

/** The site a record points at: links.website, else socials.website; '' when neither is a safe http(s) link. */
export const siteOf = (lead) => webHref(lead?.links?.website) || webHref(lead?.socials?.website);

/** One client's block: { business, website, requests, firstName }. '' when nothing is open. */
export function clientPrompt({ business = '', website = '', firstName = '', requests = [] } = {}) {
  const open = sortRequests((requests || []).filter(isOpenRequest));
  if (!open.length) return '';
  const name = oneLine(business) || 'The client';
  const who = oneLine(firstName) || 'They';
  const out = [`# ${name}: open requests`, ''];
  const site = webHref(website);
  out.push(site ? `Site: ${site}` : 'Site: not on the record', '');
  out.push(`${open.length} open ${open.length === 1 ? 'request' : 'requests'}, the most urgent first.`);
  open.forEach((r, i) => {
    out.push('', `## ${i + 1}. ${oneLine(requestTitleOf(r))}`, '');
    if (oneLine(r.page)) out.push(`- Page: ${oneLine(r.page)}`);
    out.push(`- Priority: ${priorityLabel(r)}`);
    const text = clean(r.text);
    if (text) out.push('', text);
    const files = (Array.isArray(r.files) ? r.files : []).map(safeHref).filter(Boolean);
    if (files.length) out.push('', 'Files:', ...files.map(f => `- ${f}`));
    const q = oneLine(r.question);
    if (q) {
      out.push('', `Rob asked: ${q}`);
      const a = clean(r.answer);
      out.push(a ? `${who} answered: ${a}` : `${who} has not answered yet.`);
    }
  });
  return out.join('\n');
}

/** Every client's open requests, one block each (the order given), a rule between. '' when nothing is open anywhere. */
export function requestsPrompt(groups = []) {
  return (groups || []).map(clientPrompt).filter(Boolean).join('\n\n---\n\n');
}

/** Rows from formsApi.requests grouped by client for requestsPrompt, each with the record's site when the lead is loaded.
 *  Clients in the order their most urgent open request sorts. */
export function promptGroups(rows = [], leads = []) {
  const byLead = new Map((leads || []).map(l => [String(l._id), l]));
  const groups = new Map();
  for (const r of sortRequests((rows || []).filter(isOpenRequest))) {
    const id = String(r.leadId || '');
    if (!groups.has(id)) { const l = byLead.get(id); groups.set(id, { business: r.business || l?.business || '', firstName: r.firstName || '', website: siteOf(l), requests: [] }); }
    groups.get(id).requests.push(r);
  }
  return [...groups.values()];
}
