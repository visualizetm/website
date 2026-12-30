/* The client portal, the CRM side (client portal, prompt 1). Pure helpers
 * over lead.portal: the link, the patches the Portal card and its sheet
 * send, the message in my voice, and the status line the workspace reads.
 * The token is minted by the server (api/_routes/call-leads.js) when
 * `portal` is first sent and on { regenerate: true }; nothing here invents
 * one. The registry (src/shared/portalModules.js) is the module list. */
import { PORTAL_MODULES, PORTAL_TEMPLATES, portalStateOf, portalUrl as sharedPortalUrl, DOCUMENT_KIND_IDS, portalCards } from '../shared/portalModules.js';
import { portalSendLink } from '../shared/plannerLinks.js';

export const portalOf = (lead) => lead?.portal || null;
export const portalUrl = (lead) => sharedPortalUrl(lead);
export const hasPortal = (lead) => !!portalOf(lead)?.token;
/** The client a linked business signs in with (portal.homeId), off the records the CRM holds; null for everyone else, or when that record is gone. */
export const portalHomeOf = (lead, leads) => { const id = String(portalOf(lead)?.homeId || ''); return id ? (Array.isArray(leads) ? leads : []).find(l => l && !l.deleted && String(l._id) === id) || null : null; };
/** The link the portal sheet shows and its text carries: a client's own setup link; for a linked business its page in its home's app, never
 *  a token of its own, and '' when that client has no link (portalSendLink, the rule the emails read too). */
