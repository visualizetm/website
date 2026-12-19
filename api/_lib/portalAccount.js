/* One client, a Main portal and a portal per business (portal builder job, docs/PORTAL-DESIGN.md "The builder").
 *
 * The lead that holds the client's code is the home lead. It carries portal.main { greet, intro, layout } and
 * portal.businesses [leadId], my order, the home lead always first. A linked lead carries portal.homeId (the home lead's id as
 * a string) and portal.shown. Every business keeps its own portal.layout and portal.look; a lead with no layout draws
 * defaultLayout (src/shared/portalBlocks.js), today's four tabs.
 *
 *   accountLead(db, home, biz)   the one helper the door resolves `biz` through: no biz is the home lead; anything else must
 *                                be linked to this home and shown, its id cast before it reaches a filter, or it is null (the
 *                                door's same 404). Every existing action then runs on the lead it returns.
 *   accountRead(...)             GET with no biz on an account of two or more shown businesses: the Main portal.
 *   needsOf(...)                 what waits on her in one business, tagged with its look; the Main portal pools them.
 *   portalBuilder(db, body, res) my side, behind route() on the call-leads PATCH: save, reset, link, unlink, shown, order,
 *                                templates. Every write is $set (Reset is the one $unset, of a layout).
 *
 * Nothing here sends: a client's tick pushes me, the same push a form submit makes, and nothing else. */
import { leadKey } from './clientSession.js';
import { shareView, collectedOf, shareable } from './formShare.js';
import { safeUrl } from './url.js';
import { ownUpload, openFormsOf } from './forms.js';
import { setTaskDone, normalizeChecklists } from './taskRules.js';
import { sanitizeLayout, sanitizeLook, sanitizeMain, sanitizeTemplates, defaultMain, lookOf, layoutOf } from './portalBlocks.js';
import { portalModuleOf, portalStateOf, clientProjects, codeIsSet, stagesFor, newestActiveProject, projectStagesOf } from './portalModules.js';
import { answeredCount } from './formFields.js';

/* file is read at call time: forms.js imports this file too (placedFormIds), so nothing here may touch its exports while modules load. */
export const CHECK = { url: (v) => safeUrl(v, 600), file: (v) => ownUpload(v) };
export const MAX_BUSINESSES = 6;
const idStr = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v ?? '')) ? String(v) : '');
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const NOT_DELETED = { $ne: true };

/** The ids on the home lead's list, in my order, the home lead first and once. */
export const businessIds = (home) => { const own = String(home?._id ?? ''); const list = (Array.isArray(home?.portal?.businesses) ? home.portal.businesses : []).map(idStr).filter(x => x && x !== own); return [own, ...new Set(list)]; };

/** The lead `biz` names on this account, or null. No biz is the home lead itself. */
export async function accountLead(db, home, biz, projection = null) {
  if (biz === undefined || biz === null || biz === '') return home;
  const id = idStr(biz);
  if (!id) return null;
  if (id === String(home._id)) return home;
  const lead = await db.collection('call_leads').findOne({ _id: leadKey(id), deleted: NOT_DELETED }, projection ? { projection } : undefined);
  if (!lead || lead.portal?.homeId !== String(home._id) || lead.portal?.shown !== true) return null;
  return lead;
}

/** The home lead's shown businesses, the home lead first, each a lead read with `projection`. */
export async function shownBusinesses(db, home, projection) {
  const ids = businessIds(home);
  const others = ids.length > 1 ? await db.collection('call_leads').find({ _id: { $in: ids.slice(1).map(leadKey) }, deleted: NOT_DELETED }).project(projection).limit(MAX_BUSINESSES).toArray() : [];
  const linked = others.filter(l => l.portal?.homeId === String(home._id) && l.portal?.shown === true);
  return [home, ...ids.slice(1).map(id => linked.find(l => String(l._id) === id)).filter(Boolean)];
}

/** Where each form sits on this lead's own saved layout: form id to the first { blockId, tabId } (a form block before a form button). */
export function placedAt(lead) {
  const lay = layoutOf(lead, { check: CHECK });
  const out = new Map();
  if (!lay.custom) return out;
  for (const pass of ['form', 'button']) for (const t of lay.tabs) for (const b of t.blocks) {
    if (!b?.ref || b.type !== pass || (pass === 'button' && b.action !== 'form') || out.has(String(b.ref))) continue;
    out.set(String(b.ref), { blockId: String(b.id || ''), tabId: String(t.id || '') });
  }
  return out;
}
/* What waits on her in one business: an approval to answer, the oldest open invoice, a task marked for her, a form not yet sent
 * back. Each with one verb, a due date when it has one, and the business's look so the Main portal can badge it. */
