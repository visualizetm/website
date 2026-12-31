#!/usr/bin/env node
/* Proof that each portal guard is what stops the bad request (client portal, prompt 1). For every guard: copy api/
 * to a temp tree, cut that one guard out of the real source, run the same checks (scripts/portal-lib.mjs) and
 * require that the guard's own check FAILS. A cut that finds nothing to remove is itself a failure.
 *   node scripts/portal-guard-proof.mjs */
import fs from 'fs';
import path from 'path';
import { runPortal, repoRoot } from './portal-lib.mjs';

const CL = '_routes/call-leads.js';
const SB = 'submissions.js';
const CP = '_lib/clientPush.js';
const NT = '_lib/notify.js';
const PJ = '_routes/projects.js';
const CR = '_routes/cron-reminders.js';
const PP = '_routes/portal-public.js';
const PM = '_lib/portalModules.js';
const ST = '_routes/settings.js';
const CA = '_lib/calendly.js';
const CS = '_lib/clientSession.js'; // the client app's session (client app job): the cookie that unlocks now
const RP = '_routes/review-public.js'; // the review link's door: the app's review action runs its submitReview (portal revamp)
const CD = '_lib/clientDevices.js'; // the device toggle, shared by the portal and the planner (Planner v2)
const MT = '_lib/meetings.js'; // the next meeting rule (portal fixes, M1)
const PA = '_lib/portalAccount.js'; // what needs them in one business, and the account (portal builder, portal next)
const LW = '_lib/listWrite.js'; // every write of a record's lists from a client's door
const PN = '_lib/portalNeeds.js'; // the one order of what needs them (portal next)
const CUTS = {
  mint: [[CL, "token: !mint ? had.token : randomBytes(18).toString('base64url'),", "token: !mint ? had.token : randomBytes(6).toString('base64url'),"]],
  'carry-forward': [
    [CL, "    portal: b.portal && typeof b.portal === 'object' ? {\n      regenerate: b.portal.regenerate === true,", "    portal: b.portal && typeof b.portal === 'object' ? {\n      ...b.portal,\n      regenerate: b.portal.regenerate === true,"],
    [CL, "        views: Number(had.views) || 0,", "        views: Number(asked.views ?? had.views) || 0,"],
  ],
  regenerate: [[CL, "      const mint = asked.regenerate || !had.token;", "      const mint = !had.token;"]],
  'token-dead': [[CL, "      const mint = asked.regenerate || !had.token;", "      const mint = !had.token;"]],
  /* The client app: the portal finds the client by the session; with none it must answer the 401, never read some client. */
  'token-required': [[PP, "  if (!lead) return { signIn: true };\n  return tokenStr(lead.portal?.token) && lead.deleted !== true ? lead : null;", "  if (!lead) return db.collection('call_leads').findOne({ 'portal.token': { $exists: true }, deleted: { $ne: true } }, { projection: PROJECTION });\n  return tokenStr(lead.portal?.token) && lead.deleted !== true ? lead : null;"]],
  'deleted-404': [[PP, "  return tokenStr(lead.portal?.token) && lead.deleted !== true ? lead : null;", "  return tokenStr(lead.portal?.token) ? lead : null;"]],
  'get-whitelist': [[PP, "    return { client: portalClient(lead), cards:", "    return { client: { ...portalClient(lead), phone: lead.phone || '' }, lead, cards:"], [PP, "const PROJECTION = { business: 1,", "const PROJECTION = { phone: 1, business: 1,"]],
  'card-fields': [[PM, "export const cardOf = (m, data) => { const out = { id: m.id, title: m.title, sensitive: !!m.sensitive }; for (const k of m.fields) if (data && data[k] !== undefined) out[k] = data[k]; return out; };", "export const cardOf = (m, data) => ({ id: m.id, title: m.title, sensitive: !!m.sensitive, ...data });"]],
  'view-count': [[PP, "'portal.views': (Number(lead.portal?.views) || 0) + 1,", "'portal.views': Number(lead.portal?.views) || 0,"]],
  'view-debounce': [[PP, "    if (!st.exceeded) {", "    if (true) { // cut"]],
  'auto-empty': [[PM, "    if (!data) continue;", "    if (!data) data = {};"]],
  'home-status': [[PM, "      return { status: p ? `${str(p.name, 80) || 'Your project'}: ${STAGE_LABELS[p.stage] || 'In progress'}` : 'All set', delivered:", "      return { status: 'All set', delivered:"]],
  'state-off': [[PM, "    if (portalStateOf(client, m.id, m) === 'off') continue;", "    if (portalStateOf(client, m.id, m) === 'never') continue;"]],
  'state-on-empty': [[PM, "    if (!data) continue;", "    if (!data && portalStateOf(client, m.id, m) !== 'on') continue; data = data || {};"]],
  'modules-merge': [[CL, "        modules: { ...(had.modules && typeof had.modules === 'object' ? had.modules : {}), ...(asked.modules || {}) },", "        modules: { ...(asked.modules || {}) },"]],
  'modules-whitelist': [[CL, "Object.entries(b.portal.modules).filter(([k, v]) => PORTAL_MODULE_IDS.includes(k) && k !== 'home' && PORTAL_STATE_IDS.includes(v))", "Object.entries(b.portal.modules)"]],
  template: [[CL, "      if (asked.template && PORTAL_TEMPLATES[asked.template]) allowed.portal.modules = { ...PORTAL_TEMPLATES[asked.template], ...(asked.modules || {}) };\n", ""]],
  documents: [[CL, "      documents: asked.documents !== undefined ? asked.documents : (Array.isArray(had.documents) ? had.documents : []),", "      documents: Array.isArray(had.documents) ? had.documents : [],"]],
  'documents-safe': [[CL, "url: link(d?.url, 600), kind: DOCUMENT_KIND_IDS.includes(d?.kind) ? d.kind : 'link'", "url: str(d?.url, 600), kind: str(d?.kind, 20) || 'link'"]],
  'documents-cap': [[CL, "b.portal.documents.slice(0, 50)", "b.portal.documents.slice(0, 500)"]],
  'pin-hash': [[CL, "(asked.pin ? hashPin(asked.pin) : '')", "(asked.pin ? asked.pin : '')"], [PP, "const a = Buffer.from(/^\\d{4}$/.test(pin) ? hashPin(pin) : 'x');", "const a = Buffer.from(/^\\d{4}$/.test(pin) ? pin : 'x');"]],
  'pin-shape': [[CL, "pin: b.portal.pin !== undefined ? (/^\\d{4}$/.test(String(b.portal.pin)) ? String(b.portal.pin) : '') : undefined,", "pin: b.portal.pin !== undefined ? String(b.portal.pin) : undefined,"]],
  'pin-check': [[PP, "  if (a.length !== want.length || !timingSafeEqual(a, want)) { await rateHit(db, key, st.hits); return res.status(401).json({ error: 'That PIN is not it.' }); }\n", ""]],
  'pin-limit': [[PP, "  if (st.exceeded) { res.setHeader('Retry-After', String(st.retryAfter)); return res.status(429).json({ error: 'That is a few tries. Give it fifteen minutes.' }); }\n", ""]],
  'pin-gate': [[PM, "card: m.sensitive && !unlocked ? { id: m.id, title: m.title, sensitive: true, locked: true } : cardOf(m, data)", "card: cardOf(m, data)"]],
  /* The client app: the session is what unlocks now, so its signature check is the guard (api/_lib/clientSession.js). */
  'unlock-verify': [[CS, "  return a.length === b.length && crypto.timingSafeEqual(a, b) ? { leadId, version: versionOf(version) } : null;", "  return { leadId, version: versionOf(version) };"]],
  'session-unlocks': [[PP, "    const unlocked = true; // a signed in session counts as unlocked", "    const unlocked = !lead.portal?.pin; // a signed in session counts as unlocked"]],
  'unlock-days': [[PP, "const UNLOCK_DAYS = 30;", "const UNLOCK_DAYS = 3;"]],
  'pay-hide': [[PM, "      const hit = oldestOpenInvoice(client, projects);\n      if (!hit) return null;", "      const hit = oldestOpenInvoice(client, projects) || { line: { label: 'Invoice', amount: 0 }, project: {} };"]],
  'pay-methods': [[PM, "  if (cashtag(pm.cashapp)) out.push(", "  if (true) out.push("], [PM, "  if (str(pm.zelle, 120)) out.push(", "  if (true) out.push("]],
  'pay-link-invoice': [[PM, "  if (/^https:\\/\\//i.test(String(payUrl || ''))) out.push(", "  if (false) out.push("]],
  'pay-links': [[PM, "const amt = Math.round(Number(amount) * 100) / 100;", "const amt = 0;"]],
  'pay-oldest': [[PM, "  found.sort((a, b) => (dateOf(a.line.dueAt) || '9999').localeCompare(dateOf(b.line.dueAt) || '9999') || String(a.line.sentAt).localeCompare(String(b.line.sentAt)));\n", ""]],
  'pay-sent-only': [[PM, "    for (const l of openLines(p, now)) if (l.sentAt) found.push({ line: l, project: p });", "    for (const l of openLines(p, now)) found.push({ line: l, project: p });"]],
  'pay-no-retainer': [[PM, "    if (p.kind === 'retainer') continue;\n    for (const l of openLines(p, now))", "    for (const l of openLines(p, now))"]],
  'pay-schedule': [[PM, "      if (next?.sentAt) line = next;", ""]],
  'pay-unsent': [[PM, "      if (next?.sentAt) line = next;", "      if (next) line = next;"]],
  'plan-next': [[PM, "const paid = lines.filter(l => isPaid(l)).length; const next = lines.find(l => !isPaid(l)); if (!next) continue;", "const paid = lines.filter(l => isPaid(l)).length; const next = lines.find(l => !isPaid(l)) || lines[0];"]],
  'retainer-offer': [[PM, "  return retainerOf(web && brand ? 'growth' : web ? 'site-care' : 'content-kit');", "  return retainerOf('site-care');"]],
  'retainer-link-empty': [[PM, "      if (!/^https:\\/\\//i.test(url)) return null;\n", ""]],
  'retainer-active': [[PM, "export const activeRetainer = (client) => { const r = client?.retainer; if (!r || r.status !== 'active') return null;", "export const activeRetainer = (client) => { const r = client?.retainer; if (!r) return null;"]],
  'paid-once': [[PM, "  return latest && latest > since ? latest : '';", "  return latest;"]],
  'progress-line': [[PM, "    case 'design': return \"I'm building your first concepts\";\n", ""], [PM, "    case 'revisions': return `Round ${revisionsUsed(p)} of ${revisionsMax(p)}`;\n", ""]],
  'revisions-stage': [[PM, "      if (!p || p.stage !== 'revisions') return null;", "      if (!p) return null;"]],
  'revisions-last': [[PM, "const last = max > 0 && used === max - 1;", "const last = max > 0 && used === max;"]],
  'client-field': [['_lib/taskRules.js', "      client: !!it?.client, url:", "      client: false, url:"]],
  'needs-client': [[PM, "forEach(it => { if (it && it.client && !it.done && ", "forEach(it => { if (it && !it.done && "]],
  'needs-open': [[PM, "forEach(it => { if (it && it.client && !it.done && ", "forEach(it => { if (it && it.client && "]],
  'needs-order': [[PM, "    id: 'needs_you', title: 'Needs you', order: 10,", "    id: 'needs_you', title: 'Needs you', order: 65,"]],
  'files-gate': [[PM, "          row.items.push(unlocked ? { label: str(d.label, 120), url: /^https?:\\/\\//i.test(String(d.link || '')) ? str(d.link, 400) : '' } : { label: str(d.label, 120) });", "          row.items.push({ label: str(d.label, 120), url: /^https?:\\/\\//i.test(String(d.link || '')) ? str(d.link, 400) : '' });"], [PM, "        if (!drive && unlocked && /^https?:", "        if (!drive && /^https?:"], [PM, "export const paidInFull = (p, now = Date.now()) => { const lines = invoicesOf(p); if (lines.some(l => !isPaid(l, now))) return false; return lines.length > 0 || !!p?.deliveredAt; };", "export const paidInFull = (p, now = Date.now()) => { const lines = invoicesOf(p); if (lines.some(l => !isPaid(l, now))) return false; return true; };"]],
  'files-each': [[PM, "      const mine = filesProjects(client, projects);", "      const mine = filesProjects(client, projects).slice(0, 1);"]], // only the project they are in, so a paid logo is gone once a website starts
  'retainer-unset': [[PM, "        if (!(Number(r.amount) > 0)) return null;", "        if (r.amount === null) return null;"]], // no amount yet: "$0 a month" would be told to them
  'retainer-paused': [[PM, "      if (paused) return { mode: 'paused', name: paused.label };\n", ""]],
  'paid-since': [[PP, "unseenPayment(b, projects, home.portal?.createdAt)", "unseenPayment(b, projects)"]],
  'main-paid': [[PP, "paid: read.paid || per.some(x => x.paid) };", "paid: read.paid };"]],
  'devices-account': [[PP, "devices: Number(home.portal?.pushDevices) || 0,", "devices: Number(lead.portal?.pushDevices) || 0,"]],
  'files-unlock': [[PM, "export const paidInFull = (p, now = Date.now()) => { const lines = invoicesOf(p); if (lines.some(l => !isPaid(l, now))) return false; return lines.length > 0 || !!p?.deliveredAt; };", "export const paidInFull = () => false;"]],
  'kit-delivered': [[PM, "      if (!deliveredBrandProject(client, projects)) return null;\n", ""]],
  'kit-colors': [[PM, "      if (!colors.length) return null;\n", ""]],
  'planner-gate': [[PM, "export const plannerLink = (client) => (client?.planner?.enabled && client?.planner?.token ?", "export const plannerLink = (client) => (client?.planner?.token ?"]],
  'planner-counts': [[PM, "  const week = wk ? mine.filter(p => String(p.date || '').slice(0, 10) >= wk.start && String(p.date || '').slice(0, 10) <= wk.end) : [];", "  const week = mine;"]],
  'concepts-newest': [[PM, "  .filter(s => s && String(s.leadId) === String(client?._id) && !s.deleted && !s.archived && s.token && s.status && s.status !== 'draft')", "  .filter(s => s && String(s.leadId) === String(client?._id) && !s.deleted && s.token)"]],
  'concepts-state': [[PM, "export const conceptState = (set) => (set?.approvedDirectionId || set?.status === 'approved' ? 'approved' : set?.status === 'changes' ? 'changes' : 'waiting');", "export const conceptState = () => 'waiting';"]],
  'concepts-order': [[PM, "    const order = Number.isFinite(Number(data._order)) ? Number(data._order) : m.order;", "    const order = m.order;"]],
  'token-isolation': [
    [PP, "db.collection('concept_sets').find({ leadId: String(lead._id), deleted: { $ne: true } })", "db.collection('concept_sets').find({ deleted: { $ne: true } })"],
    [PM, "  .filter(s => s && String(s.leadId) === String(client?._id) && !s.deleted && !s.archived && s.token && s.status && s.status !== 'draft')", "  .filter(s => s && !s.deleted && !s.archived && s.token && s.status && s.status !== 'draft')"],
  ],
  'review-gate': [[PM, "      if (!p || !(p.deliveredAt || p.stage === 'delivered')) return null;\n      const url = reviewLink(client);\n      if (!url || hasTestimonial(client)) return null;", "      const url = reviewLink(client) || '/r/none';\n      if (hasTestimonial(client)) return null;"]],
  'review-submitted': [[PM, "      if (!url || hasTestimonial(client)) return null;", "      if (!url) return null;"]],
  'reviews-diff': [[PM, "  return `${latest} review${latest === 1 ? '' : 's'}${diff > 0 ? `, up ${diff} since I started` : ''}`;", "  return `${latest} review${latest === 1 ? '' : 's'}`;"]],
  'reviews-gate': [[PM, "      if (!r.nfcCard && !googleLink) return null;\n", ""]],
  'cal-token': [[CA, "  if (!calendlyToken()) return null;\n  const key = rateKey('pcal', String(leadId));", "  const key = rateKey('pcal', String(leadId));"], [CA, "  if (!token || !mail) return null;", "  if (!mail) return null;"]],
  'cal-match': [[CA, "      if (invitees.some(inv => String(inv?.email || '').trim().toLowerCase() === mail)) return shape(ev);", "      if (invitees.length) return shape(ev);"]],
  'cal-cache': [[CA, "  if (doc && Number.isFinite(Number(doc.at)) && Date.now() - Number(doc.at) < MEETING_CACHE_MS) return doc.data || null;\n", ""]],
  'cal-ttl': [[CA, "export const MEETING_CACHE_MS = 15 * 60e3;", "export const MEETING_CACHE_MS = 15 * 60e9;"]],
  'cal-soonest': [[CA, "    const sorted = [...collection].sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));", "    const sorted = [...collection];"]],
  'cal-past': [[PM, "      if (!m || !m.at || Date.parse(m.at) < Date.now() - 60 * 60e3) return null;", "      if (!m || !m.at) return null;"], [MT, "  if (cal && !(Date.parse(cal.at) >= now - MEETING_SHOW_AFTER_MS)) cal = null;", ""]],
  'approvals-pending': [[PM, "    resolve(client) { const items = approvalsOf(client); return items.some(a => a.status === 'pending') ? { items } : null; },", "    resolve(client) { const items = approvalsOf(client); return items.length ? { items } : null; },"]],
  'approvals-shape': [[CL, "status: ['pending', 'approved', 'changes'].includes(a?.status) ? a.status : 'pending', note: str(a?.note, 400),", "status: str(a?.status, 20) || 'pending', note: str(a?.note, 400),"]],
  'approvals-days': [[PM, "export const APPROVAL_DAYS = 7;", "export const APPROVAL_DAYS = 7000;"]],
  'approve-write': [[PP, "    next = { ...mine, status: decision, note: decision === 'changes' ? note : '', respondedAt: now };", "    next = { ...mine, status: decision, note: decision === 'changes' ? String(b.note || '') : '', respondedAt: now };"]],
  'approve-task': [[PP, "    const lists = portalTask(doc, { text });", "    const lists = Array.isArray(doc.checklists) ? doc.checklists : []; void text;"]],
  'approve-pending': [[PP, "  if (item.status !== 'pending') return res.status(409).json({ error: 'already answered' });\n", ""], [PP, "    if (mine.status !== 'pending') return { stop: 409 };\n", ""]],
  'approve-note': [[PP, "  if (decision === 'changes' && !note) return res.status(400).json({ error: 'say what to change' });\n", ""]],
  'approve-own': [[PP, "const findApproval = (lead, id) => (Array.isArray(lead.portal?.approvals) ? lead.portal.approvals : []).find(a => a && a.id === id) || null;", "const findApproval = (lead, id) => ({ id, label: 'Their hero', status: 'pending' });"]],
  'approve-limit': [[PP, "const APPROVE_MAX = 20;", "const APPROVE_MAX = 200;"]],
  'back-no-token': [[PM, "export const plannerLink = (client) => (client?.planner?.enabled && client?.planner?.token ? '/posts' : '');", "export const plannerLink = (client) => (client?.planner?.enabled && client?.planner?.token ? `/planner/${client.planner.token}?from=portal&c=${client.portal?.token || ''}` : '');"]],
  'reorder-gate': [[PM, "  if (!had.size) return [];\n", ""]],
  'reorder-price': [[PM, "const price = Array.isArray(p.sizes) && p.sizes.length ? p.sizes[0].price : p.price;", "const price = 0;"]],
  'reorder-package': [[PM, "if ((p.deliveredAt || p.stage === 'delivered') && PRINT_PACKAGES[p.packageId]) PRINT_PACKAGES[p.packageId].forEach(id => had.add(id));", "void p;"]],
  'reorder-order': [[PP, "priceTotal: Math.round(pick.price * qty * 100) / 100,", "priceTotal: 0,"]],
  'reorder-task': [[PP, "(doc) => ({ $set: { checklists: portalTask(doc, { text: `Print reorder from ${business}: ${summary}. Send the payment link` }), updatedAt: new Date() } })", "() => ({ $set: { updatedAt: new Date() } })"]],
  'reorder-own': [[PP, "    const pick = picks.find(p => p.id === String(w?.id || ''));", "    const pick = picks.find(p => p.id === String(w?.id || '')) || { id: String(w?.id || ''), label: String(w?.id || ''), price: 30 };"]],
  'reorder-qty': [[PP, "    if (!Number.isInteger(qty) || qty < 1 || qty > REORDER_MAX_QTY) return res.status(400).json({ error: `quantity must be 1 to ${REORDER_MAX_QTY}` });", "    if (!(qty > 0)) return res.status(400).json({ error: `quantity must be 1 to ${REORDER_MAX_QTY}` });"]],
  'reorder-limit': [[PP, "const REORDER_MAX = 5;", "const REORDER_MAX = 50;"]],
  'site-gate-plan': [[PM, "      if (!ret || !SITE_CHANGE_PLANS.includes(ret.plan.id)) return null;\n", ""], [PP, "if (!ret || !SITE_CHANGE_PLANS.includes(ret.plan.id) || !clientProjects(lead, projects).some(isWebProject)) return res.status(404).json({ error: 'not found' });", "if (!clientProjects(lead, projects).some(isWebProject)) return res.status(404).json({ error: 'not found' });"]],
  'site-gate-web': [[PM, "      if (!clientProjects(client, projects).some(isWebProject)) return null;\n", ""], [PP, "if (!ret || !SITE_CHANGE_PLANS.includes(ret.plan.id) || !clientProjects(lead, projects).some(isWebProject)) return res.status(404).json({ error: 'not found' });", "if (!ret || !SITE_CHANGE_PLANS.includes(ret.plan.id)) return res.status(404).json({ error: 'not found' });"]],
  'site-task': [[PP, "text: `Site change: ${text.slice(0, 60)}`, note: text.slice(0, 300), url: image });", "text: `Site change: ${text.slice(0, 60)}`, note: text.slice(0, 300), url: '' });"]],
  'site-log': [[PP, "'portal.siteChanges': log, updatedAt: new Date()", "updatedAt: new Date()"]],
  'site-image': [[PP, "if (cloud && !v.startsWith(`https://res.cloudinary.com/${cloud}/`)) return ''; return v; };", "return v; };"], [PP, "if (!/^https:\\/\\/res\\.cloudinary\\.com\\//i.test(v)) return '';", ""]],
  'site-text': [[PP, "  if (text.length > SITE_CHANGE_MAX) return res.status(400).json({ error: `keep it to ${SITE_CHANGE_MAX} characters` });\n", ""], [PP, "  if (!text) return res.status(400).json({ error: 'say what to change' });\n", ""]],
  'site-recent': [[PM, "return log.slice(-3).reverse().map(", "return log.slice(-4).reverse().map("]],
  'site-done': [[PM, "done: !t || !!t.done };", "done: false };"]],
  'site-limit': [[PP, "const SITE_MAX = 10;", "const SITE_MAX = 100;"]],
  'site-carry': [[CL, "        siteChanges: Array.isArray(had.siteChanges) ? had.siteChanges : [], // written only by the public door\n", ""]],
  'referral-gate': [[PM, "      if (!anyDelivered(client, projects)) return null;\n", ""]],
  'referral-code': [[PM, "if (sh?.published && /^[A-Za-z0-9_-]{3,80}$/.test(String(sh.slug || ''))) return String(sh.slug); const t = String(client?.portal?.token || ''); return t.length >= 16 ? t.slice(0, REF_PREFIX) : ''; };", "const t = String(client?.portal?.token || ''); return t; };"]],
  'referral-resolve': [[SB, "  if (refCode) doc.referredBy = await resolveReferral(db, refCode);\n", "  if (refCode) doc.referredBy = { code: refCode, leadId: '', business: '' };\n"]],
  'referral-lead': [[SB, "      if (doc.referredBy && String(doc.referredBy.leadId || '') !== String(lead._id)) await leadsCol.updateOne({ _id: lead._id, referredBy: { $exists: false } }, { $set: { referredBy: doc.referredBy } });\n", ""]],
  'referral-keep': [[SB, "return { code, leadId: lead ? String(lead._id) : '', business: lead ? String(lead.business || '').slice(0, 120) : '' };", "return lead ? { code, leadId: String(lead._id), business: String(lead.business || '').slice(0, 120) } : undefined;"]],
  'referral-shape': [[SB, "const refCode = doc.type === 'start' && REF_RE.test(String(b.referredBy ?? '').trim()) ? String(b.referredBy).trim() : '';", "const refCode = doc.type === 'start' ? String(b.referredBy ?? '').trim() : '';"]],
  'referral-prefix': [[SB, "if (!lead && code.length >= REF_PREFIX) lead =", "if (!lead) lead ="]],
  'push-role': [[CD, "{ $set: { role: 'client', leadId, subscription:", "{ $set: { leadId, subscription:"]],
  'push-devices': [[CD, "{ $set: { [`${field}.pushDevices`]: devices,", "{ $set: { [`${field}.pushDevices`]: 0,"], [CP, "  if (!holder || !(Number(holder.portal?.pushDevices) > 0) || !portalPath(holder)) return { sent: false, reason: 'no devices' };", "  if (!holder || !portalPath(holder)) return { sent: false, reason: 'no devices' };"]],
  'push-filter': [[NT, "export const ownerSubs = (db) => db.collection('push_subscriptions').find({ role: { $ne: 'client' } }).toArray();", "export const ownerSubs = (db) => db.collection('push_subscriptions').find({}).toArray();"]],
  'push-own': [[CD, "    await subs.deleteOne({ 'subscription.endpoint': endpoint, role: 'client', leadId });", "    await subs.deleteOne({ 'subscription.endpoint': endpoint, role: 'client' });"]],
  'push-off': [[CD, "    await subs.deleteOne({ 'subscription.endpoint': endpoint, role: 'client', leadId });", "    void endpoint;"]],
  'push-limit': [[CD, "export const PUSH_MAX = 10;", "export const PUSH_MAX = 100;"]],
  'push-keys': [[CP, "  if (on('needs_you')) for (const it of clientItems(lead, projects)) keys.push(`needs:${it.id}`);", "  if (on('needs_you')) for (const it of clientItems(lead, projects)) if (it.id !== 'ct1') keys.push(`needs:${it.id}`);"]],
  'push-own-task': [[PM, " && it.addedBy !== 'client') out.push(", ") out.push("]],
  'push-owed': [[CP, "  if (pay) keys.push(`inv:${pay._id}:${pay._sentAt}`);", "  void pay; for (const p of projects) for (const l of (p.invoices || [])) if (l.sentAt && l.status === 'sent') keys.push(`inv:${l.id}:${l.sentAt}`);"]], // every line I sent, months away or not
  'push-cards-off': [[CP, "const on = (id) => portalStateOf(lead, id) !== 'off';", "const on = () => true;"]],
  'push-message': [[CP, "  const onlyFiles = files && !needs && !appr && !inv;", "  const onlyFiles = true;"]],
  'push-batch': [[CP, " { $set: { 'portal.pushSeen': [...seen, ...fresh].slice(-PUSH_SEEN_KEPT), 'portal.lastClientPushAt': new Date(now).toISOString() } });", " { $set: { 'portal.pushSeen': [...seen, ...fresh].slice(-PUSH_SEEN_KEPT) } });"]],
  'push-seen': [[CP, "  if (!fresh.length) return { sent: false, reason: 'nothing new' };", "  if (!keys.length) return { sent: false, reason: 'nothing new' };"]],
  'push-gap': [[CP, "  if (now - last < CLIENT_PUSH_GAP_MS) return { sent: false, reason: 'within six hours', pending: fresh.length };", "  if (now - last < 0) return { sent: false, reason: 'within six hours', pending: fresh.length };"]],
  'push-hook-lead': [[CL, "    if (allowed.checklists || allowed.portal) { try { await clientPushTick(db, oidOf); } catch { /* the write is done; the sweep tries again */ } }\n", ""]],
  'push-hook-project': [[PJ, "    if (allowed.deliverables || allowed.invoices || allowed.deliveredAt !== undefined || allowed.stage || allowed.checklists) { try { const p = await col.findOne({ _id }, { projection: { leadId: 1 } }); if (p?.leadId) await clientPushTick(db, oid(p.leadId) || p.leadId); } catch { /* the write is done; the sweep tries again */ } }\n", ""]],
  'push-hook-cron': [[CR, "  try { clientPushes = await clientPushSweep(db, nowMs); } catch { /* next run */ }\n", ""]],
  'push-carry': [[CL, "        pushDevices: Number(had.pushDevices) || 0, pushAt: had.pushAt || '', pushSeen: Array.isArray(had.pushSeen) ? had.pushSeen : [], lastClientPushAt: had.lastClientPushAt || '', // the client's devices and what they were pushed: the public door and clientPush.js write these\n", ""]],
  'activity-view': [[PP, ", $push: { 'portal.activity': { $each: [{ t: 'view', at: new Date().toISOString() }], $slice: -ACTIVITY_KEPT } } });", " });"]],
  'activity-tap': [[PP, "  await db.collection('call_leads').updateOne({ _id: lead._id }, { $push: { 'portal.activity': { $each: [{ t: 'tap', card: cardId, at: new Date().toISOString() }], $slice: -ACTIVITY_KEPT } } });\n", ""]],
  'activity-card': [[PP, "  if (!PORTAL_MODULE_IDS.includes(cardId) && cardId !== 'pin') return res.status(400).json({ error: 'card required' });\n", ""]],
  'activity-cap': [[PP, "const ACTIVITY_KEPT = 50;", "const ACTIVITY_KEPT = 500;"]],
  'activity-carry': [[CL, "        activity: Array.isArray(had.activity) ? had.activity : [], // the ring of views and taps, written only by the public door\n", ""]],
  /* Portal revamp, the registry (milestone 5): the invoices card, What you get, Your website, the feed and the back image. */
  'invoices-summary': [[PM, "      const line = left <= 0 ? 'Paid in full. Thank you!' : live && !late ?", "      const line = left <= 0 ? 'Paid in full. Thank you!' : false ?"]],
  'invoices-rows': [[PM, "      const rows = sent.sort((a, b) => (dateOf(a.l.dueAt) || '9999').localeCompare(dateOf(b.l.dueAt) || '9999')).slice(0, 30)", "      const rows = sent.slice(0, 30)"]],
  'invoices-private': [[PM, "        return { id: `r${i + 1}`, label:", "        return { id: str(l.id, 40), label:"]],
  'progress-included': [[PM, ".map(d => ({ label: str(d.label, 120), done: !!d.done }));", ".map(d => ({ label: str(d.label, 120), done: !!d.done, url: str(d.url || d.link, 400) }));"]],
  'progress-site': [[PM, "export const siteUrlOf = (client) => { for (const u of [client?.links?.website, client?.showcase?.website?.url]) if (/^https:\\/\\/[^\\s]+$/i.test(String(u || ''))) return str(u, 400); return ''; };", "export const siteUrlOf = (client) => str(client?.links?.website || client?.showcase?.website?.url, 400);"]],
  'home-feed': [[PM, "out.push({ id: str(id, 60), at: iso, text: str(text, 140) });", "out.push({ id: str(id, 60), at: iso, text: str(text, 140), by: 'rob' });"]],
  'approval-back': [[CL, "back: link(a?.back, 600),", "back: String(a?.back || '').slice(0, 600),"]],
  /* Portal revamp: the three door actions (message, call_request, review), the open times read and the CRM's carry and clear. */
  'msg-whitelist': [[PP, "return res.status(200).json({ ok: true, line: \"Sent. I'll get back to you.\" });", "return res.status(200).json({ ok: true, line: \"Sent. I'll get back to you.\", messages: lead.portal?.messages || [] });"]],
  'msg-shape': [[PP, "const plainText = (v) => String(v ?? '').replace(/<\\/?[a-z!][^>]*>/gi, '')", "const plainText = (v) => String(v ?? '')"]],
  'msg-session': [[PP, "const saved = await writeLists(db.collection('call_leads'), lead._id, (doc) => {\n    const lists = portalTask(doc, { text: `Reply to", "const saved = await writeLists(db.collection('call_leads'), b.leadId || lead._id, (doc) => {\n    const lists = portalTask(doc, { text: `Reply to"], [PP, "$slice: -MESSAGES_KEPT } } };\n  }, { first: lead });", "$slice: -MESSAGES_KEPT } } };\n  });"]],
  'msg-task': [[PP, "const lists = portalTask(doc, { text: `Reply to ${business}`, note: text.slice(0, 300) });", "const lists = doc.checklists || [];"]],
  'msg-cap': [[PP, "  if (text.length > MESSAGE_MAX) return res.status(400).json({ error: `keep it to ${MESSAGE_MAX} characters` });\n", ""]],
  'msg-slice': [[PP, "$slice: -MESSAGES_KEPT", "$slice: -500"]],
  'msg-limit': [[PP, "const MESSAGE_RATE = 20;", "const MESSAGE_RATE = 2000;"]],
  'msg-carry': [[CL, "        messages: Array.isArray(had.messages) ? had.messages : [], // Message Rob (portal revamp): written only by the public door\n", ""]],
  'times-whitelist': [[PP, "return res.status(200).json({ slots: open.slots.slice(0, 80) });", "return res.status(200).json(open);"]],
  'times-session': [[PP, "  const home = await clientFor(db, req);\n  if (home?.signIn) return signInFirst(res);", "  if (req.query?.view === 'times') return times(db, 'anyone', res);\n  const home = await clientFor(db, req);\n  if (home?.signIn) return signInFirst(res);"]],
  'book-live': [[PP, ", bookLive: true };", " };"]],
  'call-open': [[PP, "if (!open.slots.includes(start) || await slotBusyNow(db, atMs) === true)", "if (await slotBusyNow(db, atMs) === true)"]],
  'call-recheck': [[PP, "  const open = await openTimes(db, await teamDoc(db), now);\n  if (!open.slots.includes(start)", "  const open = { slots: [start] };\n  if (!open.slots.includes(start)"]],
  'call-session': [[PP, "  const home = await clientFor(db, req);\n  if (home?.signIn) return signInFirst(res);", "  if (req.body?.action === 'call_request') { const l = await db.collection('call_leads').findOne({ 'portal.token': String(req.query?.token || '') }); if (l) return callRequest(db, l, l.portal.token, req.body, res); }\n  const home = await clientFor(db, req);\n  if (home?.signIn) return signInFirst(res);"]],
  'call-store': [[PP, "return { $set: { 'portal.callRequest': { start, at: new Date(now).toISOString(), taskId }, checklists: lists,", "return { $set: { 'portal.callRequest': { start, at: new Date(now).toISOString() }, checklists: lists,"]],
  'call-task': [[PP, "const lists = portalTask(doc, { id: taskId, text: `Confirm call with ${business}`,", "const lists = portalTask(doc, { text: `Confirm call with ${business}`,"]],
  'call-no-book': [[PP, "{ $set: { 'portal.callRequest': { start, at: new Date(now).toISOString(), taskId },", "{ $set: { meeting: { date: start.slice(0, 10), time: '10:00', type: 'call' }, 'portal.callRequest': { start, at: new Date(now).toISOString(), taskId },"]],
  'call-one': [[PP, "return !!had?.start && Date.parse(had.start) > now; };", "return !!had?.start && Date.parse(had.start) < 0; };"]],
  'call-limit': [[PP, "const CALL_RATE = 5;", "const CALL_RATE = 500;"]],
  'call-card': [[PM, "      const request = asked && Date.parse(asked) > Date.now() ? asked : '';", "      const request = asked && Date.parse(asked) > Date.now() ? client.portal.callRequest : '';"]],
  'call-clear': [[CL, "callRequest: asked.clearRequest ? null : (had.callRequest", "callRequest: (had.callRequest"]],
  'app-review-gate': [[PP, "  const full = rtoken ? await reviewLeadFor(db, rtoken) : null;", "  const full = await db.collection('call_leads').findOne({ _id: lead._id });"]],
  'app-review-rules': [[PP, "{ rating: b.rating, text: b.text, consent: b.consent,", "{ rating: b.rating, text: b.text, consent: b.consent === 'yes' ? true : b.consent,"], [RP, "  if (text.length < TEXT_MIN) return res.status(400)", "  if (text.length < 0) return res.status(400)"]],
  'app-review-store': [[PP, "  const name = String(full.askFor || '')", "  const name = String(b.name || full.askFor || '')"]],
  'app-review-limit': [[PP, "return submitReview(db, full, rtoken, {", "return submitReview(db, full, `${rtoken}${Math.random()}`, {"]],
  'meet-crm': [[MT, "  const crm = crmMeeting(rec || lead, now);", "  const crm = null;"]],
  'meet-main': [[PP, "meeting: soonestMeeting(per.map(x => x.meeting)) });", "meeting: undefined });"]],
  /* Portal next: a call left the list (SPEC 3), so the fault is the call put back on it. */
  'meet-needs': [[PA, "  return orderNeeds(out)", "  if (lead.meeting?.date) add({ id: 'call', kind: 'meeting', title: 'Take my call', verb: 'See the call', due: lead.meeting.date, pastDue: false, sentAt: '' });\n  return orderNeeds(out)"], [PP, "const PROJECTION = { business: 1,", "const PROJECTION = { meeting: 1, business: 1,"]],
  /* Portal next, the door: the one list and the facts the pages read. */
  'needs-one-order': [[PA, "  return orderNeeds(out)", "  return out"]],
  'needs-late-first': [[PN, "const groupOf = (it) => (it.kind === 'review' ? 4 : it.pastDue ? 0", "const groupOf = (it) => (it.kind === 'review' ? 4 : it.kind === 'approval' ? -1 : it.pastDue ? 0"]], // an approval above an overdue payment
  'needs-day': [[PA, "const due = stampDay(v); return { due, pastDue: !!due && due < today };", "const due = String(v || '').slice(0, 10); return { due, pastDue: !!due && !!today && Date.parse(v) < Date.now() };"]],
  'needs-facts': [[PA, "label: pay.label, due: pay.due,", "label: '', due: pay.due,"]],
  'needs-why': [[PA, "sentAt: '', ...(href ? { href } : {}),", "sentAt: '', ...(it.note ? { why: str(it.note, 300) } : {}), ...(href ? { href } : {}),"]], // the note Rob wrote for himself, sent as the reason
  'needs-own-task': [[PA, "it.done || it.addedBy === 'client' || !str(it.text, 300)", "it.done || !str(it.text, 300)"]],
  'needs-putup': [[PA, "if (up.length) add({ id: 'putup'", "if (up.length > 9) add({ id: 'putup'"]],
  'own-tasks-open': [[PP, "own ? ownTasksOpen(lead, projects, needs) : 0", '0']],
  'needs-posts': [[PA, "on('planner') && plannerLink(lead) ?", "on('planner') ?"]],
  'needs-placeless': [[PA, ".map(({ biz, initials, color, short, ...n }) => n);", ";"]],
  'needs-off': [[PA, "  if (on('approvals')) for (const a of approvalsOf(lead, now))", "  for (const a of approvalsOf(lead, now))"]],
  'needs-owed': [[PA, "filter(c => c && c._sentAt && payOwed(c, today))", "filter(c => c && c._sentAt)"]],
  'needs-past-plan': [[PA, "  .flatMap(p => [p, { ...p, plan: null, invoices: invoicesOf(p).filter(l => (!p.plan?.months || l.extra) && Number(l.amount) > 0) }])", "  .flatMap(p => [p])"]], // only the card's own line, so a plan hides an overdue extra round
  'needs-unsent': [[PA, "filter(c => c && c._sentAt && payOwed(c, today))", "filter(c => c && payOwed(c, today))"], [PM, "      if (next?.sentAt) line = next;", "      if (next) line = next;"]], // held twice: the list asks, and the card never brings one
  'needs-count': [[PA, "      needs,\n", "      needs: needs.slice(0, NEEDS_MAX),\n"]], // the pool cut a second time, so Main holds fewer than the counts add up to
  'needs-old-post': [[PP, "      waitingPosts(db, lead),\n", "      [],\n"], [PP, "status: { $ne: 'review' }, deleted", "deleted"], [PP, "needsFor(db, lead, { projects, settings, waiting })", "needsFor(db, lead, { projects, settings, waiting: others })"]], // the newest four hundred of every post, so an old waiting one drops out of the business's own count
  'needs-review': [[PA, "  if (review) add({ id: 'review', kind: 'review',", "  if (review) add({ id: 'review', kind: 'review', url: review.url,"]],
  'needs-pool': [[PP, "    return { needs: await needsFor(db, b, { projects, settings }),", "    return { needs: (await needsFor(db, b, { projects, settings })).filter(n => n.kind !== 'task'),"]],
  'fact-posts': [[PM, "waiting: postsWaiting(mine, ctx.todayKey), goingOut:", "waiting: c.needYou, goingOut:"]],
  'fact-paid': [[PM, "{ paidAt: stampDay(l.paidAt) }", "{ paidAt: str(l.paidAt, 10) }"]],
  'fact-doc-day': [[PM, "{ addedAt: stampDay(d.addedAt) }", "{ addedAt: str(d.addedAt, 10) }"]],
  'fact-next': [[PM, "const after = at >= 0 ? stages[at + 1] : null;", "const after = at >= 0 ? stages[at] : null;"]],
  'fact-approved': [[PM, ".slice(0, APPROVALS_DONE_MAX)", ""]],
  'fact-biz-project': [[PA, "label: stages[at].label, n: at + 1, of: stages.length", "label: stages[at].label, n: at, of: stages.length"]],
  /* Two at once: a write asks for the lists it was made from, takes another turn when they moved, and says so when it never got one. */
  'lists-race': [[LW, "const r = await col.updateOne({ _id, ...asRead(doc, ['checklists', ...also]) }, update);", "const r = await col.updateOne({ _id }, update);"]],
  'lists-lost': [[LW, "    if (r?.matchedCount) return { ok: true, doc, set: update.$set };\n  }\n  return { ok: false };", "    if (r?.matchedCount) return { ok: true, doc, set: update.$set };\n    if (turn === TURNS - 1) return { ok: true, doc, set: update.$set };\n  }\n  return { ok: false };"]], // a lost write answered as if it had saved
  'approve-rest': [[PP, "{ first: lead, also: ['portal.approvals'], projection: { checklists: 1, 'portal.approvals': 1 } }", "{ first: lead, projection: { checklists: 1, 'portal.approvals': 1 } }"]],
  'approve-once': [[PP, "    if (mine.status !== 'pending') return { stop: 409 };\n", ""]],
  'tick-once': [[PP, "    if (!!is.done === b.done) return { stop: { ok: true, done: !!is.done, doneAt: String(is.doneAt || '') } };\n", ""]],
  'profile-shape': [[ST, "  calendlyLink: safeUrl(d.calendlyLink, 400),", "  calendlyLink: String(d.calendlyLink || ''),"]],
};

