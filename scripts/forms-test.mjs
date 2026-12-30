#!/usr/bin/env node
/* Custom forms (custom forms job; docs/FORMS-CONTRACT.md) against the real handlers, and the schema module's pure half.
 *   1. the schema      the mirror byte for byte, sanitizeForm (caps, types, the mode's switches), sanitizeAnswers (the field
 *                      whitelist, required, the Testimonials consent, links through safeUrl, uploads on the studio's cloud only,
 *                      repeat groups), requestsFromAnswers (collect makes none), the eight templates, the round line, prefill
 *   2. Rob's route     admin only, a form from a template, PATCH through sanitizeForm, sent only through ?a=sent, the list and
 *                      its counts, the preview, the soft delete, the requests list
 *   3. the door        a session or 401 (a token alone too), another client's form and a draft 404, form_get home, a draft
 *                      saved and resumed, a change form's send (requests, one task each in Requests, the round with its log,
 *                      Rob's push with no answer text), an extra round, a collect form (no request, no round, one Read task),
 *                      the limiter, the body cap
 *   4. the sync        Done finishes the task, a ticked task finishes the request (the lead PATCH), Need more info pushes the
 *                      client with no text, the reply, the portal's Ask for a change as a one change row
 *   5. the reminder    the day before at 9:00 New York, once per form, never twice
 *   6. portal asks     (docs/PORTAL-ASKS-DECISIONS.md, C1, C2, C7) answeredCount and the heading type, the trucking template
 *                      (four headings, twelve optional questions in the spec's order), autosave (form_save twice keeps one
 *                      draft with the latest answers), the pfsave limiter at 240 an hour, Send changes (resend: true updates the
 *                      same response with editedAt, a plain second send stays 409, a change form refuses it), an ask (POST
 *                      ?a=ask: the whitelist, the caps, the cast lead, the push with no text of the question), the Home list
 *                      (asks first, answered and total, an answered ask leaves), the Responses read (GET ?a=responses: the cast
 *                      lead, exactly the C7 keys, drafts as progress, a waiting ask, a linked business, never another client)
 *                      and PATCH ?a=seen on one response
 *   7. placed forms    (inline forms job) a draft a form block on her portal refers to is open to her (form_get list and one,
 *                      form_save, form_submit, the portal read), on a linked business, the home and the Main portal; placing
 *                      stamps nothing and pushes nothing; Rob's list reads placed; Let them know (PATCH ?a=notify) is one push per
 *                      tap with no text of the form, 409 on a draft not placed, admin only; a form on another client's layout and
 *                      one on a hidden business are the one 404 and never placed; taking the block off closes it again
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
const { _stores, _reset, _log, getDb } = await load('_lib/mongo.js');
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
ok(Array.isArray(F.QUESTION_TYPE_IDS) && F.QUESTION_TYPE_IDS.length === 10 && ['short', 'long', 'choice', 'checks', 'date', 'link', 'file', 'page', 'color', 'priority'].every(t => F.QUESTION_TYPE_IDS.includes(t)) && F.FIELD_TYPE_IDS.length === 11 && F.FIELD_TYPE_IDS.includes('heading') && !F.QUESTION_TYPE_IDS.includes('heading'), 'ten question types plus the section heading (portal asks, decision 5)');
const many = F.sanitizeForm({ title: 'x'.repeat(500), mode: 'collect', usesRound: true, fields: Array.from({ length: 40 }, (_, i) => ({ id: 'a', type: i % 2 ? 'short' : 'nope', label: 'L'.repeat(400) })) });
ok(many.title.length === F.FORM_CAPS.title, 'a title is capped');
ok(many.usesRound === false, 'a collect form never counts as a round');
ok(many.fields.length <= F.FORM_CAPS.fields && many.fields.every(f => f.type === 'short'), 'unknown field types are dropped, at most thirty questions');
ok(new Set(many.fields.map(f => f.id)).size === many.fields.length, 'question ids are made unique');
ok(many.fields.every(f => f.label.length <= F.FORM_CAPS.label), 'a label is capped');
ok(F.sanitizeForm({ mode: 'bogus' }).mode === 'change', 'an unknown mode falls back');
ok(F.FORM_TEMPLATES.length === 8, 'eight templates (portal asks added Business questions for trucking)');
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
ok(tplCount === 8, 'the templates list');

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
const dueClient = { _id: 'a1a1a1a1a1a1a1a1a1a1a1a1', business: 'Smith Co', stage: 'client', portal: {} };
_stores.call_leads = [dueClient];
_stores.forms = [{ _id: 'f1', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Brand intake', status: 'sent', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }, { _id: 'f2', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Later', status: 'sent', deleted: false, dueAt: '2026-12-20T22:00:00.000Z' }, { _id: 'f3', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Answered', status: 'answered', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }];
ok(await L.formDueTick(db, Date.parse('2026-12-15T12:00:00Z')) === 0, 'before 9:00 New York nothing goes');
ok(await L.formDueTick(db, NOW) === 1 && client().length === 1 && client()[0].title === 'A form is due tomorrow', 'the day before, one push for the form due tomorrow');
ok(await L.formDueTick(db, NOW + 60000) === 0 && await L.formDueTick(db, NOW + 3600000) === 0 && client().length === 1, 'never twice');
_reset(); client().length = 0;
_stores.call_leads = [dueClient];
_stores.forms = [...Array.from({ length: 250 }, (_, i) => ({ _id: `old${i}`, leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'Old', status: 'sent', deleted: false, dueAt: '2026-11-01T22:00:00.000Z' })), { _id: 'fnew', leadId: 'a1a1a1a1a1a1a1a1a1a1a1a1', title: 'New', status: 'sent', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' }];
ok(await L.formDueTick(db, NOW) === 1 && client().length === 1, 'past due forms never crowd a form due tomorrow out of the read');
{ /* The reminder and Rob's question about a second business: they open that business, and a hidden one stays quiet (portal next). */
  const HM = 'c1c1c1c1c1c1c1c1c1c1c1c1', ON = 'c2c2c2c2c2c2c2c2c2c2c2c2', OFF = 'c3c3c3c3c3c3c3c3c3c3c3c3';
  const seed = () => { _reset(); client().length = 0; _stores.call_leads = [{ _id: HM, stage: 'client', portal: { businesses: [HM, ON, OFF] } }, { _id: ON, stage: 'client', portal: { homeId: HM, shown: true } }, { _id: OFF, stage: 'client', portal: { homeId: HM, shown: false } }, { _id: 'c4c4c4c4c4c4c4c4c4c4c4c4', stage: 'client', portal: { layout: { tabs: [{ id: 'home', name: 'Home', blocks: [] }] } } }]; };
  const due = (id, leadId) => ({ _id: id, leadId, title: 'Intake', status: 'sent', deleted: false, dueAt: '2026-12-16T22:00:00.000Z' });
  seed(); _stores.forms = [due('d1', HM), due('d2', ON), due('d3', OFF)];
  ok(await L.formDueTick(db, NOW) === 2 && client().map(p => p.url).sort().join() === [`https://app.visualizeclients.com/b/${ON}/forms/d2`, 'https://app.visualizeclients.com/forms/d1'].join(), `the reminder opens the form itself, inside its own business, and a hidden business stays quiet (${client().map(p => p.url).join()})`);
  const built = 'c4c4c4c4c4c4c4c4c4c4c4c4', one = 'c5c5c5c5c5c5c5c5c5c5c5c5', two = 'c6c6c6c6c6c6c6c6c6c6c6c6', kid = 'c7c7c7c7c7c7c7c7c7c7c7c7';
  const more = () => _stores.call_leads.push({ _id: one, stage: 'client', portal: { businesses: [one, OFF] } }, { _id: two, stage: 'client', portal: { businesses: [two, kid], layout: { tabs: [{ id: 'home', name: 'Home', blocks: [] }] } } }, { _id: kid, stage: 'client', portal: { homeId: two, shown: true } });
  /* With All businesses at the top of the app, the question is on the home business's own page, not there. */
  for (const [who, want] of [[one, 'https://app.visualizeclients.com/project'], [HM, `https://app.visualizeclients.com/b/${HM}/project`], [built, 'https://app.visualizeclients.com/needs'], [two, `https://app.visualizeclients.com/b/${two}/needs`], [ON, `https://app.visualizeclients.com/b/${ON}/project`], [OFF, '']]) {
    seed(); more(); _stores.form_responses = [{ _id: 'e1e1e1e1e1e1e1e1e1e1e1e1', formId: 'd1', leadId: who, requests: [{ id: 'r1', text: 'A change', status: 'working' }] }];
    const done = await L.setRequestStatus(db, 'e1e1e1e1e1e1e1e1e1e1e1e1', 'r1', { status: 'need_info', question: 'Which photo?' }, NOW);
    ok(done.ok === true && client().map(p => p.url).join() === want, `Rob has a question opens ${want || 'nothing while the business is hidden, and the question is still kept'} (${client().map(p => p.url).join()})`);
  }
}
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