const DAY = /^\d{4}-\d{2}-\d{2}/;
export const NEEDS_CALL_MS = 24 * 60 * 60e3; // a call starting within a day is on Needs you
const dueOf = (v) => (DAY.test(String(v || '')) ? String(v).slice(0, 10) : '');
/* Needs you speaks in actions (portal UX fixes): "Pay the $150 deposit" when the invoice is a deposit, else "Pay: <label>";
 * a form's estimate (estimateMin, set in Rob's builder) puts the minutes on its button. */
export const payNeedTitle = (label, amountText) => (/deposit/i.test(String(label || '')) && amountText ? `Pay the ${amountText} deposit` : `Pay: ${str(label, 120) || amountText || 'your invoice'}`);
const estimateOf = (f) => { const n = Number(f?.estimateMin); return Number.isInteger(n) && n >= 1 && n <= 120 ? n : 0; };
export function needsOf(lead, projects, settings, forms = [], now = Date.now(), meeting = null, drafts = []) {
  const look = lookOf(lead); const biz = String(lead._id);
  const tag = { biz, initials: look.initials, color: look.color, short: look.short };
  const out = [];
  const on = (id) => portalStateOf(lead, id) !== 'off';
  if (on('approvals')) for (const a of (Array.isArray(lead.portal?.approvals) ? lead.portal.approvals : [])) if (a && a.status === 'pending' && str(a.label, 120)) out.push({ ...tag, id: `ap-${str(a.id, 40)}`, kind: 'approval', title: `Approve: ${str(a.label, 120)}`, verb: 'Review', due: '', pastDue: false });
  if (on('pay')) { let pay = null; try { pay = portalModuleOf('pay').resolve(lead, projects, settings); } catch { pay = null; } if (pay) out.push({ ...tag, id: 'pay', kind: 'pay', title: payNeedTitle(pay.label, pay.amountText), label: str(pay.label, 120), verb: `Pay ${pay.amountText}`, due: pay.due || '', pastDue: !!pay.pastDue, amountText: pay.amountText, methods: Array.isArray(pay.methods) ? pay.methods : [] }); }
  if (on('needs_you')) {
    const take = (record, owner) => (Array.isArray(record?.checklists) ? record.checklists : []).forEach(l => (Array.isArray(l?.items) ? l.items : []).forEach(it => { if (it && it.client && !it.done && str(it.text, 300)) out.push({ ...tag, id: `t-${str(it.id, 24)}`, kind: 'task', title: str(it.text, 140), verb: 'Done', due: dueOf(it.due), pastDue: !!(dueOf(it.due) && Date.parse(it.due) < now), owner, listId: str(l.id, 24), itemId: str(it.id, 24), project: record === lead ? '' : String(record._id) }); }));
    take(lead, '');
    for (const p of clientProjects(lead, projects).filter(p => p.stage !== 'delivered')) take(p, str(p.name, 80));
  }
  /* Portal fixes M1: a call within the next day (nextMeetingOf, the one rule) is on her list too, Join when it has a link. */
  if (meeting && on('meetings') && Date.parse(meeting.at) - now < NEEDS_CALL_MS) out.push({ ...tag, id: 'call', kind: 'meeting', title: meeting.join ? 'Join the call' : 'Take my call', verb: meeting.join ? 'Join' : 'See the call', due: String(meeting.at).slice(0, 10), pastDue: false, at: String(meeting.at), join: meeting.join || '', phoneCall: !!meeting.phoneCall });
  /* Preview exact job: an ask is on her list by its question's form, and each says how far she is ("n of m answered", her draft). */
  const draftOf = new Map((Array.isArray(drafts) ? drafts : []).map(d => [String(d.formId), d.answers]));
  /* Inline forms job: the forms come in through openFormsOf (a placed draft reads sent), and each says where it sits on this
     business's own portal (blockId, tabId: the first form block or form button that refers to it, else '') so a tap on Main opens
     that business with the form in view. */
  const where = placedAt(lead);
  for (const f of forms) if (f && f.status === 'sent') out.push({ ...tag, id: `f-${String(f._id)}`, kind: 'form', title: `Fill in: ${str(f.title, 120)}`, verb: estimateOf(f) ? `Start · ${estimateOf(f)} min` : 'Start', estimateMin: estimateOf(f), due: dueOf(f.dueAt), pastDue: !!(dueOf(f.dueAt) && Date.parse(f.dueAt) < now), ref: String(f._id), ask: f.kind === 'ask', blockId: where.get(String(f._id))?.blockId || '', tabId: where.get(String(f._id))?.tabId || '', ...answeredCount(f, draftOf.get(String(f._id)) || []) });
  return out;
}
/** The pool, most urgent first: past due, then by due date, then anything with no date, each business's in its own order. */
export const sortNeeds = (items) => items.map((x, i) => ({ x, i })).sort((a, b) => (Number(b.x.pastDue) - Number(a.x.pastDue)) || (a.x.due || '9999').localeCompare(b.x.due || '9999') || a.i - b.i).map(r => r.x);