const base = await runPortal();
const baseFails = base.filter(r => !r.ok);
if (baseFails.length) { console.log('The real source must pass first:'); baseFails.forEach(r => console.log('  FAIL ' + r.msg)); process.exit(1); }
const guards = [...new Set(base.map(r => r.guard).filter(Boolean))].filter(g => !g.startsWith('pb-')); // the portal builder's guards are proven by portal-builder-guard-proof.mjs
if (process.env.GUARD_ONLY) guards.splice(0, guards.length, ...guards.filter(g => process.env.GUARD_ONLY.split(",").includes(g))); // GUARD_ONLY=a,b proves only those
const missing = guards.filter(g => !CUTS[g]);
if (missing.length) { console.log(`No cut defined for: ${missing.join(', ')}`); process.exit(1); }

let bad = 0;
const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
for (const guard of guards) {
  const apiCopy = path.join(fs.mkdtempSync(path.join(tmpBase, 'portal-cut-')), 'api');
  fs.cpSync(path.join(repoRoot, 'api'), apiCopy, { recursive: true });
  let cutOk = true;
  for (const [file, from, to] of CUTS[guard]) {
    const p = path.join(apiCopy, file); const src = fs.readFileSync(p, 'utf8');
    if (!src.includes(from)) { console.log(`FAIL ${guard}: the cut found nothing to remove in ${file}`); cutOk = false; bad++; break; }
    fs.writeFileSync(p, src.replace(from, to));
  }
  if (!cutOk) continue;
  let res;
  try { res = await runPortal(apiCopy); } catch (e) { console.log(`ok   ${guard}: the cut throws (${String(e?.message || e).slice(0, 60)}), the check cannot pass`); fs.rmSync(path.dirname(apiCopy), { recursive: true, force: true }); continue; }
  const own = res.filter(r => r.guard === guard);
  const failed = own.filter(r => !r.ok);
  if (failed.length) console.log(`ok   ${guard}: without the guard, ${failed.length} of ${own.length} check(s) fail (${failed[0].msg.slice(0, 70)})`);
  else { console.log(`FAIL ${guard}: every check still passes with the guard cut out`); bad++; }
  fs.rmSync(path.dirname(apiCopy), { recursive: true, force: true });
}
console.log(bad ? `\n${bad} guard(s) not proven.` : `\nEvery guard proven: ${guards.length} cut in turn, each one's check fails.`);
process.exit(bad ? 1 : 0);