/* 6. portal asks (docs/PORTAL-ASKS-DECISIONS.md: C1 the schema, C2 the door, C7 Rob's side). Written from the spec and the
 * contracts: an ask is a collect form of one long question, marked sent at once; forms save themselves (pfsave, 240 an hour);
 * Send changes updates the same response; the Responses read lists every answer of the account and nothing else. */
section('6. portal asks: autosave, the trucking template, Send changes, asks, Responses');
{
  const sleep = (ms) => new Promise(res => setTimeout(res, ms));
  /* the pure half: the heading holds no answer, answeredCount counts only non-empty answers to real questions */
  const TT = F.FORM_TEMPLATES.find(t => t.id === 'business-questions-trucking');
  ok(!!TT && TT.title === 'Business questions' && TT.mode === 'collect' && !TT.usesRound && !TT.allowRepeat, 'the template business-questions-trucking: Business questions, collect, no round, no repeat');
  const SPEC = [
    ['The business', ['Business name, exactly as it should show on the site', 'How long have you been running?', 'USDOT and MC numbers (if you want them shown)', 'Where do you run?']],
    ['What you haul', ['What do you haul?', 'How many trucks and trailers?']],
    ['Customers', ['Who hires you?', 'Phone and email for the site', 'Hours or dispatch times']],
    ['The website', ['Should customers be able to ask for a quote on the site?', 'Are you hiring drivers? What do they need?', 'Any websites you like the look of?']],
  ];
  const want = SPEC.flatMap(([h, qs]) => [`heading:${h}`, ...qs.map(q => `q:${q}`)]);
  const got = (TT?.fields || []).map(f => (f.type === 'heading' ? `heading:${f.label}` : `q:${f.label}`));
  ok(JSON.stringify(got) === JSON.stringify(want), `four headings, each before its group, and twelve questions in the spec's order and words (${got.length} fields)`);
  ok((TT?.fields || []).every(f => !f.required), 'every question in it is optional');
  const LONG = ['What do you haul?', 'Who hires you?', 'Are you hiring drivers? What do they need?', 'Any websites you like the look of?'];
  ok(LONG.every(l => (TT?.fields || []).find(f => f.label === l)?.type === 'long'), 'the four long answers are long text');
  const TF = F.formFromTemplate('business-questions-trucking');
  const tq = TF.fields.filter(f => f.type !== 'heading'); const th = TF.fields.filter(f => f.type === 'heading');
  ok(TF.fields.length === 16 && tq.length === 12 && th.length === 4, 'the template survives sanitizeForm whole: sixteen fields, twelve of them questions');
  ok(JSON.stringify(F.answeredCount(TF, [{}])) === JSON.stringify({ answered: 0, total: 12 }), 'answeredCount: nothing answered is 0 of 12 (the headings are not counted)');
  ok(JSON.stringify(F.answeredCount(TF, [{ [tq[0].id]: 'Thomas Trucking', [tq[1].id]: '   ', [tq[2].id]: '', [th[0].id]: 'x' }])) === JSON.stringify({ answered: 1, total: 12 }), 'answeredCount counts only non-empty answers, never a blank one or a heading');
  const hs = F.sanitizeAnswers(TF, [{ [th[0].id]: 'should not keep', [tq[0].id]: 'Thomas Trucking' }], { check: L.ANSWER_CHECK });
  ok(!(th[0].id in (hs.groups[0] || {})) && hs.groups[0]?.[tq[0].id] === 'Thomas Trucking', 'a section heading holds no answer: one sent for it is dropped');
  ok(F.sanitizeForm({ mode: 'collect', fields: [{ type: 'heading', label: 'Part one', required: true }] }).fields[0]?.required === false, 'a heading is never required');
  ok(F.sanitizeForm({ kind: 'ask', mode: 'collect', fields: [] }).kind === 'ask' && !('kind' in F.sanitizeForm({ kind: 'survey', mode: 'collect', fields: [] })), "sanitizeForm keeps kind only when it is 'ask'");

  /* the account: Sharon's home lead with a linked trucking business, another client, and a client for the limiter */
  _reset(); rob().length = 0; client().length = 0;
  const H = 'c1c1c1c1c1c1c1c1c1c1c1c1', K = 'c2c2c2c2c2c2c2c2c2c2c2c2', X = 'c3c3c3c3c3c3c3c3c3c3c3c3', Q = 'c4c4c4c4c4c4c4c4c4c4c4c4';
  const HOME = { _id: H, business: 'Legacy Therapy', askFor: 'Sharon Hill', stage: 'client', portal: { token: 'ptokHHHHHHHHHHHHHHHHHHHHHH', modules: {}, businesses: [H, K] }, checklists: [] };
  const TRUCK = { _id: K, business: 'Thomas Trucking', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: true }, checklists: [] };
  const ELSE = { _id: X, business: 'Other Co', askFor: 'Pat Doe', stage: 'client', portal: { token: 'ptokXXXXXXXXXXXXXXXXXXXXXX', modules: {} }, checklists: [] };
  const LIM = { _id: Q, business: 'Limit Co', askFor: 'Lee', stage: 'client', portal: { token: 'ptokQQQQQQQQQQQQQQQQQQQQQQ', modules: {} }, checklists: [] };
  _stores.call_leads = [structuredClone(HOME), structuredClone(TRUCK), structuredClone(ELSE), structuredClone(LIM)];
  _stores.projects = [];
  const cH = await signIn(HOME.portal.token); const cX = await signIn(ELSE.portal.token); const cQ = await signIn(LIM.portal.token);
  const formRow = (id) => _stores.forms.find(f => String(f._id) === String(id));
  const rowsOf = (id) => (_stores.form_responses || []).filter(x => x.formId === String(id));

  /* autosave: form_save twice keeps one draft row with the latest answers */
  const tr = (await admin('POST', {}, { leadId: H, templateId: 'business-questions-trucking' }))._json.form;
  ok(!!tr && tr.mode === 'collect' && tr.fields.length === 16, 'Rob makes Business questions from the template');
  await admin('POST', { a: 'sent' }, { id: tr.id, via: 'sms' });
  const tQ = tr.fields.filter(f => f.type !== 'heading').map(f => f.id);
  let r = await door({ action: 'form_save', id: tr.id, groups: [{ [tQ[0]]: 'Thomas Trucking LLC' }] }, cH);
  ok(r._status === 200, 'an autosave is a form_save');
  r = await door({ action: 'form_save', id: tr.id, groups: [{ [tQ[0]]: 'Thomas Trucking LLC', [tQ[1]]: 'Since 2015' }] }, cH);
  ok(r._status === 200 && rowsOf(tr.id).filter(x => x.draft).length === 1 && rowsOf(tr.id).length === 1, 'two autosaves keep one draft row');
  ok(rowsOf(tr.id)[0]?.answers?.[0]?.[tQ[1]] === 'Since 2015' && rowsOf(tr.id)[0]?.answers?.[0]?.[tQ[0]] === 'Thomas Trucking LLC', 'the draft holds the latest answers');
  r = await door({ action: 'form_get', id: tr.id }, cH);
  ok(r._status === 200 && r._json.draft?.groups?.[0]?.[tQ[1]] === 'Since 2015' && r._json.sent === null, 'form_get opens on the draft, and sent is null before a send');
  let home = (await door({ action: 'form_get' }, cH))._json;
  let trRow = (home?.forms || []).find(f => f.id === String(tr.id));
  ok(trRow && trRow.kind === '' && trRow.question === '' && trRow.fieldId === '' && trRow.answered === 2 && trRow.total === 12 && trRow.state === 'progress', `the Home row: 2 of 12 answered, in progress, not an ask (${JSON.stringify(trRow && { kind: trRow.kind, answered: trRow.answered, total: trRow.total, state: trRow.state })})`);

  /* the limiter: pfsave is 240 an hour per client; the 240th save is fine, the 241st is 429 */
  const lf = (await admin('POST', {}, { leadId: Q, templateId: 'business-questions-trucking' }))._json.form;
  await admin('POST', { a: 'sent' }, { id: lf.id, via: 'sms' });
  const lq = lf.fields.find(f => f.type !== 'heading').id;
  let okSaves = 0; let at240 = null;
  for (let i = 1; i <= 240; i++) { const x = await door({ action: 'form_save', id: lf.id, groups: [{ [lq]: `typing ${i}` }] }, cQ); if (x._status === 200) okSaves++; if (i === 240) at240 = x; }
  ok(okSaves === 240 && at240?._status === 200, `240 autosaves in an hour all save, the 240th too (${okSaves} saved)`);
  r = await door({ action: 'form_save', id: lf.id, groups: [{ [lq]: 'typing 241' }] }, cQ);
  ok(r._status === 429 && !!(r._headers['Retry-After']), 'the 241st save in the hour is 429 with Retry-After');
  ok(rowsOf(lf.id).filter(x => x.draft).length === 1 && rowsOf(lf.id)[0].answers[0][lq] === 'typing 240', 'still one draft, holding the last save that got in');
  ok((await door({ action: 'form_save', id: lf.id, groups: [{ [lq]: 'x' }] }, cH))._status === 404, "another client's form takes no save from her (the session decides)");

  /* Send changes: a plain second send stays 409; resend: true updates the same response with editedAt */
  const readTasks = () => (_stores.call_leads.find(l => l._id === H).checklists || []).flatMap(l => l.items || []).filter(t => /^Read /.test(String(t.text || ''))).length;
  rob().length = 0;
  r = await door({ action: 'form_submit', id: tr.id, groups: [{ [tQ[0]]: 'Thomas Trucking LLC', [tQ[1]]: 'Since 2015', [tQ[3]]: 'Ohio and Indiana' }] }, cH);
  ok(r._status === 200 && rowsOf(tr.id).filter(x => !x.draft).length === 1 && !rowsOf(tr.id).some(x => x.draft), 'the first send keeps one response row');
  const firstResp = rowsOf(tr.id).find(x => !x.draft); const readBefore = readTasks(); const robBefore = rob().length;
  home = (await door({ action: 'form_get' }, cH))._json; trRow = (home?.forms || []).find(f => f.id === String(tr.id));
  ok(trRow && trRow.state === 'sent' && trRow.answered === 3 && trRow.total === 12, `a collect form she sent reads sent on Home, counted over the sent answers (${trRow?.state} ${trRow?.answered})`);
  r = await door({ action: 'form_get', id: tr.id }, cH);
  ok(r._status === 200 && r._json.sent && r._json.sent.groups?.[0]?.[tQ[3]] === 'Ohio and Indiana' && r._json.sent.responseId === String(firstResp._id) && !!r._json.sent.submittedAt, 'form_get carries her sent answers to reopen the form on');
  r = await door({ action: 'form_submit', id: tr.id, groups: [{ [tQ[0]]: 'Thomas Trucking LLC' }] }, cH);
  ok(r._status === 409 && rowsOf(tr.id).length === 1, 'a plain second send of a one time form is still 409 (FORMS-CONTRACT)');
  const CHANGED = 'Ohio, Indiana and Michigan';
  r = await door({ action: 'form_submit', id: tr.id, resend: true, groups: [{ [tQ[0]]: 'Thomas Trucking LLC', [tQ[1]]: 'Since 2015', [tQ[3]]: CHANGED }] }, cH);
  const after = rowsOf(tr.id).filter(x => !x.draft);
  ok(r._status === 200 && r._json.line === 'Thanks. I have your changes.' && r._json.responseId === String(firstResp._id), `Send changes answers ok on the same response (${r._status} ${r._json?.line})`);
  ok(after.length === 1 && rowsOf(tr.id).length === 1 && after[0].answers?.[0]?.[tQ[3]] === CHANGED && !!after[0].editedAt, 'Send changes updates the same response in place: one row, the new answers, editedAt stamped');
  ok(readTasks() === readBefore, 'Send changes writes no second Read answers task');
  ok(rob().length === robBefore + 1 && rob().at(-1).title === 'Legacy Therapy changed their answers' && !JSON.stringify(rob().at(-1)).includes('Michigan'), "Rob gets one push, <business> changed their answers, with no answer text");
  const wc = (await admin('POST', {}, { leadId: H, templateId: 'website-change' }))._json.form;
  await admin('POST', { a: 'sent' }, { id: wc.id, via: 'sms' });
  const wcPage = wc.fields.find(f => f.type === 'page').id; const wcText = wc.fields.find(f => f.type === 'long').id;
  r = await door({ action: 'form_submit', id: wc.id, groups: [{ [wcPage]: 'Home page', [wcText]: 'Bigger logo' }] }, cH);
  ok(r._status === 200, 'a change form takes its send');
  const wcFirst = JSON.stringify(rowsOf(wc.id)[0]?.answers);
  r = await door({ action: 'form_submit', id: wc.id, resend: true, groups: [{ [wcPage]: 'Home page', [wcText]: 'Smaller logo' }] }, cH);
  ok(!rowsOf(wc.id).some(x => x.editedAt) && JSON.stringify(rowsOf(wc.id)[0]?.answers) === wcFirst, `a change form never resends in place: its sent row is not edited (decision 3) (${r._status})`);
  await admin('PATCH', {}, { id: wc.id, set: { allowRepeat: false } });
  const wcRows = rowsOf(wc.id).length;
  r = await door({ action: 'form_submit', id: wc.id, resend: true, groups: [{ [wcPage]: 'Home page', [wcText]: 'Smaller logo again' }] }, cH);
  ok(formRow(wc.id).allowRepeat === false && r._status === 409 && !rowsOf(wc.id).some(x => x.editedAt) && rowsOf(wc.id).length === wcRows, `a one time change form refuses resend: 409, nothing edited, no new row (${r._status})`);

  /* an ask: POST ?a=ask { leadId, question } */
  const QTEXT = 'Can you send me the exact wording for your dispatch hours, and should the after hours number show on the contact page too?';
  client().length = 0;
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: QTEXT }, false);
  ok(r._status === 401, 'an ask is admin only');
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: QTEXT });
  const ask1 = r._json?.form; const ask1Row = ask1 ? formRow(ask1.id) : null;
  ok(r._status === 200 && ask1 && ask1.kind === 'ask' && ask1.mode === 'collect', `Ask them makes a form of kind ask, mode collect (${r._status})`);
  ok(ask1Row && ask1Row.fields.length === 1 && ask1Row.fields[0].type === 'long' && ask1Row.fields[0].id === 'a1' && ask1Row.fields[0].label === QTEXT && !ask1Row.fields[0].required, 'one long question, id a1, the whole question as its label, not required');
  ok(ask1Row && ask1Row.title === QTEXT.slice(0, 80).trim() && ask1Row.title.length <= 80 && QTEXT.startsWith(ask1Row.title) && !ask1Row.usesRound && !ask1Row.allowRepeat, 'the title is the question cut to 80; no round, no repeat');
  ok(ask1Row && ask1Row.status === 'sent' && ask1Row.sentVia === 'app' && !!ask1Row.sentAt && ask1Row.leadId === H, 'stored sent at once, sentVia app, on her lead');
  const askPush = client().at(-1);
  ok(client().length === 1 && askPush.leadId === H && askPush.title === 'Rob asked you something' && askPush.body === 'Open the app to answer it.', `one push to her: Rob asked you something (${client().length} ${askPush?.title})`);
  const askJson = JSON.stringify(client());
  const qWords = QTEXT.split(/\s+/).filter(w => w.length >= 6);
  ok(!askJson.includes(QTEXT.slice(0, 20)) && !askJson.includes('dispatch') && !qWords.some(w => askJson.includes(w)), 'the push holds no part of the question');
  ok(askPush && String(askPush.url || '').includes(String(ask1?.id)) && !String(askPush.url || '').includes(HOME.portal.token), "the push opens the ask's form path, with no token in it");
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: '' });
  ok(r._status === 400, 'an empty question is 400');
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: '    \n  ' });
  ok(r._status === 400, 'a question of whitespace only is 400');
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: 'x'.repeat(601) });
  ok(r._status === 400, 'a question over 600 characters is 400');
  const before600 = (_stores.forms || []).length;
  r = await admin('POST', { a: 'ask' }, { leadId: X, question: 'y'.repeat(600) });
  ok(r._status === 200 && (_stores.forms || []).length === before600 + 1 && r._json.form.title.length === 80, 'a question of exactly 600 characters is fine');
  r = await admin('POST', { a: 'ask' }, { leadId: { $gt: '' }, question: 'Hi?' });
  ok(r._status === 400, 'an operator object as leadId is 400');
  r = await admin('POST', { a: 'ask' }, { leadId: 'ffffffffffffffffffffffff', question: 'Hi?' });
  ok(r._status === 404, 'a lead that is not there is 404');
  r = await admin('POST', { a: 'ask' }, { leadId: H, question: '<b>Which</b> <script>x</script>trucks do you run?' });
  const askTags = r._json?.form ? formRow(r._json.form.id) : null;
  ok(r._status === 200 && askTags && !/[<>]/.test(askTags.title) && !/[<>]/.test(askTags.fields[0].label), 'the question is plain text: tags are stripped');
  await sleep(5);
  const QTEXT2 = 'Do you want your MC number on the site?';
  const ask2 = (await admin('POST', { a: 'ask' }, { leadId: H, question: QTEXT2 }))._json.form;

  /* the Home list: asks first, newest first, then the forms */
  home = (await door({ action: 'form_get' }, cH))._json;
  const kinds = (home?.forms || []).map(f => f.kind || '');
  const firstForm = kinds.indexOf('');
  ok(firstForm > 0 && kinds.slice(0, firstForm).every(k => k === 'ask') && kinds.slice(firstForm).every(k => k !== 'ask'), `the asks come first in the Home list (${kinds.join(',')})`);
  const askRows = (home?.forms || []).filter(f => f.kind === 'ask');
  ok(askRows[0]?.id === String(ask2.id) && askRows.some(f => f.id === String(ask1.id)), 'newest ask first');
  const a1 = askRows.find(f => f.id === String(ask1.id));
  ok(a1 && a1.question === QTEXT && a1.fieldId === 'a1' && a1.answer === '' && a1.answered === 0 && a1.total === 1 && a1.state === 'new', `an ask row carries kind, the whole question, its field id, answered and total (${JSON.stringify(a1 && { q: a1.question === QTEXT, fieldId: a1.fieldId, answered: a1.answered, total: a1.total, state: a1.state })})`);
  r = await door({ action: 'form_save', id: ask1.id, groups: [{ a1: 'Mon to Fri, 6 AM' }] }, cH);
  home = (await door({ action: 'form_get' }, cH))._json;
  const a1b = (home?.forms || []).find(f => f.id === String(ask1.id));
  ok(r._status === 200 && a1b && a1b.answer === 'Mon to Fri, 6 AM' && a1b.answered === 1 && a1b.state === 'progress', 'the ask card autosaves: its draft answer comes back on the Home list');
  rob().length = 0;
  const ANS = 'Mon to Fri, 6 AM to 6 PM, and yes show the after hours line';
  r = await door({ action: 'form_submit', id: ask1.id, groups: [{ a1: ANS }] }, cH);
  ok(r._status === 200, 'Send to Rob answers the ask (form_submit)');
  ok(!rob().some(p => JSON.stringify(p).includes('after hours line')), "Rob's push carries no answer text");
  home = (await door({ action: 'form_get' }, cH))._json;
  ok(!(home?.forms || []).some(f => f.id === String(ask1.id)) && (home?.forms || []).some(f => f.id === String(ask2.id)), 'an answered ask leaves her Home list; the open one stays');

  /* the Responses read: GET ?a=responses&lead=<id> */
  const tm = (await admin('POST', {}, { leadId: K, templateId: 'testimonials' }))._json.form;
  await admin('POST', { a: 'sent' }, { id: tm.id, via: 'sms' });
  const tmName = tm.fields.find(f => f.label === 'Name or initials to show').id; const tmWhat = tm.fields.find(f => f.label === 'What changed for you?').id;
  r = await door({ action: 'form_save', biz: K, id: tm.id, groups: [{ [tmName]: 'J.R.' }] }, cH);
  ok(r._status === 200 && rowsOf(tm.id).filter(x => x.draft && x.leadId === K).length === 1, "a draft on the linked business's own form");
  const TEAM_ID = 'd0d0d0d0d0d0d0d0d0d0d0d0';
  _stores.form_responses.push({ _id: TEAM_ID, formId: String(tm.id), leadId: K, formTitle: tm.title, mode: 'collect', via: 'link', senderName: 'Dana Ruiz', answers: [{ [tmName]: 'Dana', [tmWhat]: 'Loads on time' }], consent: true, draft: false, submittedAt: '2026-12-18T15:00:00.000Z', roundUsed: null, requests: [], seenAt: '', createdAt: '2026-12-18T15:00:00.000Z', updatedAt: '2026-12-18T15:00:00.000Z' });
  const xf = (await admin('POST', {}, { leadId: X, templateId: 'testimonials' }))._json.form;
  await admin('POST', { a: 'sent' }, { id: xf.id, via: 'sms' });
  const xName = xf.fields.find(f => f.label === 'Name or initials to show').id; const xWhat = xf.fields.find(f => f.label === 'What changed for you?').id; const xOk = xf.fields.find(f => f.type === 'checks').id;
  r = await door({ action: 'form_submit', id: xf.id, groups: [{ [xName]: 'P.D.', [xWhat]: 'OTHER CLIENT SECRET ANSWER', [xOk]: ['Yes, okay to post'] }] }, cX);
  ok(r._status === 200, "another client's answer is on file");
  for (const bad of [{ $gt: '' }, { $ne: null }, 'a b<c>', '../x', '']) {
    const rb = await admin('GET', { a: 'responses', lead: bad });
    ok(rb._status === 400, `the responses read casts the lead: ${JSON.stringify(bad)} is 400 (${rb._status})`);
  }
  ok((await admin('GET', { a: 'responses', lead: H }, undefined, false))._status === 401, 'the responses read is admin only');
  r = await admin('GET', { a: 'responses', lead: H });
  const rows = r._json?.rows || [];
  ok(r._status === 200 && Array.isArray(rows) && Array.isArray(r._json.forms) && Array.isArray(r._json.businesses), `the responses read answers { rows, forms, businesses } (${r._status})`);
  const KEYS = ['answered', 'answers', 'at', 'bizId', 'business', 'formId', 'id', 'kind', 'mode', 'responseId', 'seenAt', 'status', 'title', 'total', 'who', 'whoName'].join(',');
  const badKeys = rows.filter(x => Object.keys(x).sort().join(',') !== KEYS).map(x => Object.keys(x).sort().join(','));
  ok(rows.length > 0 && !badKeys.length, `every row carries exactly the C7 keys (${badKeys[0] || 'all match'})`);
  ok(rows.every(x => (x.answers || []).every(a => Object.keys(a).sort().join(',') === 'fieldId,group,label,type,value')), 'every answer carries exactly fieldId, label, type, group and value');
  const raw = JSON.stringify(r._json);
  ok(!raw.includes('pinEnc') && !raw.includes('taskId') && !raw.includes('leadId') && !raw.includes(HOME.portal.token), 'nothing internal: no pinEnc, no task id, no leadId, no token');
  ok(!raw.includes('OTHER CLIENT SECRET') && !rows.some(x => x.formId === String(xf.id)) && !rows.some(x => x.bizId === X), "another client's response is not in it");
  const sorted = rows.map(x => x.at); ok(sorted.every((v, i) => i === 0 || String(sorted[i - 1]) >= String(v)), 'rows newest first');
  const trR = rows.find(x => x.formId === String(tr.id));
  ok(trR && trR.kind === 'form' && trR.mode === 'collect' && trR.status === 'sent' && trR.who === 'client' && trR.whoName === 'Sharon' && trR.bizId === H && trR.business === 'Legacy Therapy' && trR.answered === 3 && trR.total === 12 && trR.responseId === String(firstResp._id) && trR.seenAt === '', `the sent trucking answers: Sent, from Sharon, 3 of 12 (${JSON.stringify(trR && { status: trR.status, who: trR.who, whoName: trR.whoName, answered: trR.answered })})`);
  ok(trR && trR.answers.every(a => a.type !== 'heading' && String(a.value).trim() !== '') && trR.answers.map(a => a.fieldId).join(',') === [tQ[0], tQ[1], tQ[3]].join(',') && trR.answers.find(a => a.fieldId === tQ[3])?.value === CHANGED, 'answers in field order, headings and empty answers left out, the changed answer read');
  const draftR = rows.find(x => x.formId === String(tm.id) && x.status === 'progress');
  ok(draftR && draftR.bizId === K && draftR.business === 'Thomas Trucking' && draftR.answered === 1 && draftR.total === 5 && draftR.who === 'client', `a linked business's draft reads In progress with its answered count (${JSON.stringify(draftR && { bizId: draftR.bizId, answered: draftR.answered, total: draftR.total })})`);
  const teamR = rows.find(x => x.responseId === TEAM_ID);
  ok(teamR && teamR.who === 'team' && teamR.whoName === 'Dana Ruiz' && teamR.status === 'sent' && teamR.bizId === K && teamR.seenAt === '', 'a team response through the share link: who team, the sender named');
  const waitR = rows.find(x => x.formId === String(ask2.id));
  ok(waitR && waitR.id === `ask-${ask2.id}` && waitR.kind === 'ask' && waitR.status === 'waiting' && waitR.answered === 0 && waitR.total === 1 && waitR.at === formRow(ask2.id).sentAt, `an ask with no answer reads Waiting on them, at its sentAt (${JSON.stringify(waitR && { id: waitR.id, status: waitR.status })})`);
  const ansR = rows.find(x => x.formId === String(ask1.id));
  ok(ansR && ansR.kind === 'ask' && ansR.status === 'sent' && ansR.answers[0]?.value === ANS && ansR.title === QTEXT.slice(0, 80).trim(), 'an answered ask reads Sent with her answer');
  ok(r._json.businesses.map(b => b.id).sort().join(',') === [H, K].sort().join(',') && r._json.businesses.find(b => b.id === K)?.name === 'Thomas Trucking', 'businesses: the home and its linked business, named');
  ok(r._json.forms.some(f => f.id === String(tr.id) && f.kind !== 'ask') && r._json.forms.some(f => f.id === String(ask1.id) && f.kind === 'ask') && !r._json.forms.some(f => f.id === String(xf.id)), "forms: the account's own, each with its kind");
  r = await admin('GET', { a: 'responses', lead: K });
  ok(r._status === 200 && (r._json.rows || []).some(x => x.formId === String(tr.id)), 'read from the linked business, the whole account comes back');

  /* PATCH ?a=seen { responseId }: that one row, nothing else */
  const draftRow = rowsOf(tm.id).find(x => x.draft);
  r = await admin('PATCH', { a: 'seen' }, { responseId: String(firstResp._id) });
  const seenNow = (id) => (_stores.form_responses.find(x => String(x._id) === String(id)) || {}).seenAt || '';
  ok(r._status === 200 && !!seenNow(firstResp._id), 'PATCH ?a=seen stamps seenAt on that response');
  ok(seenNow(TEAM_ID) === '' && seenNow(draftRow._id) === '' && !_stores.form_responses.filter(x => String(x._id) !== String(firstResp._id)).some(x => x.seenAt), 'and on no other row');
  await admin('PATCH', { a: 'seen' }, { responseId: String(draftRow._id) });
  ok(seenNow(draftRow._id) === '', 'a draft is never marked seen');
  r = await admin('PATCH', { a: 'seen' }, { responseId: { $ne: '' } });
  ok(r._status === 400 && !_stores.form_responses.filter(x => String(x._id) !== String(firstResp._id)).some(x => x.seenAt), 'an operator as responseId is 400 and marks nothing');
  r = await admin('GET', { a: 'responses', lead: H });
  ok((r._json.rows || []).find(x => x.responseId === String(firstResp._id))?.seenAt && (r._json.rows || []).find(x => x.responseId === TEAM_ID)?.seenAt === '', 'the read shows it seen and the team row still New');
  ok((await admin('PATCH', { a: 'seen' }, { responseId: TEAM_ID }, false))._status === 401 && seenNow(TEAM_ID) === '', 'seen is admin only');
}