/* Her tasks and mine, for a Tasks block and her Tasks screen: hers are the items marked for her (she can tick them, by list and
 * item id); mine are the items I shared (and the ones she added for me, which are shared), read only, Up next, In progress
 * (pinned) or Done. Only this lead and its open projects. showRob false ("Show my tasks to them" off) leaves mine out; a task I
 * did not share never shows. */
export function tasksOf(lead, projects, { showRob = true } = {}) {
  const mine = []; const rob = [];
  const take = (record, owner, project) => (Array.isArray(record?.checklists) ? record.checklists : []).forEach(l => (Array.isArray(l?.items) ? l.items : []).forEach(it => {
    if (!it || !str(it.text, 300)) return;
    const addedBy = it.addedBy === 'client' ? 'client' : '';
    if (it.client) mine.push({ listId: str(l.id, 24), itemId: str(it.id, 24), project, text: str(it.text, 200), done: !!it.done, due: dueOf(it.due), owner, addedBy });
    else if (it.share && showRob) rob.push({ id: str(it.id, 24), text: str(it.text, 200), state: it.done ? 'done' : it.pinned ? 'progress' : 'next', addedBy });
  }));
  take(lead, '', '');
  for (const p of clientProjects(lead, projects).filter(p => p.stage !== 'delivered')) take(p, str(p.name, 80), String(p._id));
  return { mine: mine.slice(0, 50), rob: rob.slice(0, 30), showRob: !!showRob };
}
/** Each project and where it stands, for a Projects block: the name, the stage, how far along. Never an amount. */
export function projectsOf(lead, projects) {
  const now = newestActiveProject(lead, projects);
  return clientProjects(lead, projects).filter(p => p.kind !== 'retainer').slice(0, 10).map(p => {
    const stages = Array.isArray(p.stages) && p.stages.length ? p.stages : stagesFor(p.kind);
    const at = Math.max(0, stages.indexOf(p.stage)); const last = stages.length - 1;
    const done = p.stage === 'delivered' || !!p.deliveredAt;
    /* Preview exact job: the same stages the Project tab draws (projectStagesOf), so a projects block taps through them too. */
    return { name: str(p.name, 80) || 'Your project', stage: done ? 'Delivered' : `${String(p.stage || 'kickoff')[0].toUpperCase()}${String(p.stage || 'kickoff').slice(1)}`, pct: done ? 100 : last > 0 ? Math.round((at / last) * 100) : 0, current: !!now && String(now._id) === String(p._id), stageId: str(p.stage, 20), stages: projectStagesOf(p) };
  });
}

/** Whether a record holds this item, marked for her, on this list. Nothing else in a checklist is hers to tick. */
export const holdsClientItem = (record, listId, itemId) => (Array.isArray(record?.checklists) ? record.checklists : []).some(l => l && String(l.id) === listId && (Array.isArray(l.items) ? l.items : []).some(it => it && String(it.id) === itemId && it.client === true));
/** Her tick: done and doneAt on that one item of that one list, through the task rule's own setTaskDone; nothing else moves. */
export const clientTick = (lists, listId, itemId, done, now = Date.now()) => normalizeChecklists(lists).map(l => (l.id === listId ? setTaskDone([l], itemId, done, now)[0] : l));

/** Whether a layout turns "Show my tasks to them" off: a tasks block with hideRob. */
export const hidesRob = (layout) => (Array.isArray(layout?.tabs) ? layout.tabs : []).some(t => (Array.isArray(t?.blocks) ? t.blocks : []).some(b => b && b.type === 'tasks' && b.hideRob === true));

