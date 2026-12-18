#!/usr/bin/env node
/* Custom forms (custom forms job; docs/FORMS-CONTRACT.md) against the real handlers, and the schema module's pure half.
 *   1. the schema      the mirror byte for byte, sanitizeForm (caps, types, the mode's switches), sanitizeAnswers (the field
 *                      whitelist, required, the Testimonials consent, links through safeUrl, uploads on the studio's cloud only,
 *                      repeat groups), requestsFromAnswers (collect makes none), the seven templates, the round line, prefill
 *   2. Rob's route     admin only, a form from a template, PATCH through sanitizeForm, sent only through ?a=sent, the list and
 *                      its counts, the preview, the soft delete, the requests list
 *   3. the door        a session or 401 (a token alone too), another client's form and a draft 404, form_get home, a draft
 *                      saved and resumed, a change form's send (requests, one task each in Requests, the round with its log,
 *                      Rob's push with no answer text), an extra round, a collect form (no request, no round, one Read task),
 *                      the limiter, the body cap
 *   4. the sync        Done finishes the task, a ticked task finishes the request (the lead PATCH), Need more info pushes the
 *                      client with no text, the reply, the portal's Ask for a change as a one change row
 *   5. the reminder    the day before at 9:00 New York, once per form, never twice
 *   node scripts/forms-test.mjs        (FORMS_ROOT=<copy> reads the code from a copy, for scripts/forms-guard-proof.mjs) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = process.env.FORMS_ROOT ? path.resolve(process.env.FORMS_ROOT) : repoRoot;
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const section = (t) => console.log(`\n${t}`);
const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, send(p) { this._body = String(p); try { this._json = JSON.parse(this._body); } catch { this._json = null; } this.headersSent = true; return this; }, end() { return this; } });

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'forms-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(ROOT, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__rob ||= []).push({ ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__client ||= []).push({ leadId: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { (globalThis.__emails ||= []).push(1); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'test-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _reset, getDb } = await load('_lib/mongo.js');
const adminIndex = (await load('admin/index.js')).default;
const showcase = (await load('showcase.js')).default;
const { signSession } = await load('_lib/auth.js');
const F = await load('_lib/formFields.js');
const L = await load('_lib/forms.js');
const cookie = `vz_admin=${signSession()}`;
const db = await getDb();
const admin = async (method, query = {}, body, withCookie = true) => { const req = { method, query: { r: 'forms', ...query }, body, headers: withCookie ? { cookie } : {}, url: '/api/admin/index?r=forms', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
const leadsPatch = async (body) => { const req = { method: 'PATCH', query: { r: 'call-leads' }, body, headers: { cookie }, url: '/api/admin/index?r=call-leads', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
const signIn = clientSignIn({ load, stores: _stores });
let ipN = 1;
const door = async (body, c, query = {}) => { const req = { method: 'POST', query: { r: 'portal', ...query }, body, headers: { ...(c ? { cookie: c } : {}), 'x-forwarded-for': `198.51.100.${(ipN++ % 200) + 1}` }, url: '/api/portal', socket: {} }; const res = fakeRes(); await showcase(req, res); return res; };
const rob = () => (globalThis.__rob ||= []); const client = () => (globalThis.__client ||= []);
const CLOUD = 'https://res.cloudinary.com/vzcloud/image/upload/v1/shot.png';

/* 1. the schema */
section('1. the schema module');
ok(fs.readFileSync(path.join(ROOT, 'src/shared/formFields.js'), 'utf8') === fs.readFileSync(path.join(ROOT, 'api/_lib/formFields.js'), 'utf8'), 'api/_lib/formFields.js mirrors src/shared/formFields.js byte for byte');
ok(F.FIELD_TYPE_IDS.length === 10 && ['short', 'long', 'choice', 'checks', 'date', 'link', 'file', 'page', 'color', 'priority'].every(t => F.FIELD_TYPE_IDS.includes(t)), 'ten field types');
const many = F.sanitizeForm({ title: 'x'.repeat(500), mode: 'collect', usesRound: true, fields: Array.from({ length: 40 }, (_, i) => ({ id: 'a', type: i % 2 ? 'short' : 'nope', label: 'L'.repeat(400) })) });
ok(many.title.length === F.FORM_CAPS.title, 'a title is capped');
ok(many.usesRound === false, 'a collect form never counts as a round');
ok(many.fields.length <= F.FORM_CAPS.fields && many.fields.every(f => f.type === 'short'), 'unknown field types are dropped, at most thirty questions');
ok(new Set(many.fields.map(f => f.id)).size === many.fields.length, 'question ids are made unique');
ok(many.fields.every(f => f.label.length <= F.FORM_CAPS.label), 'a label is capped');
ok(F.sanitizeForm({ mode: 'bogus' }).mode === 'change', 'an unknown mode falls back');
ok(F.FORM_TEMPLATES.length === 7, 'seven templates');
const modes = Object.fromEntries(F.FORM_TEMPLATES.map(t => [t.id, `${t.mode}:${!!t.usesRound}:${!!t.allowRepeat}`]));
ok(modes['website-change'] === 'change:true:true' && modes['brand-intake'] === 'collect:false:false' && modes['content-request'] === 'change:false:true' && modes['design-feedback'] === 'change:true:true' && modes['print-order'] === 'collect:false:false' && modes['files-needed'] === 'collect:false:false' && modes.testimonials === 'collect:false:true', 'each template has its mode, round and repeat');
const T = F.formFromTemplate('testimonials');
const consent = T.fields.find(f => f.label === 'Okay to post this on the website?');
ok(consent && consent.type === 'checks' && consent.required && consent.options.length === 1, 'Testimonials asks Okay to post this on the website? as a required box');
ok(T.fields.some(f => f.label === 'Name or initials to show') && T.fields.some(f => f.label === 'What changed for you?') && T.fields.some(f => f.label === 'Which service?') && T.fields.some(f => f.label === 'Star rating'), 'Testimonials has its five questions');
const tName = T.fields.find(f => f.label === 'Name or initials to show').id; const tWhat = T.fields.find(f => f.label === 'What changed for you?').id;
let a = F.sanitizeAnswers(T, [{ [tName]: 'J.R.', [tWhat]: 'More calls' }], { strict: true, check: L.ANSWER_CHECK });
ok(!a.ok && a.missing.some(m => m.field === consent.id), 'a testimonial without the consent box is refused');
ok([[], ['No'], false, ''].every(v => { const x = F.sanitizeAnswers(T, [{ [tName]: 'J.R.', [tWhat]: 'More calls', [consent.id]: v }], { strict: true, check: L.ANSWER_CHECK }); return !x.ok && x.missing.some(m => m.field === consent.id); }), 'a testimonial with the box sent but left unticked is refused');
a = F.sanitizeAnswers(T, [{ [tName]: 'J.R.', [tWhat]: 'More calls', [consent.id]: ['Yes, okay to post'] }], { strict: true, check: L.ANSWER_CHECK });
ok(a.ok, 'with the box ticked it is accepted');
a = F.sanitizeAnswers(T, [{ [tName]: 'J.R.', evil: 'x', __proto__: { y: 1 }, [tWhat]: 'ok' }], { strict: false });
ok(!('evil' in a.groups[0]) && Object.keys(a.groups[0]).every(k => T.fields.some(f => f.id === k)), 'an answer to a question the form does not have is dropped');
const W = F.formFromTemplate('website-change');
const wPage = W.fields.find(f => f.type === 'page').id; const wText = W.fields.find(f => f.type === 'long').id; const wFile = W.fields.find(f => f.type === 'file').id; const wPrio = W.fields.find(f => f.type === 'priority').id;
a = F.sanitizeAnswers(W, [{ [wPage]: 'Home', [wText]: 'Swap the photo', [wFile]: ['javascript:alert(1)', 'https://evil.example/x.png', CLOUD] }], { check: L.ANSWER_CHECK });
ok(JSON.stringify(a.groups[0][wFile]) === JSON.stringify([CLOUD]), 'an upload must be on the studio cloud; javascript: and other hosts are dropped');
const blank = F.sanitizeForm({ mode: 'collect', fields: [{ type: 'link', label: 'Site' }] });
a = F.sanitizeAnswers(blank, [{ [blank.fields[0].id]: 'javascript:alert(1)' }], { check: L.ANSWER_CHECK });
ok(!a.groups[0][blank.fields[0].id], 'a javascript: link answer is dropped');
a = F.sanitizeAnswers(W, Array.from({ length: 30 }, () => ({ [wPage]: 'Home', [wText]: 'x' })), {});
ok(a.groups.length === F.FORM_CAPS.groups, 'at most twenty changes in one send');
a = F.sanitizeAnswers({ ...W, allowRepeat: false }, [{ [wText]: 'a' }, { [wText]: 'b' }], {});
ok(a.groups.length === 1, 'one group unless the form lets them add another');
ok(F.sanitizeAnswers(W, [{}], { strict: true }).ok === false, 'an empty send is refused');
const reqs = F.requestsFromAnswers(W, [{ [wPage]: 'Contact', [wText]: 'y'.repeat(200), [wPrio]: 'high' }, { [wPage]: 'Home', [wText]: 'Bigger logo' }]);
ok(reqs.length === 2 && reqs[0].title.length <= 80 && reqs[0].page === 'Contact' && reqs[0].priority === 'high' && reqs[1].priority === 'normal' && reqs.every(r => r.status === 'new'), 'a change form makes one request per change, the title from the answer, at most 80');
ok(F.requestsFromAnswers(T, [{ [tName]: 'x', [tWhat]: 'y' }]).length === 0, 'a collect form makes no request');
ok(F.roundLine({ used: 1, max: 2, price: 75 }) === 'This uses round 2 of 2.', 'the round line');
ok(/extra round, \$75\./.test(F.roundLine({ used: 2, max: 2, price: 75 })), 'the extra round line carries the price it was given');
ok(F.sendLabel(W, 3) === 'Send 3 changes to Rob' && F.sendLabel(W, 1) === 'Send 1 change to Rob', 'the send button names the count');
const BI = F.formFromTemplate('brand-intake');
ok(JSON.stringify(L.pagesFor({ links: { website: 'https://acme.example' } }, [], ['Menu', 'Home page', '', 'Menu'])) === JSON.stringify(['Home page', 'Whole site', 'Menu']) && L.pagesFor({}, [], ['Menu']).length === 0, 'the site link\'s pages: the two every site has and the pages already named; no site link, free text');
ok(BI.fields.some(f => f.prefill === 'hours') && BI.fields.some(f => f.prefill === 'business') && BI.fields.some(f => f.prefill === 'colors'), 'Brand intake prefills the business name, the hours and a color');
const pre = F.prefillFor(BI, { business: 'Acme Plumbing', colors: '#AA3300', hours: '', contact: '' });
ok(Object.values(pre).includes('Acme Plumbing') && Object.values(pre).includes('#aa3300'), 'prefill fills the business name and the color');
ok(F.requestPatch({ status: 'new' }, { status: 'need_info' }) === null, 'Need more info needs a question');
ok(F.requestReply({ status: 'working' }, 'hi') === null && F.requestReply({ status: 'need_info' }, 'hi').status === 'working', 'a reply only answers Need more info, and moves it to Working on it');
ok(!('taskId' in F.clientRequest({ id: 'r1', taskId: 'fr1', status: 'new' })), 'what a client reads of a request has no task id');