section('7. placed forms: a form a block on her portal refers to is open to her (inline forms job)');
{
  _reset(); rob().length = 0; client().length = 0; (globalThis.__emails ||= []).length = 0;
  const H = 'd1d1d1d1d1d1d1d1d1d1d1d1', K = 'd2d2d2d2d2d2d2d2d2d2d2d2', J = 'd3d3d3d3d3d3d3d3d3d3d3d3', X = 'd4d4d4d4d4d4d4d4d4d4d4d4';
  /* Sharon's account: the home (Legacy Therapy), a shown business (Trucking) and a hidden one; another client with his own code. */
  _stores.call_leads = [
    { _id: H, business: 'Legacy Therapy', askFor: 'Sharon Hill', stage: 'client', portal: { token: 'ptokPHPHPHPHPHPHPHPHPHPHPH', modules: {}, businesses: [H, K, J] }, checklists: [] },
    { _id: K, business: 'Thomas Trucking', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: true }, checklists: [] },
    { _id: J, business: 'Hidden Co', askFor: 'Sharon Hill', stage: 'client', portal: { homeId: H, shown: false }, checklists: [] },
    { _id: X, business: 'Other Co', askFor: 'Pat Doe', stage: 'client', portal: { token: 'ptokPXPXPXPXPXPXPXPXPXPXPX', modules: {} }, checklists: [] },
  ];
  _stores.projects = [];
  const cS = await signIn('ptokPHPHPHPHPHPHPHPHPHPHPH'); const cP = await signIn('ptokPXPXPXPXPXPXPXPXPXPXPX');
  const portalGet = async (c, query = {}) => { const req = { method: 'GET', query: { r: 'portal', ...query }, headers: { cookie: c, 'x-forwarded-for': `198.51.100.${(ipN++ % 200) + 1}` }, url: '/api/portal', socket: {} }; const res = fakeRes(); await showcase(req, res); return res; };
  const place = (leadId, blocks) => leadsPatch({ action: 'portal', op: 'save', id: leadId, layout: { tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks }] } });
  const formBlock = (ref, id = 'b-form') => ({ id, type: 'form', ref });
  const make = async (leadId, templateId) => (await admin('POST', {}, { leadId, templateId }))._json.form;
  const row = (id) => _stores.forms.find(f => String(f._id) === String(id));
  const untouched = (id) => { const f = row(id); return f && f.status === 'draft' && !f.sentAt && !f.sentVia; };
  const notFoundBody = JSON.stringify((await door({ action: 'form_get', id: 'ffffffffffffffffffffffff' }, cS))._json);

  const fK = await make(K, 'business-questions-trucking'); const fH = await make(H, 'brand-intake'); const fM = await make(H, 'files-needed');
  const fJ = await make(J, 'brand-intake'); const fElse = await make(H, 'print-order'); const fLoose = await make(K, 'brand-intake');
  ok([fK, fH, fM, fJ, fElse, fLoose].every(f => f && untouched(f.id)), 'six forms made, every one a draft with no sentAt');
  let r = await door({ action: 'form_get', id: fK.id, biz: K }, cS);
  ok(r._status === 404 && JSON.stringify(r._json) === notFoundBody, 'before it is placed, a draft is the one 404');

  /* placing: Rob saves a layout with a form block; nothing is stamped, nothing is sent */
  const pushes0 = client().length; const rob0 = rob().length; const mails0 = globalThis.__emails.length;
  r = await place(K, [formBlock(fK.id)]);
  ok(r._status === 200 && (r._json.layout?.tabs?.[0]?.blocks || []).some(b => b.type === 'form' && b.ref === fK.id), 'Rob places Business questions on the trucking Home (a form block)');
  ok(untouched(fK.id), 'placing stamps nothing: still a draft, no sentAt, no sentVia');
  ok(client().length === pushes0 && rob().length === rob0 && globalThis.__emails.length === mails0, 'placing pushes nothing and emails nothing');

  /* open to her: every form read and write on the door */
  r = await door({ action: 'form_get', biz: K }, cS);
  const homeRow = (r._json?.forms || []).find(f => f.id === fK.id);
  ok(r._status === 200 && homeRow && homeRow.answered === 0 && homeRow.total === 12, `a placed form is open to her: form_get lists it on that business, 0 of 12 (${JSON.stringify(homeRow && { answered: homeRow.answered, total: homeRow.total })})`);
  r = await door({ action: 'form_get', id: fK.id, biz: K }, cS);
  ok(r._status === 200 && r._json.form?.id === fK.id && r._json.form.fields.length === 16 && r._json.form.status === 'sent' && !('leadId' in r._json.form), 'a placed form is open to her: form_get one, its sixteen fields, read as waiting on her');
  const kq = fK.fields.filter(f => f.type !== 'heading').map(f => f.id);
  const SECRET = 'Flatbed loads across Ohio';
  r = await door({ action: 'form_save', id: fK.id, biz: K, groups: [{ [kq[0]]: 'Thomas Trucking LLC', [kq[1]]: 'Since 2015', [kq[4]]: SECRET }] }, cS);
  ok(r._status === 200 && (_stores.form_responses || []).filter(x => x.formId === fK.id && x.draft).length === 1, 'a placed form is open to her: form_save keeps her draft');
  r = await door({ action: 'form_get', biz: K }, cS);
  const back = (r._json?.forms || []).find(f => f.id === fK.id);
  ok(back && back.answered === 3 && back.total === 12, `she leaves and comes back: 3 of 12 (${back && `${back.answered} of ${back.total}`})`);
  r = await portalGet(cS, { biz: K });
  ok(r._status === 200 && (r._json?.forms || []).some(f => f.id === fK.id), "the business's portal read carries it, so the form block draws it");
  ok(untouched(fK.id) && client().length === pushes0, 'her reads and saves stamp nothing and push nothing to her');

  /* Rob's side: the CRM reads In their app, and Let them know is one push with no text of the form */
  r = await admin('GET', { leadId: K });
  const crm = (r._json?.forms || []).find(f => String(f.id || f._id) === fK.id);
  const loose = (r._json?.forms || []).find(f => String(f.id || f._id) === fLoose.id);
  ok(crm && crm.placed === true && crm.status === 'draft' && loose && loose.placed === false, "Rob's list: the placed draft is placed (In their app), a draft not placed is not");
  const n0 = client().length;
  r = await admin('PATCH', { a: 'notify' }, { id: fK.id });
  ok(r._status === 200 && client().length === n0 + 1, "Rob's Let them know pushes exactly once for a tap");
  const pushed = JSON.stringify(client().at(-1) || {});
  ok(client().at(-1)?.leadId === K && !pushed.includes(fK.title) && !fK.fields.some(f => f.label && pushed.includes(f.label)) && !pushed.includes(SECRET) && !pushed.includes('Thomas Trucking LLC'), 'Let them know carries no text of the form: no title, no question, no answer');
  ok(untouched(fK.id), 'Let them know stamps nothing: the form is never marked sent');
  r = await admin('PATCH', { a: 'notify' }, { id: fK.id });
  ok(r._status === 200 && client().length === n0 + 2, 'a second tap is a second push, one per tap');
  r = await admin('PATCH', { a: 'notify' }, { id: fLoose.id });
  ok(r._status === 409 && client().length === n0 + 2, 'Let them know on a draft not placed is 409 and pushes nothing');
  r = await admin('PATCH', { a: 'notify' }, { id: fK.id }, false);
  ok(r._status === 401 && client().length === n0 + 2, 'Let them know is admin only');

  /* the send works on a placed form */
  r = await door({ action: 'form_submit', id: fK.id, biz: K, groups: [{ [kq[0]]: 'Thomas Trucking LLC', [kq[1]]: 'Since 2015', [kq[4]]: SECRET }] }, cS);
  ok(r._status === 200 && (_stores.form_responses || []).filter(x => x.formId === fK.id && !x.draft).length === 1 && row(fK.id).status === 'answered', `a placed form is open to her: form_submit sends it (${r._status})`);

  /* the home's own layout, and the Main portal's (two shown businesses) */
  await place(H, [formBlock(fH.id)]);
  r = await door({ action: 'form_get', id: fH.id }, cS);
  ok(r._status === 200 && untouched(fH.id), "a form placed on the home's own layout opens with no biz, still a draft");
  r = await leadsPatch({ action: 'portal', op: 'save', id: H, main: { greet: 'Hi', intro: '', layout: { tabs: [{ id: 'main', name: 'Home', icon: 'home', blocks: [{ id: 'needs', type: 'needs' }, formBlock(fM.id, 'b-main-form')] }] } } });
  r = await door({ action: 'form_get', id: fM.id }, cS);
  ok(r._status === 200 && untouched(fM.id), 'a form placed on the Main portal (two businesses shown) opens, still a draft');

  /* another client's layout: never opens */
  await place(X, [formBlock(fElse.id)]);
  r = await door({ action: 'form_get', id: fElse.id }, cS);
  ok(r._status === 404 && JSON.stringify(r._json) === notFoundBody, "a form placed only on another client's layout is the one 404 for her");
  r = await door({ action: 'form_get', id: fElse.id }, cP);
  ok(r._status === 404 && JSON.stringify(r._json) === notFoundBody, 'and the one 404 for the other client, whose layout names it');
  ok(!((await door({ action: 'form_get' }, cS))._json?.forms || []).some(f => f.id === fElse.id), 'it is on neither Home list');
  r = await admin('PATCH', { a: 'notify' }, { id: fElse.id });
  ok(r._status === 409, "Let them know refuses a form placed only on another client's layout");

  /* a hidden business: never opens, even with its form named on the home's layout */
  await place(J, [formBlock(fJ.id)]);
  await place(H, [formBlock(fH.id), formBlock(fJ.id, 'b-hidden')]);
  r = await door({ action: 'form_get', id: fJ.id, biz: J }, cS);
  ok(r._status === 404 && JSON.stringify(r._json) === notFoundBody, 'a form placed on a hidden business (shown false) is the one 404');
  ok((await door({ action: 'form_save', id: fJ.id, biz: J, groups: [{}] }, cS))._status === 404 && (await door({ action: 'form_get', id: fJ.id }, cS))._status === 404, 'no save on it, and naming it from the home is 404 too');
  r = await admin('GET', { leadId: J });
  const hid = (r._json?.forms || []).find(f => String(f.id || f._id) === fJ.id);
  ok(hid && hid.placed === false, `the hidden business's form, even named on the home's layout, is not placed for Rob (${hid && hid.placed})`);
  const n1 = client().length;
  r = await admin('PATCH', { a: 'notify' }, { id: fJ.id });
  ok(r._status === 409 && client().length === n1, "Let them know on a hidden business's form is 409 and pushes nothing");
  ok(untouched(fJ.id) && untouched(fElse.id), 'none of it stamped a form');

  /* taking the block off closes it again (the draft is kept) */
  await place(H, [{ id: 'hello', type: 'text', text: 'Hello' }]);
  r = await door({ action: 'form_get', id: fH.id }, cS);
  ok(r._status === 404 && untouched(fH.id), 'with the block taken off, the draft is the one 404 again');
}