/** What a custom layout's live blocks read, beside the cards: forms with their state, the tasks, the projects. Only the kinds it uses. */
export async function blockData(db, lead, projects, layout) {
  const types = new Set(layout.tabs.flatMap(t => t.blocks.map(b => (b.type === 'button' && b.action === 'form' ? 'form' : b.type))));
  const out = {};
  if (types.has('form')) {
    /* Inline forms job: a form placed in her app is open to her (formOpenToClient, through openFormsOf), so FormBlock draws it. */
    const forms = await openFormsOf(db, lead, { limit: 40 });
    const drafts = new Set((await db.collection('form_responses').find({ leadId: String(lead._id), draft: true }).project({ formId: 1 }).toArray()).map(d => String(d.formId)));
    /* Forms shared by link (portal fixes, M3): a collect form carries what it has Collected and, while Rob lets them manage it, the
       share without its PIN (share_view_pin reads the digits). */
    const collectIds = forms.filter(f => f.mode === 'collect').map(f => String(f._id));
    const rows = collectIds.length ? await db.collection('form_responses').find({ formId: { $in: collectIds }, draft: { $ne: true } }).sort({ submittedAt: -1 }).limit(400).toArray() : [];
    out.forms = forms.map(f => {
      const answered = f.status === 'answered';
      const state = answered ? 'sent' : drafts.has(String(f._id)) ? 'progress' : 'new';
      const base = { id: String(f._id), title: str(f.title, 120), state, pct: state === 'sent' ? 100 : state === 'progress' ? 50 : 0, repeat: !!(answered && f.allowRepeat), due: answered ? '' : dueOf(f.dueAt), ...(f.kind === 'ask' ? { kind: 'ask' } : {}) }; // kind: an ask placed in a form block reads the ask's tip (blockTip), as the builder says
      if (f.mode !== 'collect') return base;
      const share = f.share?.clientCanManage ? shareView(f.share) : null;
      return { ...base, collect: true, collected: collectedOf(f, rows), ...(share ? { share: { on: share.on, link: share.link, pinRequired: share.pinRequired, shareable: shareable(f) } } : {}) };
    });
  }
  if (types.has('tasks')) out.tasks = tasksOf(lead, projects, { showRob: !hidesRob(layout) });
  if (types.has('projects')) out.projects = projectsOf(lead, projects);
  return out;
}

/** The Main portal's read: the greeting, each shown business with its look and how many things wait there, the pooled needs. */
export async function accountRead(db, home, businesses, perBusiness) {
  const main = sanitizeMain(home.portal?.main, { check: CHECK });
  const needs = sortNeeds(perBusiness.flatMap(x => x.needs));
  return {
    account: {
      greet: main.greet, intro: main.intro,
      ...(perBusiness.find(x => x.review)?.review ? { review: perBusiness.find(x => x.review).review } : {}),
      businesses: businesses.map((b, i) => ({ id: String(b._id), look: lookOf(b), needsCount: perBusiness[i].needs.length })),
      needs: needs.slice(0, 40).map(({ listId, itemId, project, ...n }) => ({ ...n, ...(n.kind === 'task' ? { listId, itemId, project } : {}) })),
    },
    main: { layout: main.layout, ...(main.tipsOn === false ? { tipsOn: false } : {}) }, // inline forms job: Show tips off on Main
  };
}

/* ── My side: the builder's writes, on the call-leads PATCH ({ action: 'portal', op, ... }) behind route() ────────────────── */
const LEAD_PROJ = { business: 1, askFor: 1, stage: 1, portal: 1, deleted: 1 };
const err = (res, status, error) => res.status(status).json({ error });
async function find(col, id) { const k = idStr(id); return k ? col.findOne({ _id: leadKey(k), deleted: NOT_DELETED }, { projection: LEAD_PROJ }) : null; }

