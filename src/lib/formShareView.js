/* Forms shared by link, Rob's side (portal fixes, M4; docs/FORMS-CONTRACT.md, "Shared by link"). Pure, so
 * scripts/form-share-ui-lib-test.mjs reads every line without a browser.
 *   consentField / consentOf   the same rule as api/_lib/formShare.js: a required Checkboxes question with one box
 *   fromOf                     the From pill: the client's own answer, or Link · the name the sender gave
 *   newCountOf                 link answers Rob has not marked seen
 *   answersPrompt              Copy as prompt for a collect form: only the answers with consent, never a stamp or an id
 * No em dash in anything this builds (one in an answer turns into a comma). */

const noDash = (s) => String(s ?? '').replace(/\s*[\u2014\u2015]\s*/g, ', ').replace(/ \u2013 /g, ', ');
const oneLine = (s) => noDash(s).replace(/\s+/g, ' ').trim();

export const consentField = (form) => (Array.isArray(form?.fields) ? form.fields : []).find(f => f && f.type === 'checks' && f.required && Array.isArray(f.options) && f.options.length === 1) || null;
export const canShare = (form) => !!form && form.mode === 'collect' && form.status !== 'closed' && !!consentField(form);
export function consentOf(form, group) {
  const f = consentField(form);
  return !!(f && group && Array.isArray(group[f.id]) && group[f.id].includes(f.options[0]));
}
/** A response's consent: the stored flag on a link answer, else read from its first group. */
export const responseConsent = (form, r) => (r?.via === 'link' ? r.consent === true : consentOf(form, Array.isArray(r?.answers) ? r.answers[0] : null));

/** { label, tone, link } for the From pill: the client's first name (or They) for her own answer, Link · sender for a link one. */
export function fromOf(r, first = '') {
  if (r?.via === 'link') return { label: `Link · ${oneLine(r.senderName) || 'Someone'}`, tone: 'new', link: true };
  return { label: oneLine(first) || 'They', tone: 'neutral', link: false };
}
export const isNew = (r) => r?.via === 'link' && !r.seenAt;
export const newCountOf = (responses) => (Array.isArray(responses) ? responses : []).filter(isNew).length;

const valueText = (f, v) => {
  if (v === undefined || v === null || v === '') return '';
  if (Array.isArray(v)) return v.map(oneLine).filter(Boolean).join(', ');
  return oneLine(v);
};

/** Markdown of the consented answers, newest first as given: a heading per answer with who it came from, each question's answer.
 *  The consent question and an upload are left out; '' when nothing has consent. */
export function answersPrompt(form, responses, { business = '', first = '' } = {}) {
  const cf = consentField(form);
  const fields = (Array.isArray(form?.fields) ? form.fields : []).filter(f => f && f.type !== 'file' && f.id !== cf?.id);
  const rows = (Array.isArray(responses) ? responses : []).filter(r => responseConsent(form, r));
  if (!rows.length) return '';
  const out = [`# ${oneLine(form?.title) || 'Answers'}${business ? ` for ${oneLine(business)}` : ''}`, '', `${rows.length} ${rows.length === 1 ? 'answer' : 'answers'}, each okay to post.`];
  rows.forEach((r, i) => {
    const who = r.via === 'link' ? `${oneLine(r.senderName) || 'Someone'}, from a shared link` : `${oneLine(first) || 'The client'}`;
    out.push('', `## ${i + 1}. From ${who}`);
    const g = Array.isArray(r.answers) ? r.answers[0] || {} : {};
    fields.forEach(f => { const t = valueText(f, g[f.id]); if (t) out.push(`- ${oneLine(f.label)}: ${t}`); });
  });
  return out.join('\n');
}