/* 2. Rob's route */
section("2. Rob's route");
_reset();
const LEAD = { _id: 'a1a1a1a1a1a1a1a1a1a1a1a1', business: 'Acme Plumbing', askFor: 'Jamie Lee', stage: 'client', phone: '555', brand: { primary: '#aa3300' }, links: { website: 'https://acme.example' }, portal: { token: 'ptokAAAAAAAAAAAAAAAAAAAAAA', modules: {} }, checklists: [] };
const OTHER = { _id: 'b2b2b2b2b2b2b2b2b2b2b2b2', business: 'Other Co', askFor: 'Pat', stage: 'client', portal: { token: 'ptokBBBBBBBBBBBBBBBBBBBBBB', modules: {} }, checklists: [] };
_stores.call_leads = [structuredClone(LEAD), structuredClone(OTHER)];
_stores.projects = [{ _id: 'proj1', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', name: 'Site', kind: 'website', stage: 'build', createdAt: '2026-11-01T00:00:00Z', revisions: { used: 1, max: 2, log: [{ at: '2026-11-10T00:00:00Z', note: 'r1', extra: false }] }, deliverables: [{ label: 'Home page' }, { label: 'Contact page' }] }];
let r = await admin('GET', { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1' }, undefined, false);
ok(r._status === 401, 'without the admin cookie the route is 401');
r = await admin('POST', {}, { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', templateId: 'website-change' });
ok(r._status === 200 && r._json.form.status === 'draft' && r._json.form.mode === 'change' && r._json.form.fields.length === 4, 'a form from a template starts as a draft');
const formId = r._json.form.id;
r = await admin('POST', {}, { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', templateId: 'nope' });
ok(r._status === 400, 'an unknown template is 400');
r = await admin('POST', {}, { leadId: { $ne: null } });
ok(r._status === 400, 'an operator as the lead id is 400');
r = await admin('PATCH', {}, { id: formId, set: { title: 'Site changes', status: 'answered', sentAt: '2020', dueAt: '2026-12-20T14:00:00.000Z', evil: 1 } });
const stored = () => _stores.forms.find(f => String(f._id) === String(formId));
ok(r._status === 200 && stored().title === 'Site changes' && stored().status === 'draft' && !stored().sentAt && !('evil' in stored()), 'PATCH goes through sanitizeForm: status, sentAt and unknown keys are not written');
r = await admin('PATCH', {}, { id: formId, set: { status: 'sent' } });
ok(r._status === 200 && stored().status === 'draft' && !stored().sentAt, 'PATCH cannot send a draft: only ?a=sent (the link button) turns it sent');
r = await door({ action: 'form_get', id: formId }, await signIn(LEAD.portal.token));
ok(r._status === 404, 'a draft form is not readable by the client');
r = await admin('POST', { a: 'sent' }, { id: formId, via: 'sms' });
ok(r._status === 200 && stored().status === 'sent' && stored().sentVia === 'sms' && stored().sentAt, 'sent only through ?a=sent, with sentAt and sentVia');
r = await admin('GET', { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1' });
ok(r._status === 200 && r._json.forms.length === 1 && r._json.forms[0].answers === 0, 'the list with its counts');
r = await admin('GET', { a: 'preview', id: formId });
ok(r._status === 200 && r._json.form.id === formId && r._json.draft === null && r._json.round?.line === 'This uses round 2 of 2.' && r._json.pages.includes('Contact page'), 'the preview: the client view with the round line and the project pages');
const tplCount = (await admin('GET', { a: 'templates' }))._json.templates.length;
ok(tplCount === 7, 'the templates list');

/* 3. the door */
section('3. the door');
r = await door({ action: 'form_get' });
ok(r._status === 401, 'no session is 401');
r = await door({ action: 'form_get', token: LEAD.portal.token }, '', { token: LEAD.portal.token });
ok(r._status === 401, 'a token alone is 401');
const c1 = await signIn(LEAD.portal.token); const c2 = await signIn(OTHER.portal.token);
r = await door({ action: 'form_get' }, c1);
ok(r._status === 200 && r._json.forms.length === 1 && r._json.forms[0].id === formId && r._json.forms[0].hasDraft === false, 'form_get lists the sent form on the Home card');
r = await door({ action: 'form_get', id: formId }, c2);
ok(r._status === 404, "another client's form is 404");
r = await door({ action: 'form_get', id: formId, token: LEAD.portal.token }, c2, { token: LEAD.portal.token });
ok(r._status === 404, "another client's form is 404 even with its token in the body and the query: the session decides");
r = await door({ action: 'form_get', token: LEAD.portal.token }, c2, { token: LEAD.portal.token });
ok(r._status === 200 && r._json.forms.length === 0 && r._json.requests.length === 0, 'the Home card lists only the session\'s own forms, whatever token rides along');
r = await door({ action: 'form_get', id: formId }, c1);
ok(r._status === 200 && r._json.form.fields.length === 4 && r._json.round.line === 'This uses round 2 of 2.' && r._json.client.firstName === 'Jamie' && !('leadId' in r._json.form), 'form_get: the form, the round line, the first name, no lead id');
r = await door({ action: 'form_save', id: formId, groups: [{ [wPage]: 'Home page', [wText]: 'Draft text' }] }, c1);
ok(r._status === 200 && _stores.form_responses.filter(x => x.draft).length === 1, 'Save and finish later keeps one draft');
r = await door({ action: 'form_save', id: formId, groups: [{ [wPage]: 'Home page', [wText]: 'Draft text two' }] }, c1);
ok(_stores.form_responses.filter(x => x.draft).length === 1, 'a second save replaces the draft');
r = await door({ action: 'form_get', id: formId }, c1);
ok(r._json.draft?.groups?.[0]?.[wText] === 'Draft text two', 'the draft comes back to finish');
/* Forms link fix: the client's own closed form is 409 (the screen says closed); for anyone else it is still the one 404. */
stored().status = 'closed';
r = await door({ action: 'form_get', id: formId }, c1);
ok(r._status === 409 && r._json.error === 'closed' && !r._json.form, "the client's own closed form is 409 closed, with nothing of the form");
r = await door({ action: 'form_get', id: formId }, c2);
ok(r._status === 404 && r._json.error === 'not found', "another client's closed form is the same 404 as one that does not exist");
r = await door({ action: 'form_save', id: formId, groups: [] }, c1);
ok(r._status === 409 && _stores.form_responses.filter(x => x.draft)[0]?.answers?.[0]?.[wText] === 'Draft text two', 'a closed form takes no save');
stored().status = 'sent';
ok((await door({ action: 'form_get' }, c1))._json.forms[0].hasDraft === true, 'the Home card knows a draft is saved (Finish the form)');
r = await door({ action: 'form_save', id: formId, groups: [{ [wPage]: 'Home page', [wText]: 'Draft text two', [wFile]: ['javascript:alert(1)', 'https://evil.example/x.png', CLOUD], evil: '<b>x</b>', leadId: OTHER._id }] }, c1);
const draftNow = () => _stores.form_responses.find(x => x.draft && x.formId === String(formId));
ok(r._status === 200 && draftNow() && Object.keys(draftNow().answers[0]).every(k => stored().fields.some(f => f.id === k)) && !('evil' in draftNow().answers[0]), 'the door stores only the form\'s own questions: an unknown key is dropped');
ok(JSON.stringify(draftNow()?.answers?.[0]?.[wFile]) === JSON.stringify([CLOUD]), 'the door keeps an upload only on the studio cloud: javascript: and another host are dropped');
r = await door({ action: 'form_submit', id: formId, groups: [{ [wPage]: 'Home page' }] }, c1);
ok(r._status === 400 && r._json.missing.length >= 1, 'a send without a required answer is 400 with what is missing');
rob().length = 0;
const SECRET = 'Change the hero photo to the new van please';
r = await door({ action: 'form_submit', id: formId, groups: [{ [wPage]: 'Home page', [wText]: SECRET, [wFile]: [CLOUD], [wPrio]: 'high' }, { [wPage]: 'Contact page', [wText]: 'New hours' }, { [wPage]: 'Contact page', [wText]: 'Fix the map' }] }, c1);
ok(r._status === 200 && r._json.requests.length === 3 && r._json.requests.every(q => !('taskId' in q)), 'a send of three changes: three requests, no task id to the client');
const resp = _stores.form_responses.find(x => !x.draft && x.formId === String(formId));
ok(resp && resp.requests.length === 3 && resp.requests.every(q => q.taskId), 'every request has its task');
const leadNow = () => _stores.call_leads.find(l => l._id === 'a1a1a1a1a1a1a1a1a1a1a1a1');
const reqList = () => (leadNow().checklists || []).find(l => l.name === 'Requests');
ok(reqList() && resp.requests.every(q => reqList().items.some(t => t.id === q.taskId && !t.done)), "each request is a task on the lead's Requests list");
ok(!_stores.form_responses.some(x => x.draft), 'the draft is gone once sent');
ok(_stores.form_responses.filter(x => x.formId === String(formId)).length === 1, 'the saved draft became the sent row ($set, nothing deleted)');
const proj = () => _stores.projects.find(p => p._id === 'proj1');
ok(proj().revisions.used === 2 && proj().revisions.log.length === 2 && proj().revisions.log[1].extra === false && resp.roundUsed === 2, 'the send used one round, with its log line, in the same send');
ok(rob().length === 1 && rob()[0].title === '3 changes from Acme Plumbing' && !JSON.stringify(rob()).includes('hero photo') && !JSON.stringify(rob()).includes('New hours'), "Rob's push names the count and carries no answer text");
ok(stored().status === 'answered', 'the form is answered');
{ const h = (await door({ action: 'form_get' }, c1))._json.forms.find(f => f.id === String(formId)); ok(h && h.status === 'answered' && h.dueAt === '', 'an answered form that takes more stays on Home with no due date (Send more)'); }
{ const g = (await door({ action: 'form_get', id: formId }, c1))._json; ok(Array.isArray(g.pages), 'form_get answers the pages a change can name'); }
r = await door({ action: 'form_get', id: formId }, c1);
ok(r._json.round.line.includes('extra round') && r._json.round.line.includes('$'), 'with the rounds used up the form shows the extra round price');
r = await door({ action: 'form_submit', id: formId, groups: [{ [wPage]: 'Home page', [wText]: 'One more' }] }, c1);
ok(r._status === 200 && r._json.extraRound === true && proj().revisions.used === 2 && proj().revisions.log.at(-1).extra === true, 'past the rounds it still accepts, flagged extra for Rob');
ok(/extra round/i.test(rob().at(-1).body), "Rob's push says it is an extra round");
/* collect */
r = await admin('POST', {}, { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', templateId: 'testimonials' });
const tId = r._json.form.id; const tf = r._json.form;
r = await admin('PATCH', {}, { id: tId, set: { usesRound: true } });
ok(r._status === 200 && _stores.forms.find(f => String(f._id) === String(tId)).usesRound === false, 'a collect form cannot be switched to use a round');
await admin('POST', { a: 'sent' }, { id: tId, via: 'share' });
const nameId = tf.fields.find(f => f.label === 'Name or initials to show').id; const whatId = tf.fields.find(f => f.label === 'What changed for you?').id; const okId = tf.fields.find(f => f.type === 'checks').id;
const usedBefore = proj().revisions.used; const logBefore = proj().revisions.log.length; const respBefore = _stores.form_responses.length;
r = await door({ action: 'form_submit', id: tId, groups: [{ [nameId]: 'J.R.', [whatId]: 'Phone rings now' }] }, c1);
ok(r._status === 400, 'Testimonials without the consent box is refused at the door');
r = await door({ action: 'form_submit', id: tId, groups: [{ [nameId]: 'J.R.', [whatId]: 'Phone rings now', [okId]: [] }] }, c1);
ok(r._status === 400 && r._json.missing.some(m => m.field === okId), 'and with the box sent unticked, refused with the box named as missing');
r = await door({ action: 'form_submit', id: tId, groups: [{ [nameId]: 'J.R.', [whatId]: 'Phone rings now', [okId]: ['Yes, okay to post'] }, { [nameId]: 'M.', [whatId]: 'Busy', [okId]: ['Yes, okay to post'] }] }, c1);
const tResp = _stores.form_responses.find(x => x.formId === String(tId));
ok(r._status === 200 && tResp.requests.length === 0 && tResp.answers.length === 2 && tResp.roundUsed === null, 'a collect form keeps the answers and makes no request');
ok(proj().revisions.used === usedBefore && proj().revisions.log.length === logBefore, 'a collect form never uses a round');
ok((leadNow().checklists || []).flatMap(l => l.items).some(t => t.text === 'Read Testimonials answers'), 'a collect form makes one Read answers task');
ok(_stores.form_responses.length === respBefore + 1, 'one response row');
ok(rob().at(-1).title === 'Acme Plumbing answered Testimonials' && !JSON.stringify(rob().at(-1)).includes('Phone rings'), 'one push to Rob with no answer text');
r = await door({ action: 'form_submit', id: tId, groups: [{ [nameId]: 'K', [whatId]: 'x', [okId]: ['Yes, okay to post'] }] }, c1);
ok(r._status === 200, 'Testimonials lets them add another answer later (repeat on)');
const bi = (await admin('POST', {}, { leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', templateId: 'files-needed' }))._json.form;
await admin('POST', { a: 'sent' }, { id: bi.id, via: 'email' });
r = await door({ action: 'form_submit', id: bi.id, groups: [{ [bi.fields[0].id]: [CLOUD] }] }, c1);
ok(r._status === 200, 'a one time form takes its answers');
r = await door({ action: 'form_submit', id: bi.id, groups: [{ [bi.fields[0].id]: [CLOUD] }] }, c1);
ok(r._status === 409, 'and refuses a second send');
/* the limiter */
let last = null;
for (let i = 0; i < 25; i++) last = await door({ action: 'form_submit', id: 'nope' }, c2);
ok(last._status === 429, 'form_submit is behind the per client limiter');
const src = fs.readFileSync(path.join(apiDst, '_routes/portal-public.js'), 'utf8');
ok(/maxBody: 64 \* 1024/.test(src), 'the door takes a form at most 64 KB');

/* 4. the sync */
section('4. requests and tasks in step');
const [q1, q2, q3] = resp.requests;
rob().length = 0; client().length = 0;
r = await admin('PATCH', { a: 'request' }, { responseId: String(resp._id), requestId: q1.id, status: 'done' });
const taskOf = (id) => (leadNow().checklists || []).flatMap(l => l.items).find(t => t.id === id);
ok(r._status === 200 && taskOf(q1.taskId).done === true, 'Done on a request finishes its task');
r = await admin('PATCH', { a: 'request' }, { responseId: String(resp._id), requestId: q1.id, status: 'working' });
ok(taskOf(q1.taskId).done === false, 'back to Working on it opens the task again');
const lists = structuredClone(leadNow().checklists);
for (const l of lists) for (const t of l.items) if (t.id === q2.taskId) { t.done = true; t.doneAt = new Date().toISOString(); }
r = await leadsPatch({ id: 'a1a1a1a1a1a1a1a1a1a1a1a1', set: { checklists: lists } });
const reqNow = (id) => _stores.form_responses.find(x => String(x._id) === String(resp._id)).requests.find(x => x.id === id);
ok(r._status === 200 && reqNow(q2.id).status === 'done', 'ticking the task on the record marks its request done');
r = await admin('PATCH', { a: 'request' }, { responseId: String(resp._id), requestId: q3.id, status: 'need_info' });
ok(r._status === 400, 'Need more info without a question is 400');
const QUESTION = 'Which map provider do you use now?';
r = await admin('PATCH', { a: 'request' }, { responseId: String(resp._id), requestId: q3.id, status: 'need_info', question: QUESTION });
ok(r._status === 200 && reqNow(q3.id).question === QUESTION && client().length === 1 && client()[0].leadId === 'a1a1a1a1a1a1a1a1a1a1a1a1' && !JSON.stringify(client()).includes('map provider'), 'Need more info stores the question and pushes the client once, with no text');
r = await door({ action: 'form_get' }, c1);
ok(r._json.requests.find(x => x.id === q3.id)?.question === QUESTION, 'Your requests shows Rob asked');
r = await door({ action: 'form_reply', responseId: String(resp._id), requestId: q3.id, text: 'Google' }, c2);
ok(r._status === 404, "another client cannot answer it");
const ANSWER = 'We use Google, the embed is on the footer';
r = await door({ action: 'form_reply', responseId: String(resp._id), requestId: q3.id, text: ANSWER }, c1);
ok(r._status === 200 && reqNow(q3.id).status === 'working' && reqNow(q3.id).answer === ANSWER, 'the reply moves it to Working on it');
ok(rob().length === 1 && !JSON.stringify(rob()).includes('Google'), 'and pushes Rob once, with no text');
r = await door({ action: 'form_reply', responseId: String(resp._id), requestId: q3.id, text: 'again' }, c1);
ok(r._status === 400, 'a request not waiting on them takes no reply');
r = await admin('GET', { a: 'requests', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1' });
ok(r._status === 200 && r._json.requests.length >= 4 && r._json.requests.every(x => x.business === 'Acme Plumbing' && x.firstName === 'Jamie'), 'the requests list for one client');
ok((await admin('GET', { a: 'requests' }))._json.requests.length >= 4, 'and for everyone');
const row = await L.portalChangeRow(db, leadNow(), { text: 'Swap the van photo', image: CLOUD, taskId: 'sc123' });
ok(row.taskId === 'sc123' && _stores.form_responses.some(x => x.source === 'portal' && x.requests[0].id === row.id), "the portal's Ask for a change writes a one change row");
ok(/portalChangeRow\(db, lead, \{ text, image, taskId \}\)/.test(src), 'site_change writes it');

/* 5. the reminder */
section('5. the due reminder');
_reset(); client().length = 0;
const NOW = Date.parse('2026-12-15T15:00:00Z'); // 10:00 New York
_stores.forms = [{ _id: 'f1', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Brand intake', status: 'sent', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }, { _id: 'f2', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Later', status: 'sent', deleted: false, dueAt: '2026-12-20T22:00:00.000Z' }, { _id: 'f3', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Answered', status: 'answered', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }];
ok(await L.formDueTick(db, Date.parse('2026-12-15T12:00:00Z')) === 0, 'before 9:00 New York nothing goes');
ok(await L.formDueTick(db, NOW) === 1 && client().length === 1 && client()[0].title === 'A form is due tomorrow', 'the day before, one push for the form due tomorrow');
ok(await L.formDueTick(db, NOW + 60000) === 0 && await L.formDueTick(db, NOW + 3600000) === 0 && client().length === 1, 'never twice');
_reset(); client().length = 0;
_stores.forms = [...Array.from({ length: 250 }, (_, i) => ({ _id: `old${i}`, leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Old', status: 'sent', deleted: false, dueAt: '2026-11-01T22:00:00.000Z' })), { _id: 'fnew', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'New', status: 'sent', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }];
ok(await L.formDueTick(db, NOW) === 1 && client().length === 1, 'past due forms never crowd a form due tomorrow out of the read');
const cron = fs.readFileSync(path.join(apiDst, '_routes/cron-reminders.js'), 'utf8');
ok(/formDueTick\(db, nowMs\)/.test(cron), 'the reminders cron runs it');

section('Move to another business (portal fixes, M2)');
{
  const H = 'b1b1b1b1b1b1b1b1b1b1b1b1', K = 'b2b2b2b2b2b2b2b2b2b2b2b2', X = 'b3b3b3b3b3b3b3b3b3b3b3b3', Z = 'b4b4b4b4b4b4b4b4b4b4b4b4';
  _stores.call_leads ||= []; _stores.forms ||= []; _stores.form_responses ||= [];
  _stores.call_leads.push({ _id: H, business: 'Legacy Therapy', stage: 'client', portal: { businesses: [H, K] } }, { _id: K, business: 'Trucking', stage: 'client', portal: { homeId: H, shown: true } }, { _id: X, business: 'Someone else', stage: 'client' }, { _id: Z, business: 'Claims to be under H', stage: 'client', portal: { homeId: H } });
  const mk = await admin('POST', {}, { leadId: H, templateId: 'testimonials' });
  const fid = mk._json?.form?.id;
  let r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: K });
  const moved = _stores.forms.find(f => String(f._id) === String(fid));
  ok(r._status === 200 && moved?.leadId === K && moved.projectId === '' && moved.title === mk._json.form.title && moved.fields.length === mk._json.form.fields.length, 'a draft moves to a business of the same account, writing only the new leadId');
  r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: H });
  ok(r._status === 200 && _stores.forms.find(f => String(f._id) === String(fid)).leadId === H, 'and back to the home');
  r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: X });
  ok(r._status === 409 && _stores.forms.find(f => String(f._id) === String(fid)).leadId === H, 'never to another client');
  r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: Z });
  ok(r._status === 409, 'never to a record that only claims the home (the home does not list it)');
  r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: { $ne: '' } });
  ok(r._status === 400, 'an operator for the target is refused before any filter');
  const sentOne = await admin('POST', {}, { leadId: H, templateId: 'testimonials' });
  await admin('POST', { a: 'sent' }, { id: sentOne._json.form.id, via: 'sms' });
  r = await admin('PATCH', { a: 'move' }, { id: sentOne._json.form.id, leadId: K });
  ok(r._status === 409, 'a form that went out stays');
  const answered = await admin('POST', {}, { leadId: H, templateId: 'testimonials' });
  _stores.form_responses.push({ _id: 'mv-r1', formId: String(answered._json.form.id), leadId: H, answers: [], draft: true });
  r = await admin('PATCH', { a: 'move' }, { id: answered._json.form.id, leadId: K });
  ok(r._status === 409, 'a form with any answer, even a draft, stays');
  r = await admin('PATCH', { a: 'move' }, { id: fid, leadId: K }, false);
  ok(r._status === 401 || r._status === 403, 'admin only');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