export const portalLinkOf = (lead, home = null) => (portalOf(lead)?.homeId ? portalSendLink(lead, home).url : portalUrl(lead));
/** The patch that asks the server for a link (first time) or a fresh one (regenerate). */
export const generatePortalPatch = (lead, regenerate = false) => ({ portal: { regenerate: !!regenerate } });
/** The patch that stamps the link as sent. */
export const portalSentPatch = (lead, now = Date.now(), via = '') => ({ portal: { sentAt: new Date(now).toISOString(), sentVia: via } });
/** One module's state; home has no control. */
export const modulePatch = (id, state) => ({ portal: { modules: { [id]: state } } });
/** A template sets every module to its defaults on the server. */
export const templatePatch = (id) => ({ portal: { template: id } });
/** Four digits set the PIN (hashed on the server), '' clears it. */
export const pinPatch = (pin) => ({ portal: { pin: /^\d{4}$/.test(String(pin)) ? String(pin) : '' } });
export const hoursPatch = (hours) => ({ portal: { hours: String(hours || '').trim() } });
export const documentsPatch = (documents) => ({ portal: { documents } });
export const documentsOf = (lead) => (Array.isArray(portalOf(lead)?.documents) ? portalOf(lead).documents : []);
export const newDocument = (label, url, kind = 'link', now = Date.now()) => ({ id: `d${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, label: String(label || '').trim(), url: String(url || '').trim(), kind: DOCUMENT_KIND_IDS.includes(kind) ? kind : 'link', addedAt: new Date(now).toISOString() });
/* Approvals (prompt 3): Rob's list on the client; the client's answers come only through the public door. */
export const approvalsPatch = (approvals) => ({ portal: { approvals } });
export const approvalsOf = (lead) => (Array.isArray(portalOf(lead)?.approvals) ? portalOf(lead).approvals : []);
export const newApproval = (label, url = '', now = Date.now(), back = '') => ({ id: `a${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, label: String(label || '').trim().slice(0, 120), url: String(url || '').trim().slice(0, 600), back: String(back || '').trim().slice(0, 600), status: 'pending', note: '', requestedAt: new Date(now).toISOString(), respondedAt: '' });
/** Resend: the item is pending again with a fresh requestedAt, its old answer kept nowhere. */
export const resendApproval = (a, now = Date.now()) => ({ ...a, status: 'pending', note: '', requestedAt: new Date(now).toISOString(), respondedAt: '' });
export const DOCUMENT_KINDS = [['doc', 'Doc'], ['sheet', 'Sheet'], ['pdf', 'PDF'], ['drive', 'Drive folder'], ['link', 'Link']];
export const PORTAL_TEMPLATE_OPTIONS = [['brand', 'Brand'], ['website', 'Website'], ['retainer', 'Retainer']];
export const PORTAL_STATE_OPTIONS = [['off', 'Off'], ['on', 'On'], ['auto', 'Auto']];
/** The modules with a control, in order, each with its state for this client. */
export const moduleRows = (lead) => PORTAL_MODULES.filter(m => !m.fixed).sort((a, b) => a.order - b.order).map(m => ({ id: m.id, title: m.title, auto: m.auto, sensitive: !!m.sensitive, state: portalStateOf(lead, m.id) }));
export const templateHasModule = (template, id) => !!PORTAL_TEMPLATES[template]?.[id];
/** What each card is, in a sentence about the portal (prompt 3). */
export const PORTAL_PHRASES = { needs_you: 'what I need from you', pay: 'your invoice', plan: 'your payment plan', approvals: 'things to approve', concepts: 'the concepts', planner: 'your posts', progress: 'where your project is', revisions: 'your revision rounds', meetings: 'your next call', site_changes: 'a way to ask for site changes', files: 'your files', reorder: 'a way to order more print', brand_kit: 'your brand kit', review: 'a way to tell me how I did', their_reviews: 'your reviews', referral: 'a link to pass on', showcase: 'your showcase', retainer: 'your retainer', documents: 'your documents', notifications: 'a switch for pings', book: 'a quick way to book a call', contact: 'a quick way to reach me' };
/** One short sentence from the cards that render right now: "Your portal has your files, your posts and a quick way to book a call." */
export function portalSummary(cards) {
  const parts = (Array.isArray(cards) ? cards : []).map(c => PORTAL_PHRASES[c?.id]).filter(Boolean);
  if (!parts.length) return '';
  const shown = parts.slice(0, 5); const rest = parts.length - shown.length;
  const list = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
  return `Your portal has ${list}${rest > 0 ? `, and ${rest} more` : ''}.`;
}
/** The cards the client would see right now, from what the CRM holds (no Calendly here: the next call is left unsaid). */
export const portalCardsNow = (lead, { projects = [], posts = [], sets = [], orders = [], profile = null, meetingLink = '' } = {}, now = Date.now()) => {
  const d = new Date(now); const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return portalCards(lead, projects, { profile: profile || {}, meetingLink }, { unlocked: true, ctx: { posts, sets, orders, todayKey, meeting: null } });
};
/** The message in my voice, the link included, naming what is in the portal right now when the cards are known. */
export function portalMessage(lead, cards = null, url = portalUrl(lead)) {
  const who = String(lead?.askFor || '').trim().split(/[\s,]+/)[0];
  const summary = cards ? portalSummary(cards) : '';
  return `Hey${who ? ` ${who}` : ''}! Here's your page with me${summary ? `. ${summary}` : ': everything about your work in one place, and the quickest way to reach me.'} Save it to your home screen and it's always a tap away: ${url}`;
}
/** The workspace card's status: the link, the views, the last open, the PIN, the documents and how many modules are off. */
export function portalStatus(lead) {
  const p = portalOf(lead) || {};
  const rows = moduleRows(lead);
  return {
    on: !!p.token, views: Number(p.views) || 0, lastViewedAt: p.lastViewedAt || '', sentAt: p.sentAt || '', pinned: !!p.pin,
    template: p.template || '', documents: documentsOf(lead).length, off: rows.filter(r => r.state === 'off').length, modules: rows.length,
  };
}

/* Prompt 4 polish: the home is empty when nothing but the always offered cards (home, contact, book, notifications) rendered;
 * the page then shows one card, Nothing needs you right now, with the contact buttons, and nothing else. */
export const ALWAYS_OFFERED = ['home', 'contact', 'book', 'notifications'];
export const homeIsEmpty = (cards) => !(Array.isArray(cards) ? cards : []).some(c => c && c.id && !ALWAYS_OFFERED.includes(c.id));

/* The activity ring buffer (portal.activity, the last fifty events, written only by the public door): views and taps per
 * card, no PII. Last 7 days on the CRM's Portal card. */
export const ACTIVITY_DAYS = 7;
export function activityLast7(lead, now = Date.now()) {
  const since = now - ACTIVITY_DAYS * 864e5;
  const events = (Array.isArray(lead?.portal?.activity) ? lead.portal.activity : []).filter(e => e && Date.parse(e.at || '') >= since);
  const views = events.filter(e => e.t === 'view').length;
  const taps = events.filter(e => e.t === 'tap');
  const byCard = {};
  for (const t of taps) byCard[t.card] = (byCard[t.card] || 0) + 1;
  const top = Object.entries(byCard).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([card, n]) => ({ card, n }));
  return { views, taps: taps.length, top };
}
export function activityLine(lead, now = Date.now()) {
  const a = activityLast7(lead, now);
  if (!a.views && !a.taps) return 'Last 7 days: nothing yet.';
  const name = (id) => PORTAL_MODULES.find(m => m.id === id)?.title || id;
  const tops = a.top.length ? ` (${a.top.map(t => `${name(t.card)} ${t.n}`).join(', ')})` : '';
  return `Last 7 days: ${a.views} view${a.views === 1 ? '' : 's'}, ${a.taps} tap${a.taps === 1 ? '' : 's'}${tops}.`;
}

/* Portal revamp, the client's asks through the app. A call request is portal.callRequest { start, at, taskId }, written only by
 * the door; it counts while its start is still ahead. Book it (the record's Portal card) is the lead PATCH with the meeting, the
 * slot check and clearRequest, plus the "Confirm call" task done, in one write; Not this time is clearRequest and the task done.
 * Neither invites anyone: the invite stays the Invite sheet's. Messages are portal.messages, shown newest first. */
export function callRequestOf(lead, now = Date.now()) {
  const r = portalOf(lead)?.callRequest;
  const t = Date.parse(r?.start || '');
  return r && Number.isFinite(t) && t > now ? { start: new Date(t).toISOString(), at: String(r.at || ''), taskId: String(r.taskId || '') } : null;
}
export const clearRequestPatch = () => ({ portal: { clearRequest: true } });
export function portalMessagesOf(lead, max = 3) {
  const all = Array.isArray(portalOf(lead)?.messages) ? portalOf(lead).messages : [];
  return all.filter(m => m && String(m.text || '').trim()).slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, max).map(m => ({ id: String(m.id || m.at), text: String(m.text), at: String(m.at || '') }));
}
export const portalMessageCount = (lead) => (Array.isArray(portalOf(lead)?.messages) ? portalOf(lead).messages.filter(m => m && String(m.text || '').trim()).length : 0);
