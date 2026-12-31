/* The portal builder, Rob's side, the pure half (/clients/:id/portal; docs/PORTAL-DESIGN.md, "The builder"). The page
 * (src/pages/AdminPortalBuilder.jsx) holds one draft per portal and saves it through call-leads' `action: 'portal'` ops; every
 * edit here is a plain function from one layout to the next, so nothing is written that sanitizeLayout would not keep, and
 * portal-blocks-test walks each one. The account is read off the records the CRM already holds: the home lead (the one with the
 * code) and the businesses linked under it (portal.homeId), never a second list. */
import { LAYOUT_CAPS, TAB_ICONS, BLOCK_TYPES, BUTTON_ACTIONS, CARD_REFS, CARD_LABEL, buttonActionOf, blockTypeOf, defaultMain, mainUntouched, layoutOf, lookOf, sanitizeLook, initialsFrom, hexColor, blockKindLine, tipKeyOf } from '../shared/portalBlocks.js';
import { codeIsSet, portalBrandHex, tourHas } from '../shared/portalModules.js';
import { sanitizeTour, tourLine, tourPlan } from '../shared/portalTour.js';
import { PORTAL_SWATCHES } from '../ui/tokens.js';

const uid = (p) => `${p}${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;
const clone = (x) => JSON.parse(JSON.stringify(x ?? null));
const sid = (v) => String(v ?? '');

/** The six swatches the details sheet offers beside the client's own brand colour (dark enough for white letters). */
export const SWATCHES = PORTAL_SWATCHES; // written once, in the token block

/** The account a record belongs to: { home, businesses: [{ id, lead, look, shown, home }], hasMain, focus }.
 *  The home is the record itself, or the client it is linked under. A business whose record is gone is left out. */
export function accountOf(leads, leadId) {
  const all = Array.isArray(leads) ? leads : [];
  const byId = (id) => all.find(l => sid(l?._id) === sid(id)) || null;
  const lead = byId(leadId);
  if (!lead) return null;
  const home = lead.portal?.homeId ? byId(lead.portal.homeId) : lead;
  if (!home) return null;
  const ids = Array.isArray(home.portal?.businesses) && home.portal.businesses.length ? home.portal.businesses.map(sid) : [sid(home._id)];
  if (ids[0] !== sid(home._id)) ids.unshift(sid(home._id));
  const businesses = [...new Set(ids)].map(id => byId(id)).filter(Boolean)
    .filter(l => sid(l._id) === sid(home._id) || l.portal?.homeId === sid(home._id))
    .map(l => ({ id: sid(l._id), lead: l, look: lookOf(l), shown: sid(l._id) === sid(home._id) || l.portal?.shown === true, home: sid(l._id) === sid(home._id) }));
  return { home, businesses, hasMain: businesses.length >= 2, focus: sid(lead._id) };
}

/** The walkthrough of one account as the record says it (PortalTour.jsx): { line, again }, or null for a client with no portal and
 *  for a business under someone else, whose walkthrough is the home lead's. The steps are the ones the door would ask, over the
 *  businesses they see; again is true once it has been started, finished or skipped. */
export function tourOfAccount(leads, lead, projects) {
  if (!lead?.portal?.token || lead.portal.homeId) return null;
  const acct = accountOf(leads, lead._id) || accountOf([lead], lead._id);
  const plan = tourPlan(acct.businesses.filter(b => b.shown).map(b => ({ id: b.id, ...tourHas(b.home ? lead : b.lead, projects || []) })));
  const had = sanitizeTour(lead.portal.tour);
  return { line: tourLine(had, plan.steps), again: !!(had?.startedAt || had?.finishedAt) };
}

/** Records Rob can put under this client: not the client, not deleted, not under someone else, no code of their own, no businesses of their own. */
export function linkable(leads, home) {
  const hid = sid(home?._id);
  return (Array.isArray(leads) ? leads : []).filter(l => l && !l.deleted && l.isTest !== true && sid(l._id) !== hid
    && !(l.portal?.homeId && l.portal.homeId !== hid) && !(l.portal?.homeId === hid)
    && !codeIsSet(l) && !(Array.isArray(l.portal?.businesses) && l.portal.businesses.length > 1));
}

/* ---- Drafts ---- */

/** A business's draft: its layout (today's tabs when Rob has not saved one) and its stored look. */
export const businessDraft = (lead) => { const l = layoutOf(lead); return { layout: { tabs: clone(l.tabs) }, look: sanitizeLook(lead?.portal?.look), custom: !!l.custom }; };
/** The Main portal's draft: the greeting, the line under it and its layout (the default until Rob saves one). */
export const mainDraft = (home) => { const m = home?.portal?.main || {}; const d = defaultMain(); const own = !!m.layout?.tabs?.length && !mainUntouched(m.layout); return { greet: String(m.greet || ''), intro: String(m.intro || ''), layout: clone(own ? m.layout : d.layout), custom: own, ...(m.tipsOn === false ? { tipsOn: false } : {}) }; };
/** What a save sends for a draft: the ops body for call-leads (op save). */
export const saveBody = (id, which, d) => (which === 'main'
  ? { action: 'portal', op: 'save', id, main: { greet: d.greet, intro: d.intro, layout: d.layout, ...(d.tipsOn === false ? { tipsOn: false } : {}) } }
  : { action: 'portal', op: 'save', id, layout: d.layout, look: d.look });
/** The part of a draft a save compares (custom is the server's word, not Rob's edit). */
export const draftKey = (d) => JSON.stringify(d ? { ...d, custom: undefined } : null);

/* ---- Tabs ---- */

export const canAddTab = (layout) => (layout?.tabs?.length || 0) < LAYOUT_CAPS.tabs;
export function addTab(layout, name = '') {
  if (!canAddTab(layout)) return layout;
  const n = layout.tabs.length + 1;
  const icon = TAB_ICONS.find(i => !layout.tabs.some(t => t.icon === i)) || 'star';
  return { ...layout, tabs: [...layout.tabs, { id: uid('t'), name: String(name || `Tab ${n}`).slice(0, LAYOUT_CAPS.tabName), icon, blocks: [] }] };
}
export const renameTab = (layout, tabId, set) => ({ ...layout, tabs: layout.tabs.map(t => (t.id === tabId ? { ...t, ...(set.name !== undefined ? { name: String(set.name).slice(0, LAYOUT_CAPS.tabName) } : {}), ...(set.icon && TAB_ICONS.includes(set.icon) ? { icon: set.icon } : {}) } : t)) });
/** A portal keeps at least one tab. */
export const deleteTab = (layout, tabId) => (layout.tabs.length <= 1 ? layout : { ...layout, tabs: layout.tabs.filter(t => t.id !== tabId) });

/* ---- Blocks ---- */

const tabOf = (layout, tabId) => layout?.tabs?.find(t => t.id === tabId) || null;
export const canAddBlock = (layout, tabId) => (tabOf(layout, tabId)?.blocks?.length || 0) < LAYOUT_CAPS.blocks;
/** How many blocks a tab holds before the builder says so (portal next): advice, never a limit (LAYOUT_CAPS.blocks is the limit). */
export const EASY_BLOCKS = 6;
export const tabIsLong = (layout, tabId) => (tabOf(layout, tabId)?.blocks?.length || 0) > EASY_BLOCKS;
const onTab = (layout, tabId, fn) => ({ ...layout, tabs: layout.tabs.map(t => (t.id === tabId ? { ...t, blocks: fn(t.blocks) } : t)) });

/** A new block of a type, with what it needs to survive the sanitizer (a heading has words, a button has an action). */
export function newBlock(type, extra = {}) {
  const b = { id: uid('b'), type, title: '', text: '', label: '', action: '', url: '', ref: '', ...extra };
  if (type === 'heading' && !b.title) b.title = 'A new part';
  if (type === 'text' && !b.text) b.text = 'A few words for them.';
  if (type === 'button' && !b.action) { b.action = 'message'; b.label = b.label || buttonActionOf('message').word; }
  if (type === 'card' && !CARD_REFS.includes(b.ref)) b.ref = 'meetings';
  if (type === 'steps' && !(Array.isArray(b.steps) && b.steps.length >= 2)) { b.steps = ['Getting started', 'In the works', 'Done']; b.current = 0; } // portal fixes, M2
  return b;
}
export const addBlock = (layout, tabId, block) => (canAddBlock(layout, tabId) ? onTab(layout, tabId, bs => [...bs, block]) : layout);
export const updateBlock = (layout, tabId, blockId, set) => onTab(layout, tabId, bs => bs.map(b => (b.id === blockId ? { ...b, ...set } : b)));
export const removeBlock = (layout, tabId, blockId) => onTab(layout, tabId, bs => bs.filter(b => b.id !== blockId));
/** Up (-1) or down (+1) one place; the ends stay put. */
export function moveBlock(layout, tabId, blockId, d) {
  return onTab(layout, tabId, bs => { const i = bs.findIndex(b => b.id === blockId); const j = i + d; if (i < 0 || j < 0 || j >= bs.length) return bs; const n = [...bs]; [n[i], n[j]] = [n[j], n[i]]; return n; });
}
/** Changing a button's action: the words follow when Rob had not changed them, and what the old action needed goes. */
export function setAction(b, action) {
  const was = buttonActionOf(b.action); const next = buttonActionOf(action);
  if (!next) return b;
  const label = !b.label || b.label === was?.word ? next.word : b.label;
  return { ...b, action, label, url: next.needs === 'url' || next.needs === 'url?' ? b.url : '', ref: next.needs === 'form' || next.needs === 'business' || next.needs === 'phone?' ? (was?.needs === next.needs ? b.ref : '') : '' };
}

/** What a block still needs before it can be saved, in Rob's words, or ''. A block that is not ready is kept in the draft and
 *  named on its row; the sanitizer drops it from what she sees until it is. */
export function blockNeeds(b) {
  if (b.type === 'heading' && !String(b.title || '').trim()) return 'Needs a title';
  if (b.type === 'text' && !String(b.text || '').trim()) return 'Needs words';
  if (b.type === 'picture' && !String(b.url || '').trim()) return 'Needs a picture';
  if (b.type === 'form' && !b.ref) return 'Pick a form';
  if (b.type === 'button') {
    const a = buttonActionOf(b.action);
    if (!a) return 'Pick what it does';
    if (a.needs === 'url' && !/^https:\/\//i.test(String(b.url || ''))) return 'Needs a link';
    if ((a.needs === 'form' || a.needs === 'business') && !b.ref) return a.needs === 'form' ? 'Pick a form' : 'Pick a business';
  }
  return '';
}

/* Unready blocks say so (portal fixes, M2): what would keep a block from drawing on their side, said as what it waits for, and
   the one fix where there is one (review: make the review link, files: add a Drive folder, form: pick a form, call: book a call).
   Their side never fakes content; this only tells Rob why it is missing. liveCards null (the Main portal) skips the card checks. */
const CARD_WAIT = { review: ['there is a review link', 'review'], files: ['a Drive folder is added', 'files'], meetings: ['a call is booked', 'call'], pay: ['an invoice is due', ''], approvals: ['there is something to approve', ''], book: ['your open times are set', ''] };
export function blockHidden(b, { liveCards = null, forms = [] } = {}) {
  if (!b) return null;
  const live = (id) => !Array.isArray(liveCards) || liveCards.includes(id);
  const wait = (id) => { const w = CARD_WAIT[id] || ['there is something on it to show', '']; return { why: w[0], fix: w[1] }; };
  if (b.type === 'card') return live(b.ref) ? null : wait(b.ref);
  if (b.type === 'form' || (b.type === 'button' && b.action === 'form')) {
    const f = forms.find(x => x.id === b.ref);
    if (!b.ref || !f) return { why: 'a form is picked', fix: 'form' };
    /* Inline forms job: a draft is no longer hidden; placing it here opens it in their app (formOpenToClient on the server). */
    return null;
  }
  if (b.type === 'button') {
    if (b.action === 'review') return live('review') ? null : wait('review');
    if (b.action === 'pay') return live('pay') ? null : wait('pay');
    if (b.action === 'approve') return live('approvals') ? null : wait('approvals');
    if (b.action === 'request') return live('book') ? null : wait('book');
  }
  return null;
}

/** A row in Rob's list: { title, kind, needs }. A live card the client would not see right now says Empty right now. */
export function blockRow(b, { liveCards = null, forms = [], businesses = [] } = {}) {
  const t = blockTypeOf(b.type);
  let title = String(b.title || '').trim();
  if (!title) {
    if (b.type === 'card') title = CARD_LABEL[b.ref] || 'Card';
    else if (b.type === 'text') title = String(b.text || '').trim().split('\n')[0].slice(0, 120) || 'Text';
    else if (b.type === 'button') title = b.label || buttonActionOf(b.action)?.word || 'Button';
    else if (b.type === 'form') title = forms.find(f => f.id === b.ref)?.title || 'A form';
    else title = t?.label || b.type;
  }
  if (b.type === 'button' && b.action === 'business') { const biz = businesses.find(x => x.id === b.ref); if (biz && !b.title) title = `${b.label || 'Open'}: ${biz.look.short}`; }
  const hidden = blockHidden(b, { liveCards, forms });
  const empty = !!hidden;
  return { title, kind: blockKindLine(b), icon: t?.icon || 'LayersThree01', needs: blockNeeds(b), empty, hidden };
}

/** The Add a block sheet's two groups (Main portal blocks only on Main). */
export function blockGroups(which) {
  const list = BLOCK_TYPES.filter(t => !t.main || which === 'main');
  return [{ id: 'yours', label: 'Your blocks', types: list.filter(t => t.group === 'yours') }, { id: 'live', label: 'Live blocks', types: list.filter(t => t.group === 'live') }];
}
/** The When she taps it choices: every action, Open a business only on Main. */
export const actionOptions = (which) => BUTTON_ACTIONS.filter(a => a.id !== 'business' || which === 'main').map(a => ({ id: a.id, label: a.label }));
export const cardOptions = () => CARD_REFS.map(id => ({ id, label: CARD_LABEL[id] || id }));

/* ---- Look ---- */

/** The look the details sheet starts from, with what she would see today in the placeholders. */
export function lookFields(lead, look) {
  const shown = lookOf({ ...lead, portal: { ...(lead?.portal || {}), look } });
  return { short: look.short, initials: look.initials, color: look.color, status: look.status, placeholder: { short: shown.short, initials: initialsFrom(look.short || shown.short), status: 'Getting started' }, badge: { ...shown } };
}
export const swatchesFor = (lead) => { const own = hexColor(portalBrandHex(lead) || ''); return own && !SWATCHES.includes(own) ? [...SWATCHES, own] : SWATCHES; };

/* ---- Tips (inline forms job) ---- */

/** Whether Show tips is on for a draft: the Main portal's own flag, a business's on its look. Stored only as false. */
export const tipsOnOf = (which, d) => (which === 'main' ? d?.tipsOn !== false : d?.look?.tipsOn !== false);
/** The draft with Show tips switched: off writes tipsOn false, on takes the key away (on is the default). */
export function setTipsOn(which, d, on) {
  if (which === 'main') { const { tipsOn: _drop, ...rest } = d; return on ? rest : { ...rest, tipsOn: false }; }
  const { tipsOn: _gone, ...look } = d.look || {};
  return { ...d, look: on ? look : { ...look, tipsOn: false } };
}
/** Whether any block on the portal has Rob's own tip (Reset tips has something to do). */
export const hasOwnTips = (layout) => (layout?.tabs || []).some(t => (t.blocks || []).some(b => !!b.tip));
/** Reset tips: every block's own tip taken away, each back to its stock tip. */
export const resetTips = (layout) => ({ ...layout, tabs: (layout?.tabs || []).map(t => ({ ...t, blocks: (t.blocks || []).map(b => { const { tip: _t, ...rest } = b; return rest; }) })) });
/** The stock tip key a block shows when Rob wrote none ('' none): an ask form reads the ask's tip. */
export const stockTipKey = (b, forms = []) => tipKeyOf(b, { ask: b?.type === 'form' && forms.some(f => f.id === b.ref && f.kind === 'ask') });

/* ---- Templates ---- */

export const templatesFor = (templates, which) => (Array.isArray(templates) ? templates : []).filter(t => (which === 'main' ? t.kind === 'main' : t.kind !== 'main'));
/** A template copied onto a portal: new ids, so nothing is linked. */
export function fromTemplate(t) {
  return { tabs: (t?.layout?.tabs || []).map(tab => ({ ...tab, id: uid('t'), blocks: (tab.blocks || []).map(b => ({ ...b, id: uid('b') })) })) };
}
export const asTemplate = (name, which, layout, existing = []) => [...(Array.isArray(existing) ? existing : []), { id: uid('tpl'), name: String(name || '').trim().slice(0, LAYOUT_CAPS.templateName), kind: which === 'main' ? 'main' : 'business', layout: clone(layout) }].slice(-LAYOUT_CAPS.templates);

/* ---- Preview ---- */

/** The preview path for what is selected (null when it cannot preview): the Main portal at the root, a business under /b/ when there is a Main portal, a tab
 *  that is not the first under /t/ (a built layout) or its own name (today's tabs). */
export function previewRel(acct, which, layout, tabId, custom = false) {
  if (!acct) return null;
  const tabs = layout?.tabs || [];
  const i = Math.max(0, tabs.findIndex(t => t.id === tabId));
  custom = which === 'main' || !!custom;
  const tabPart = i === 0 ? '' : custom ? `/t/${tabs[i].id}` : `/${tabs[i].id}`;
  if (which === 'main') return tabPart;
  const biz = acct.businesses.find(b => b.id === which);
  if (!biz || !biz.shown) return null; // a hidden business does not open in her app, so it does not preview
  return acct.hasMain ? `/b/${encodeURIComponent(which)}${tabPart}` : tabPart;
}

/* The Steps block's edits (portal fixes, M2): labels kept to two to eight, the current step kept inside them. A block with lines
   (preview exact job, contract 7: one line per step, at most 160 characters) keeps them aligned to the steps; a block without
   any gets none, so an old block's edit is exactly what it was. */
const STEP_LINE = LAYOUT_CAPS.stepLine || 160;
/** The block's lines, one per step ('' where Rob wrote none). */
export const stepLinesOf = (b) => (Array.isArray(b?.steps) ? b.steps : []).map((_, i) => (Array.isArray(b?.lines) ? String(b.lines[i] ?? '') : ''));
export function stepsSet(b, { steps, current, lines } = {}) {
  const list = (Array.isArray(steps) ? steps : Array.isArray(b?.steps) ? b.steps : []).map(x => String(x ?? '').slice(0, 40)).slice(0, 8);
  const n = Math.trunc(Number(current ?? b?.current ?? 0));
  const out = { steps: list, current: Math.min(Math.max(Number.isFinite(n) ? n : 0, 0), Math.max(list.length - 1, 0)) };
  const src = Array.isArray(lines) ? lines : Array.isArray(b?.lines) ? b.lines : null;
  if (src) out.lines = list.map((_, i) => String(src[i] ?? '').slice(0, STEP_LINE));
  return out;
}
/** Add a step at the end: its label, and an empty line beside it when the block has lines. */
export function stepAdd(b) {
  const steps = Array.isArray(b?.steps) ? b.steps : [];
  return stepsSet(b, { steps: [...steps, `Step ${steps.length + 1}`], lines: Array.isArray(b?.lines) ? [...stepLinesOf(b), ''] : undefined });
}
/** Take step i out: its line goes with it, and the current step stays on the same label where it can. */
export function stepRemove(b, i) {
  const steps = Array.isArray(b?.steps) ? b.steps : [];
  const cur = Number(b?.current) || 0;
  return stepsSet(b, { steps: steps.filter((_, j) => j !== i), current: cur > i ? cur - 1 : cur, lines: Array.isArray(b?.lines) ? stepLinesOf(b).filter((_, j) => j !== i) : undefined });
}
/** Write step i's line. */
export const stepLineSet = (b, i, v) => stepsSet(b, { lines: stepLinesOf(b).map((x, j) => (j === i ? String(v ?? '') : x)) });
