/* Forms shared by link (portal fixes, M3; docs/FORMS-CONTRACT.md, "Shared by link"). A collect form with a consent question can be
 * opened by people the client sends a link and a PIN to (her team): app.visualizeclients.com/f/:token, no session.
 *
 * The share lives on the form as share { on, token, version, pinRequired, pinEnc, clientCanManage, createdAt, rotatedAt }:
 *   token     22 characters of base64url, minted here and nowhere else; never a portal token, and it opens this form's share door only.
 *   pinEnc    the four digit PIN under AES-256-GCM with a key derived from SESSION_SECRET (the Gmail and Calendar tokens' way). It
 *             is in no response, log, push, email or backup: Rob's admin read and the client's own session read get the digits
 *             (shareView withPin), never pinEnc itself. A PIN is minted (never a weak one, src/shared/clientCode.js) or, from Rob, typed.
 *   version   bumped by a new link and by a new PIN, which signs out every vz_form cookie at once.
 *
 * The vz_form cookie is `${formId}.${version}.${expiresAt}.${hmac}`, the hmac SHA-256 with SESSION_SECRET over
 * `form:${formId}:${version}:${expiresAt}`, so it never verifies as vz_client, the admin's or the caller's; 30 minutes, HttpOnly,
 * Secure, SameSite=Lax, Path=/api/app. It opens one form's share_submit and nothing else.
 *
 * A link response is { via: 'link', senderName, answers, consent, createdAt, seenAt } in form_responses: one group, no upload,
 * no server draft, the consent ticked, 200 per form. Its pushes carry no answer text and no name. */
import crypto from 'crypto';
import { sessionSecret, adminOrigin } from './config.js';
import { codeShape, isWeakCode } from './clientCode.js';
import { sanitizeAnswers, FORM_CAPS, okEstimate } from './formFields.js';
import { idOf, formSenders, firstNameOf, tellClient } from './forms.js';
import { safeUrl } from './url.js';
import { lookOf } from './portalBlocks.js';
import { CLIENT_APP_BASE } from './portalModules.js';
import { appBase } from './clientDevices.js';
import { clientQuiet, clock } from './plannerPush.js';
import { testStamp } from './testClient.js';

export const SHARE_COOKIE = 'vz_form';
export const SHARE_MINUTES = 30;
export const LINK_RESPONSES = 200;       // link responses per form
export const PIN_WRONG_LOCK = 5;         // five wrong on one link from one address: fifteen minutes
export const PIN_LOCK_MS = 15 * 60 * 1000;
export const SHARE_SECRET_KEYS = ['pinEnc'];
export const NOT_OPEN = "This link isn't open";
const NAME_MAX = 80;