export async function portalBuilder(db, b, res) {
  const col = db.collection('call_leads');
  const op = String(b.op || '');
  if (op === 'templates') {
    const templates = sanitizeTemplates(b.templates, { check: CHECK });
    await db.collection('settings').updateOne({ _id: 'portal' }, { $set: { templates, updatedAt: new Date() } }, { upsert: true });
    return res.status(200).json({ ok: true, templates });
  }
  const lead = await find(col, b.id);
  if (!lead) return err(res, 404, 'not found');
  const now = new Date();
  if (op === 'save') {
    const set = {};
    if (b.layout !== undefined) { const l = sanitizeLayout(b.layout, { kind: 'business', check: CHECK }); if (!l) return err(res, 400, 'a portal needs at least one tab'); set['portal.layout'] = l; }
    if (b.look !== undefined) set['portal.look'] = sanitizeLook(b.look);
    if (b.main !== undefined) { if (lead.portal?.homeId) return err(res, 409, 'only the home business has a Main portal'); set['portal.main'] = sanitizeMain(b.main, { check: CHECK }); }
    if (!Object.keys(set).length) return err(res, 400, 'nothing to save');
    await col.updateOne({ _id: lead._id }, { $set: { ...set, updatedAt: now } });
    return res.status(200).json({ ok: true, ...(set['portal.layout'] ? { layout: set['portal.layout'] } : {}), ...(set['portal.look'] ? { look: set['portal.look'] } : {}), ...(set['portal.main'] ? { main: set['portal.main'] } : {}) });
  }
  if (op === 'reset') {
    /* Reset to default: the stored layout goes, nothing else; the default is drawn from the modules on every read. */
    await col.updateOne({ _id: lead._id }, { $unset: { [b.which === 'main' ? 'portal.main.layout' : 'portal.layout']: '' }, $set: { updatedAt: now } });
    return res.status(200).json({ ok: true, layout: b.which === 'main' ? defaultMain().layout : layoutOf({ ...lead, portal: { ...(lead.portal || {}), layout: null } }) });
  }
  /* The rest act on the account: `id` is the home lead. A linked lead is never a home (no third level). */
  if (lead.portal?.homeId) return err(res, 409, 'That business sits under another client. Open that client to add a business.');
  const ids = businessIds(lead);
  if (op === 'link') {
    let target = null;
    if (b.create && typeof b.create === 'object') {
      const business = str(b.create.business, 120); const name = str(b.create.name, 80);
      if (!business) return err(res, 400, 'a business name is needed');
      if (ids.length >= MAX_BUSINESSES) return err(res, 409, `At most ${MAX_BUSINESSES} businesses on one account.`);
      /* A linked business is never a lead (portal fixes, M2): it is made at the home's stage, so under a client it is a client
         from its first write, clientSince stamped, and no dial list, triage, score or deal count ever sees it. */
      const settled = ['client', 'won'].includes(String(lead.stage || ''));
      const doc = { business, askFor: name, stage: settled ? 'client' : (str(lead.stage, 20) || 'lead'), callStatus: 'new', ...(settled ? { clientSince: now.toISOString(), clientStatus: 'active' } : {}), source: 'portal', checklists: [], createdAt: now, updatedAt: now, portal: { homeId: String(lead._id), shown: true } };
      const r = await col.insertOne(doc);
      target = { _id: r.insertedId, ...doc };
    } else {
      target = await find(col, b.leadId);
      if (!target) return err(res, 404, 'not found');
      if (String(target._id) === String(lead._id)) return err(res, 409, 'That is this client.');
      if (codeIsSet(target)) return err(res, 409, 'That business has its own code, so it signs in on its own.');
      if (target.portal?.homeId && target.portal.homeId !== String(lead._id)) return err(res, 409, 'That business is already under another client.');
      if (businessIds(target).length > 1) return err(res, 409, 'That client has businesses of its own.');
      if (!ids.includes(String(target._id)) && ids.length >= MAX_BUSINESSES) return err(res, 409, `At most ${MAX_BUSINESSES} businesses on one account.`);
      await col.updateOne({ _id: target._id }, { $set: { 'portal.homeId': String(lead._id), 'portal.shown': true, updatedAt: now } });
    }
    const businesses = [...new Set([...ids, String(target._id)])];
    await col.updateOne({ _id: lead._id }, { $set: { 'portal.businesses': businesses, updatedAt: now } });
    return res.status(200).json({ ok: true, businesses, leadId: String(target._id), created: !!b.create });
  }
  const target = op === 'order' ? null : await find(col, b.leadId);
  if (op !== 'order' && (!target || target.portal?.homeId !== String(lead._id))) return err(res, 404, 'not found');
  if (op === 'unlink') {
    await col.updateOne({ _id: target._id }, { $set: { 'portal.homeId': '', 'portal.shown': false, updatedAt: now } });
    const businesses = ids.filter(x => x !== String(target._id));
    await col.updateOne({ _id: lead._id }, { $set: { 'portal.businesses': businesses, updatedAt: now } });
    return res.status(200).json({ ok: true, businesses });
  }
  if (op === 'shown') {
    await col.updateOne({ _id: target._id }, { $set: { 'portal.shown': b.shown === true, updatedAt: now } });
    return res.status(200).json({ ok: true, shown: b.shown === true });
  }
  if (op === 'order') {
    const asked = (Array.isArray(b.order) ? b.order : []).map(idStr).filter(Boolean);
    const rest = ids.slice(1);
    if (asked.length !== rest.length || !rest.every(x => asked.includes(x))) return err(res, 400, 'the order must name every business once');
    const businesses = [ids[0], ...asked];
    await col.updateOne({ _id: lead._id }, { $set: { 'portal.businesses': businesses, updatedAt: now } });
    return res.status(200).json({ ok: true, businesses });
  }
  return err(res, 400, 'unknown op');
}