/* 8. Two sends at once, and a task beside a send (the lists go through api/_lib/listWrite.js; the fake's reads are copies, so these
 * really cross). */
section('8. two at once: one send of a form taken once, and no list lost');
{
  const A = 'e1e1e1e1e1e1e1e1e1e1e1e1'; const T = 'ptokTWOTWOTWOTWOTWOTWOTWOT';
  const seed = async () => {
    _reset(); rob().length = 0;
    _stores.call_leads = [{ _id: A, business: 'Acme Plumbing', askFor: 'Jamie Lee', stage: 'client', portal: { token: T, modules: {} }, checklists: [{ id: 'l1', name: 'Kickoff', items: [{ id: 'k1', text: 'Send your logo files', client: true }] }] }];
    _stores.projects = [{ _id: 'pr1', leadId: A, name: 'Site', kind: 'website', stage: 'build', createdAt: '2026-11-01T00:00:00Z', revisions: { used: 0, max: 2, log: [] } }];
    const cT = await signIn(T);
    const f = (await admin('POST', {}, { leadId: A, templateId: 'website-change' }))._json.form;
    const row = _stores.forms[0]; Object.assign(row, { status: 'sent', sentAt: '2026-12-01T00:00:00.000Z', allowRepeat: false, usesRound: true });
    const text = f.fields.find(x => x.type === 'long').id; const page = f.fields.find(x => x.type === 'page').id;
    return { cT, row, send: (words) => door({ action: 'form_submit', id: f.id, groups: [{ [page]: 'Home page', [text]: words }] }, cT) };
  };
  /* Something else writes the lead between a door's read and its write: fn runs the moment before a write lands, once or every time. */
  const beforeWrite = (fn, { every = false } = {}) => { const L = _stores.call_leads; let n = 0; let busy = false; L.find = function find(...a) { const last = _log.at(-1); if (!busy && last?.op === 'updateOne' && last.collection === 'call_leads' && (every || !n)) { busy = true; n += 1; fn(this[0], n); busy = false; } return Array.prototype.find.apply(this, a); }; return () => { delete L.find; }; };
  const lead = () => _stores.call_leads[0]; const tasks = () => (lead().checklists || []).flatMap(l => l.items || []);
  let s = await seed();
  let two = await Promise.all([s.send('Bigger logo'), s.send('Bigger logo')]);
  ok(two.map(x => x._status).sort().join() === '200,409' && /already have your answers/.test(two.find(x => x._status === 409)?._json?.error || ''), `a form taken once and sent from two phones at the same moment: one send, the other is told I have it (${two.map(x => x._status).join()}) [send-once]`);
  ok(_stores.form_responses.length === 1 && _stores.projects[0].revisions.used === 1 && _stores.projects[0].revisions.log.length === 1 && tasks().filter(t => /Bigger logo/.test(t.text)).length === 1 && rob().length === 1, `one response, one round, one task and one push (${_stores.form_responses.length}, ${_stores.projects[0].revisions.used}, ${tasks().length}, ${rob().length}) [send-once]`);
  s = await seed();
  let undo = beforeWrite((l) => { l.checklists = [{ ...l.checklists[0], items: [{ ...l.checklists[0].items[0], done: true, doneAt: '2026-12-02T00:00:00.000Z' }] }, { id: 'l2', name: 'Rob', items: [{ id: 'r1', text: 'Order the wrap' }] }]; });
  let r = await s.send('Bigger logo'); undo();
  ok(r._status === 200 && tasks().find(t => t.id === 'k1')?.done === true && tasks().some(t => t.text === 'Order the wrap') && tasks().filter(t => /Bigger logo/.test(t.text)).length === 1, `a tick and a task of mine that land while her send is being written are kept beside it (${r._status} ${tasks().map(t => `${t.text}:${t.done}`).join(' | ')}) [send-lists]`);
  /* Somebody else is first every time: the send says nothing was saved, and the form is still hers to send. */
  s = await seed();
  undo = beforeWrite((l, n) => { l.checklists = [{ id: `z${n}`, name: 'Rob', items: [] }]; }, { every: true });
  r = await s.send('Bigger logo'); undo();
  ok(r._status === 503 && r._json.error === 'That did not save. Try again.' && !_stores.form_responses?.length && s.row.status === 'sent' && !s.row.answeredAt && !s.row.sendingAt && _stores.projects[0].revisions.used === 0 && !rob().length, `a send whose task never saved is a 503, with no response, no round, no push, and the form still open (${r._status} ${JSON.stringify(r._json)}, ${s.row.status}) [send-lost]`);
  r = await s.send('Bigger logo');
  ok(r._status === 200 && _stores.form_responses.length === 1, `and sending it again goes through once (${r._status}) [send-lost]`);
  /* The database goes away in the middle of a send, right after it took the form: nothing can be written, not even giving it back. */
  s = await seed(); await door({ action: 'form_save', id: s.row._id, groups: [{}] }, s.cT); rob().length = 0;
  const gone = () => _log.slice(-3).some(x => x.collection === 'forms' && x.op === 'updateOne'); let dead = false; const stores = ['call_leads', 'forms'].map(n => _stores[n]);
  for (const st of stores) st.find = function find(...a) { if (dead) throw new Error('connection lost'); const hit = Array.prototype.find.apply(this, a); if (gone()) dead = true; return hit; };
  const quiet = console.error; console.error = () => {}; r = await s.send('Bigger logo'); console.error = quiet; for (const st of stores) delete st.find;
  const held = s.row.sendingAt; const shows = await door({ action: 'form_get', id: s.row._id }, s.cT); const again = await s.send('Bigger logo'); const kept = await door({ action: 'form_save', id: s.row._id, groups: [{}] }, s.cT); s.row.sendingAt = new Date(Date.now() - 16e3).toISOString(); const later = await s.send('Bigger logo');
  ok(r._status === 500 && !!held && shows._json?.form?.status === 'sent' && !JSON.stringify(shows._json).includes('sendingAt') && again._status === 503 && kept._status === 503 && later._status === 200 && _stores.form_responses.filter(x => !x.draft).length === 1 && s.row.status === 'answered' && s.row.sendingAt === '', `a send that dies half way never says I have her answers: the form stays open, and a moment later it goes through once (${r._status}, ${shows._json?.form?.status}, ${again._status}, ${later._status}) [send-stuck]`);
  /* My Done on a request also finishes its task: her tick beside it stays, and when the task cannot be saved neither is the Done. */
  s = await seed(); await s.send('Bigger logo');
  const resp = () => _stores.form_responses[0]; const q = resp().requests[0];
  const done = () => admin('PATCH', { a: 'request' }, { responseId: String(resp()._id), requestId: q.id, status: 'done' });
  undo = beforeWrite((l) => { l.checklists = l.checklists.map(x => (x.id === 'l1' ? { ...x, items: [{ ...x.items[0], done: true }] } : x)); });
  r = await done(); undo();
  ok(r._status === 200 && tasks().find(t => t.id === 'k1')?.done === true && tasks().find(t => t.id === q.taskId)?.done === true, `a tick of hers that lands while my Done is being written stays (${r._status} ${tasks().map(t => `${t.id}:${t.done}`).join()}) [request-lists]`);
  s = await seed(); await s.send('Bigger logo'); q.id = resp().requests[0].id; const lists = lead().checklists;
  undo = beforeWrite((l, n) => { l.checklists = lists.map(x => ({ ...x, templateId: `y${n}` })); }, { every: true });
  r = await done(); undo();
  ok(r._status === 503 && resp().requests[0].status !== 'done', `a Done whose task never saved is a 503 and the request stays as it was, so the two never part (${r._status}, ${resp().requests[0].status}) [request-lists]`);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