/* The token, the PIN and the sealed PIN. */
export const mintShareToken = () => crypto.randomBytes(16).toString('base64url');
export const shareTokenStr = (v) => { const t = String(v ?? '').trim(); return /^[A-Za-z0-9_-]{22}$/.test(t) ? t : ''; };
export function mintPin() {
  for (;;) { const p = String(crypto.randomInt(0, 10000)).padStart(4, '0'); if (!isWeakCode(p)) return p; }
}
const pinKey = () => crypto.createHash('sha256').update(`formpin:${sessionSecret()}`).digest();
export function encryptPin(pin) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', pinKey(), iv);
  const enc = Buffer.concat([c.update(String(pin), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64url')}.${enc.toString('base64url')}.${c.getAuthTag().toString('base64url')}`;
}
export function decryptPin(stored) {
  try {
    const [v, iv, enc, tag] = String(stored || '').split('.');
    if (v !== 'v1' || !iv || !enc || !tag) return '';
    const d = crypto.createDecipheriv('aes-256-gcm', pinKey(), Buffer.from(iv, 'base64url')); d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}
/** Constant time over equal length digests, whatever was typed. */
export function pinMatches(stored, given) {
  const want = decryptPin(stored);
  const h = (s) => crypto.createHmac('sha256', sessionSecret()).update(`pin:${s}`).digest();
  const a = h(codeShape(given) || 'none'); const b = h(want || 'unset');
  return !!want && crypto.timingSafeEqual(a, b);
}

/* The cookie. */
const hmac = (value) => crypto.createHmac('sha256', sessionSecret()).update(String(value)).digest('base64url');
const idShape = (v) => (/^[A-Za-z0-9_-]{1,64}$/.test(String(v ?? '')) ? String(v) : '');
const versionOf = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 ? n : 0; };
const payload = (id, v, exp) => `form:${id}:${v}:${exp}`;
export function signForm(formId, version, minutes = SHARE_MINUTES) {
  const id = idShape(formId); const v = String(versionOf(version) || 1);
  const exp = String(Date.now() + minutes * 60000);
  return `${id}.${v}.${exp}.${hmac(payload(id, v, exp))}`;
}
export const formCookie = (value, minutes = SHARE_MINUTES) => `${SHARE_COOKIE}=${value}; Path=/api/app; HttpOnly; Secure; SameSite=Lax; Max-Age=${value ? minutes * 60 : 0}`;
function readCookie(req, name) {
  for (const part of String(req.headers?.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) { try { return decodeURIComponent(v.join('=')); } catch { return null; } }
  }
  return null;
}
/** { formId, version } from a valid, unexpired vz_form cookie, else null. No database. */
export function verifyForm(req) {
  const token = readCookie(req, SHARE_COOKIE);
  if (!token) return null;
  const [id, version, exp, sig, ...rest] = token.split('.');
  if (!idShape(id) || !versionOf(version) || !exp || !sig || rest.length) return null;
  if (!(Number(exp) > Date.now())) return null;
  const a = Buffer.from(sig); const b = Buffer.from(hmac(payload(id, version, exp)));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? { formId: id, version: versionOf(version) } : null;
}

/* What a form must be to be shared, and what a link responder may fill in. */
const consentField = (form) => (Array.isArray(form?.fields) ? form.fields : []).find(f => f.type === 'checks' && f.required && Array.isArray(f.options) && f.options.length === 1) || null;
export const hasConsent = (form) => !!consentField(form);
/** Only a collect form with a consent question, not deleted and not closed. A change request form is never shared. */
export const shareable = (form) => !!form && form.mode === 'collect' && form.deleted !== true && form.status !== 'closed' && hasConsent(form);
export function consentOf(form, group) {
  const f = consentField(form);
  return !!(f && group && Array.isArray(group[f.id]) && group[f.id].includes(f.options[0]));
}
/** The form a responder fills in: one group, no upload question. */
export const shareForm = (form) => ({ ...form, allowRepeat: false, fields: (Array.isArray(form?.fields) ? form.fields : []).filter(f => f.type !== 'file') });
const responderForm = (form) => { const f = shareForm(form); return { title: f.title, intro: f.intro || '', fields: f.fields }; };
export const shareLink = (token) => (shareTokenStr(token) ? `${CLIENT_APP_BASE}/f/${token}` : '');

/** The share as Rob or the client reads it; the digits only with withPin, pinEnc never. */
export function shareView(share, { withPin = false } = {}) {
  const s = share && typeof share === 'object' ? share : {};
  const out = { on: !!s.on, link: s.on ? shareLink(s.token) : '', pinRequired: s.pinRequired !== false, clientCanManage: !!s.clientCanManage, createdAt: String(s.createdAt || ''), rotatedAt: String(s.rotatedAt || '') };
  if (withPin) out.pin = s.pinEnc ? decryptPin(s.pinEnc) : '';
  return out;
}
/** A form as the admin route answers it: share swapped for its view (the digits only on one form's own read). */
export function adminForm(form, { withPin = false } = {}) {
  if (!form) return form;
  const { share, ...rest } = form;
  return { ...rest, id: String(form._id), ...(share ? { share: shareView(share, { withPin }) } : {}) };
}

/** One change to a share: { share } to $set, or { error, status }. who is 'rob' or 'client'; the client may turn it on or off and
 *  ask for a new PIN, and only while Rob lets her manage it. */
export function shareOp(form, op, value, { who = 'rob', now = Date.now() } = {}) {
  const at = new Date(now).toISOString();
  const s = form?.share && typeof form.share === 'object' ? { ...form.share } : null;
  if (who === 'client' && (!s || !s.clientCanManage || !['on', 'off', 'pin'].includes(op))) return { status: 404, error: 'not found' };
  if (op === 'on') {
    if (!shareable(form)) return { status: 409, error: form?.mode !== 'collect' ? 'Only a form that collects answers can be shared.' : 'Add an "Okay to post" question first.' };
    const next = s || { pinRequired: true, clientCanManage: false, createdAt: at, rotatedAt: '', version: 1 };
    return { share: { ...next, on: true, token: shareTokenStr(next.token) || mintShareToken(), version: versionOf(next.version) || 1, pinEnc: next.pinEnc || encryptPin(mintPin()), createdAt: next.createdAt || at } };
  }
  if (!s) return { status: 409, error: 'Turn the link on first.' };
  if (op === 'off') return { share: { ...s, on: false } };
  if (op === 'pinRequired') return { share: { ...s, pinRequired: !!value } };
  if (op === 'manage') return { share: { ...s, clientCanManage: !!value } };
  if (op === 'link') return { share: { ...s, token: mintShareToken(), version: versionOf(s.version) + 1, rotatedAt: at } };
  if (op === 'pin') {
    let pin = '';
    if (who === 'rob' && value !== undefined && value !== null && value !== '') {
      pin = codeShape(value);
      if (!pin) return { status: 400, error: 'four digits' };
      if (isWeakCode(pin)) return { status: 400, error: 'That PIN is too easy to guess. Pick another.' };
    }
    return { share: { ...s, pinEnc: encryptPin(pin || mintPin()), version: versionOf(s.version) + 1, rotatedAt: at } };
  }
  return { status: 400, error: 'unknown share change' };
}

/* The public door's half (api/_routes/app-public.js: share_open, share_pin, share_submit). */
const LEAD_PROJ = { projection: { isTest: 1, business: 1, askFor: 1, deleted: 1, stage: 1, portal: 1, showcase: 1, brand: 1 } };
/** The form and its business behind a share token, or null for every token that is not open: unknown, rotated, off, closed,
 *  deleted, a change form, no consent question, or a business that is gone. */
export async function shareTarget(db, token) {
  const t = shareTokenStr(token);
  if (!t) return null;
  const form = await db.collection('forms').findOne({ 'share.token': t, deleted: { $ne: true } });
  if (!form || form.share?.on !== true || form.share.token !== t || !shareable(form)) return null;
  const leadId = idOf(form.leadId);
  const lead = leadId ? await db.collection('call_leads').findOne({ _id: leadId }, LEAD_PROJ) : null;
  if (!lead || lead.deleted === true) return null;
  const homeId = lead.portal?.homeId ? idOf(lead.portal.homeId) : null;
  const home = homeId ? await db.collection('call_leads').findOne({ _id: homeId }, LEAD_PROJ) : lead;
  return { form, lead, home: home || lead };
}
const unlocked = (req, form) => { const c = verifyForm(req); return !!c && c.formId === String(form._id) && c.version === versionOf(form.share?.version); };
export const linkCount = (db, form) => db.collection('form_responses').countDocuments({ formId: String(form._id), via: 'link' });

/** share_open's answer: the business look, the title, whether a PIN is asked, and the questions once nothing more is asked. */
export async function shareOpenView(db, req, target, { unlocked: justNow = false } = {}) {
  const { form, lead, home } = target;
  const look = lookOf(lead);
  const open = form.share.pinRequired === false || justNow || unlocked(req, form);
  const full = (await linkCount(db, form)) >= LINK_RESPONSES;
  return {
    title: String(form.title || ''), business: String(look.short || lead.showcase?.displayName || lead.business || '').slice(0, 120), // the name Rob set in Business details, the badge's own
    look: { short: look.short, initials: look.initials, color: look.color, ...(look.logo ? { logo: look.logo } : {}) },
    sharedBy: firstNameOf(home) || firstNameOf(lead) || '', estimateMin: okEstimate(form.estimateMin), pin: !open, full,
    form: open && !full ? responderForm(form) : null,
  };
}
const oneLine = (v, max) => String(v ?? '').replace(/<\/?[a-z!][^>]*>/gi, '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const RESPONDER_CHECK = { url: (v) => safeUrl(v, FORM_CAPS.link), file: () => '' };

/** share_submit's write: { ok, status, error, missing }. The answers go through sanitizeAnswers on the share form alone. */
export async function shareSubmit(db, req, target, body, now = clock.now()) {
  const { form, lead } = target;
  if (form.share.pinRequired !== false && !unlocked(req, form)) return { ok: false, status: 401, error: 'pin' };
  const senderName = oneLine(body?.senderName, NAME_MAX);
  const f = shareForm(form);
  const a = sanitizeAnswers(f, [body?.answers], { strict: true, check: RESPONDER_CHECK });
  const missing = [...(senderName ? [] : [{ group: 0, field: 'senderName', label: 'Your name' }]), ...a.missing];
  if (missing.length) return { ok: false, status: 400, error: 'answer the questions marked required', missing };
  const consent = consentOf(f, a.groups[0]);
  if (!consent) return { ok: false, status: 400, error: 'answer the questions marked required', missing: [{ group: 0, field: consentField(f)?.id || '', label: 'Consent' }] };
  if ((await linkCount(db, form)) >= LINK_RESPONSES) return { ok: false, status: 409, error: 'full' };
  const at = new Date(now).toISOString();
  await db.collection('form_responses').insertOne({ formId: String(form._id), leadId: String(lead._id), formTitle: form.title, mode: 'collect', via: 'link', senderName, answers: a.groups, consent, draft: false, submittedAt: at, roundUsed: null, requests: [], seenAt: '', ...await testStamp(db, lead._id), createdAt: at, updatedAt: at });
  await db.collection('forms').updateOne({ _id: form._id }, { $set: { lastLinkAt: at } });
  const biz = String(lead.showcase?.displayName || lead.business || 'a client').slice(0, 80);
  const noun = /testimonial/i.test(String(form.title || '')) || form.templateId === 'testimonials' ? 'testimonial' : 'answer';
  /* No answer text and no name in either push: the title says what came in and for whom. */
  try { await formSenders.rob(db, { title: `New ${noun} for ${biz}`, body: 'From a shared link. Open the form to read it.', url: `${adminOrigin()}/clients/${encodeURIComponent(String(lead._id))}/forms/${encodeURIComponent(String(form._id))}`, category: 'client', test: lead.isTest === true, tag: `form-link-${String(form._id)}` }); } catch { /* stored */ }
  /* The client: her devices are the account's (the home lead's), it opens the business the form is for, nothing goes while I hide that
   * business from her, and the client quiet hours hold, the planner's rule. */
  if (!clientQuiet(now)) {
    try { await tellClient(db, lead._id, (l) => (appBase(l) ? '' : '/'), { title: `New ${noun} from your team`, body: 'Open the app to read it.', tag: `form-link-${String(form._id)}` }); } catch { /* stored */ }
  }
  return { ok: true, line: 'Sent. Thank you.' };
}

/** What the client's portal reads of one collect form: the count, how many came by link, the newest rows, and the share
 *  without its PIN (share_view_pin reads the digits). */
const firstOfType = (form, g, type) => (form.fields || []).filter(f => f.type === type).map(f => g?.[f.id]).find(v => typeof v === 'string' && v.trim());
export function collectedOf(form, rows) {
  const mine = rows.filter(r => r.formId === String(form._id));
  const out = mine.slice(0, 20).map(r => {
    const g = Array.isArray(r.answers) ? r.answers[0] || {} : {};
    const quote = String(firstOfType(form, g, 'long') || '').split('\n')[0].slice(0, 160);
    const name = String(firstOfType(form, g, 'short') || (r.via === 'link' ? r.senderName : '') || '').slice(0, 80);
    return { id: String(r._id), name, quote, from: r.via === 'link' ? String(r.senderName || '').slice(0, NAME_MAX) : '', at: String(r.submittedAt || '') };
  });
  return { count: mine.length, team: mine.filter(r => r.via === 'link').length, rows: out };
}
