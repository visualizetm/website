#!/usr/bin/env node
/* Forms shared by link (portal fixes, M3; api/_lib/formShare.js, docs/FORMS-CONTRACT.md "Shared by link") against the real handlers.
 *   1. the pieces      the token (22 base64url, never a portal token), the PIN (never weak), its seal, the vz_form cookie
 *   2. Rob's route     on only for a collect form with a consent question, the link and PIN back to Rob only, no pinEnc anywhere,
 *                      a typed weak PIN refused, Let them manage it, Mark all seen
 *   3. the public door share_open's one answer for every link that is not open, share_pin's lock at five and the cookie,
 *                      the IP limiter, share_submit (the cookie or no PIN, the name, the consent, no upload, the 200 cap),
 *                      pushes with no answer text, a new link, a new PIN and off killing every open cookie
 *   4. the walls       vz_form opens no other door, nothing a responder reads carries pinEnc or the PIN, the backup
 *   5. the client      her three actions only while Rob lets her, her own forms only; Collected on her form block
 *   node scripts/form-share-test.mjs        (FORM_SHARE_ROOT=<copy> reads the code from a copy, for form-share-guard-proof.mjs) */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { clientSignIn } from './client-signin.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ROOT = process.env.FORM_SHARE_ROOT ? path.resolve(process.env.FORM_SHARE_ROOT) : repoRoot;
let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log(`  ok   ${m}`); } else { fails++; console.log(`  FAIL ${m}`); } };
const section = (t) => console.log(`\n${t}`);
const fakeRes = () => ({ _status: 200, _json: null, _headers: {}, headersSent: false, status(c) { this._status = c; return this; }, json(p) { this._json = p; this.headersSent = true; return this; }, setHeader(k, v) { this._headers[k] = v; }, send(p) { this._body = String(p); try { this._json = JSON.parse(this._body); } catch { this._json = null; } this.headersSent = true; return this; }, end() { return this; } });

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'fshare-')); const apiDst = path.join(tmp, 'api');
fs.cpSync(path.join(ROOT, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
fs.writeFileSync(path.join(apiDst, '_lib', 'notify.js'), "export const PUSH_DELIVERY = {};\nexport const ownerSubs = async () => [];\nexport const clientSubs = async () => [];\nexport async function sendPush(db, msg) { (globalThis.__rob ||= []).push({ ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendClientPush(db, leadId, msg) { (globalThis.__client ||= []).push({ leadId: String(leadId), ...msg }); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; }\nexport async function sendEmail() { (globalThis.__emails ||= []).push(1); return { ok: true }; }\n");
process.env.SESSION_SECRET = 'test-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud'; delete process.env.VERCEL; delete process.env.RESEND_API_KEY;
const load = async (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores } = await load('_lib/mongo.js');
const adminIndex = (await load('admin/index.js')).default;
const showcase = (await load('showcase.js')).default;
const { signSession } = await load('_lib/auth.js');
const S = await load('_lib/formShare.js');
const P = await load('_lib/plannerPush.js');
const { isWeakCode } = await load('_lib/clientCode.js');
const { formFromTemplate } = await load('_lib/formFields.js');
const backup = (await load('_routes/backup.js')).handler;
const adminCookie = `vz_admin=${signSession()}`;
const signIn = clientSignIn({ load, stores: _stores });
/* A daytime clock in New York, so the client quiet hours do not decide a check unless one asks them to. */
const NOON = Date.parse('2026-12-17T17:00:00Z'); const NIGHT = Date.parse('2026-12-18T04:00:00Z');
P.clock.now = () => NOON;

let ipN = 1; const freshIp = () => `203.0.113.${(ipN++ % 250) + 1}`;
const admin = async (method, query = {}, body, withCookie = true) => { const req = { method, query: { r: 'forms', ...query }, body, headers: withCookie ? { cookie: adminCookie } : {}, url: '/api/admin/index?r=forms', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; };
const app = async (a, method, { body, query = {}, cookie = '', ip = freshIp() } = {}) => { const req = { method, query: { r: 'app', a, ...query }, body, headers: { 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}) }, url: `/api/app/${a}`, socket: {} }; const res = fakeRes(); await showcase(req, res); return res; };
const portal = async (method, body, cookie, query = {}) => { const req = { method, query: { r: 'portal', ...query }, body, headers: { 'x-forwarded-for': freshIp(), ...(cookie ? { cookie } : {}) }, url: '/api/portal', socket: {} }; const res = fakeRes(); await showcase(req, res); return res; };
const formCookieOf = (res) => { const m = /^vz_form=([^;]+)/.exec(String(res._headers['Set-Cookie'] || '')); return m ? `vz_form=${m[1]}` : ''; };
const rob = () => (globalThis.__rob ||= []); const client = () => (globalThis.__client ||= []);
const seen = []; // every body a responder was answered with
const asResponder = (res) => { seen.push(JSON.stringify(res._json || {})); return res; };
const tokenOf = (link) => String(link || '').split('/f/')[1] || '';

/* The fixture: Sharon's account (a home and a linked business), another client, and their forms. */
const HOME = 'aaaaaaaaaaaaaaaaaaaa0001'; const TRUCK = 'aaaaaaaaaaaaaaaaaaaa0002'; const OTHER = 'aaaaaaaaaaaaaaaaaaaa0003';
_stores.call_leads = [
  { _id: HOME, business: 'Legacy Therapy', askFor: 'Sharon Parker', stage: 'client', portal: { token: 'ptokHOMEaaaaaaaaaaaaaaaa', businesses: [TRUCK], look: { short: 'Legacy', color: '#2a6f97' } } },
  { _id: TRUCK, business: "Sharon's trucking business", askFor: 'Sharon Parker', stage: 'client', portal: { token: 'ptokTRUCKaaaaaaaaaaaaaaa', homeId: HOME, shown: true } },
  { _id: OTHER, business: 'Other Co', askFor: 'Olive Other', stage: 'client', portal: { token: 'ptokOTHERaaaaaaaaaaaaaaa' } },
];
_stores.forms = []; _stores.form_responses = []; _stores.settings = []; _stores.projects = [];
const create = async (leadId, templateId) => (await admin('POST', {}, { leadId, templateId }))._json.form;
const testi = await create(HOME, 'testimonials');
const change = await create(HOME, 'website-change');
const brand = await create(HOME, 'brand-intake'); // collect, no consent question
const otherTesti = await create(OTHER, 'testimonials');
const F = formFromTemplate('testimonials');
const fid = (label) => testi.fields.find(f => f.label === label).id;
const NAME = fid('Name or initials to show'); const WHAT = fid('What changed for you?'); const OKAY = fid('Okay to post this on the website?');
const SECRET_WORDS = 'Zebra marmalade turnpike';
const good = (extra = {}) => ({ [NAME]: 'J.R.', [WHAT]: `${SECRET_WORDS}\nand a second line`, [OKAY]: ['Yes, okay to post'], ...extra });

section('1. the pieces');
const tokens = Array.from({ length: 200 }, () => S.mintShareToken());
ok(tokens.every(t => /^[A-Za-z0-9_-]{22}$/.test(t)) && new Set(tokens).size === tokens.length, 'a share token is 22 characters of base64url, never repeated');
const pins = Array.from({ length: 2000 }, () => S.mintPin());
ok(pins.every(p => /^\d{4}$/.test(p) && !isWeakCode(p)), 'a minted PIN is four digits and never a weak one (the clientCode rule)');
const sealed = S.encryptPin('4071');
ok(S.decryptPin(sealed) === '4071' && !sealed.includes('4071') && S.encryptPin('4071') !== sealed, 'the PIN is sealed under the session secret, never stored as digits, a fresh seal each time');
ok(S.pinMatches(sealed, '4071') && !S.pinMatches(sealed, '4072') && !S.pinMatches(sealed, '') && !S.pinMatches('', '4071'), 'pinMatches: the right four digits only, a missing seal never matches');
const fc = S.signForm('formA', 3);
ok(S.verifyForm({ headers: { cookie: `vz_form=${fc}` } })?.formId === 'formA' && S.verifyForm({ headers: { cookie: `vz_form=${fc}` } })?.version === 3, 'vz_form carries one form and its share version');
ok(!S.verifyForm({ headers: { cookie: `vz_form=${fc.replace(/.$/, c => (c === 'A' ? 'B' : 'A'))}` } }) && !S.verifyForm({ headers: { cookie: `vz_form=formB.${fc.split('.').slice(1).join('.')}` } }), 'a tampered vz_form does not verify');
ok(/HttpOnly/.test(S.formCookie('x')) && /Secure/.test(S.formCookie('x')) && /SameSite=Lax/.test(S.formCookie('x')) && /Max-Age=1800/.test(S.formCookie('x')) && /Path=\/api\/app/.test(S.formCookie('x')), 'the cookie is HttpOnly, Secure, SameSite Lax, 30 minutes, on the app door only');
ok(!S.shareable({ ...F, mode: 'change' }) && !S.shareable({ mode: 'collect', fields: [] }) && S.shareable({ ...F, status: 'sent' }) && !S.shareable({ ...F, status: 'closed' }), 'only a collect form with a consent question, not closed, can be shared');

section('2. Rob\'s route');
let r = await admin('PATCH', { a: 'share' }, { id: change.id, op: 'on' });
ok(r._status === 409 && !_stores.forms.find(f => String(f._id) === change.id).share, 'a change request form is never shared (409, nothing written)');
r = await admin('PATCH', { a: 'share' }, { id: brand.id, op: 'on' });
ok(r._status === 409 && /Okay to post/.test(r._json?.error || ''), 'a collect form with no consent question is not shared');
ok((await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'on' }, false))._status === 401, 'the share write is admin only');
r = await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'on' });
const share1 = r._json?.share || {};
const TOKEN1 = tokenOf(share1.link);
ok(r._status === 200 && share1.on && /^https:\/\/app\.visualizeclients\.com\/f\/[A-Za-z0-9_-]{22}$/.test(share1.link) && /^\d{4}$/.test(share1.pin) && share1.pinRequired === true, 'on: a link on the app host and a four digit PIN come back to Rob, PIN required by default');
const stored = () => _stores.forms.find(f => String(f._id) === testi.id);
ok(stored().share.token === TOKEN1 && stored().share.version === 1 && !stored().share.pinEnc.includes(share1.pin) && !Object.values(_stores.call_leads).some(l => l.portal?.token === TOKEN1), 'stored: the token, version 1 and the sealed PIN; the token is no portal token');
ok(!JSON.stringify(r._json).includes('pinEnc') && !JSON.stringify(r._json).includes(stored().share.pinEnc), 'Rob\'s answer carries the digits, never pinEnc');
r = await admin('GET', { id: testi.id });
ok(r._json?.form?.share?.pin === share1.pin && !JSON.stringify(r._json).includes('pinEnc'), 'GET ?id reads the PIN for Rob, never pinEnc');
r = await admin('GET', { leadId: HOME });
ok(r._status === 200 && r._json.forms.find(f => f.id === testi.id)?.share?.on === true && !('pin' in r._json.forms.find(f => f.id === testi.id).share) && !JSON.stringify(r._json).includes('pinEnc'), 'the list carries the share without the PIN and without pinEnc');
r = await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'pin', value: '1234' });
ok(r._status === 400 && S.decryptPin(stored().share.pinEnc) === share1.pin, 'a typed weak PIN (1234) is refused and nothing changes');
r = await admin('PATCH', {}, { id: testi.id, set: { share: { on: true, token: 'x'.repeat(22), pinEnc: 'v1.a.b.c' } } });
ok(stored().share.token === TOKEN1, 'the form PATCH cannot write a share (sanitizeForm is the schema)');
let PIN = share1.pin;

section('3. the public door: share_open');
const one = [];
for (const t of ['', 'nope', 'A'.repeat(22), `${TOKEN1}x`, TOKEN1.slice(1), '{"$ne":null}']) { const x = await app('share_open', 'GET', { query: { token: t } }); one.push(`${x._status}:${JSON.stringify(x._json)}`); }
const offForm = await create(HOME, 'testimonials');
const draftTok = (await admin('PATCH', { a: 'share' }, { id: offForm.id, op: 'on' }))._json.share.link;
await admin('PATCH', { a: 'share' }, { id: offForm.id, op: 'off' });
one.push(`${(await app('share_open', 'GET', { query: { token: tokenOf(draftTok) } }))._status}:${JSON.stringify((await app('share_open', 'GET', { query: { token: tokenOf(draftTok) } }))._json)}`);
ok(new Set(one).size === 1 && one[0] === `404:${JSON.stringify({ error: "This link isn't open" })}`, `an unknown, malformed, off or injected token gets the one answer (${[...new Set(one)].join(' | ')})`);
r = asResponder(await app('share_open', 'GET', { query: { token: TOKEN1 } }));
ok(r._status === 200 && r._json.pin === true && r._json.form === null && r._json.title === 'Testimonials' && r._json.business === 'Legacy' && r._json.look?.short === 'Legacy' && r._json.sharedBy === 'Sharon', 'an open link answers the look, the title, the short name Rob set (decision 49) and who shared it, and asks for the PIN before any question');
ok(r._json.estimateMin === 0 && Object.keys(r._json).sort().join() === 'business,estimateMin,form,full,look,pin,sharedBy,title', `share_open's keys, the estimate 0 when Rob set none (${Object.keys(r._json).sort().join()})`);

section('3b. share_pin: the lock and the cookie');
const IP_A = '198.18.0.7';
const wrong = PIN === '0001' ? '0002' : '0001';
const tries = [];
for (let i = 0; i < 5; i++) tries.push(asResponder(await app('share_pin', 'POST', { body: { token: TOKEN1, pin: wrong }, ip: IP_A })));
ok(tries.slice(0, 4).every((x, i) => x._status === 401 && x._json.left === 4 - i) && tries[4]._status === 423 && tries[4]._json.minutes === 15, `four wrong say how many are left, the fifth locks fifteen minutes (${tries.map(x => x._status).join(',')})`);
r = asResponder(await app('share_pin', 'POST', { body: { token: TOKEN1, pin: PIN }, ip: IP_A }));
ok(r._status === 423 && !r._headers['Set-Cookie'], 'during the lock even the right PIN from that address is refused, no cookie');
r = asResponder(await app('share_pin', 'POST', { body: { token: TOKEN1, pin: PIN }, ip: '198.18.0.8' }));
const C1 = formCookieOf(r);
ok(r._status === 200 && C1 && Array.isArray(r._json.form?.fields) && r._json.pin === false, 'the lock is per address: the right PIN from another address opens the form and sets vz_form');
ok(!r._json.form.fields.some(f => f.type === 'file') && r._json.form.fields.every(f => !('prefill' in f) || true), 'a responder\'s form has no upload question');
/* Twenty PINs at the same moment, the right one last: five are compared, then that address waits, as it does one after another. */
{ const ips = '198.18.0.61'; const pins = Array.from({ length: 19 }, (_, i) => String(1300 + i * 11)).filter(p => p !== PIN);
  const all = (await Promise.all([...pins, PIN].map(p => app('share_pin', 'POST', { body: { token: TOKEN1, pin: p }, ip: ips })))).map(asResponder);
  const n = (s) => all.filter(x => x._status === s).length;
  ok(n(200) === 0 && n(401) <= 5 && n(401) + n(423) === all.length && all.every(x => !x._headers['Set-Cookie']), `twenty PINs at once from one address, the right one last: no more than five are compared and none opens it (${n(200)}, ${n(401)}, ${n(423)}) [pin-burst]`); }
const many = [];
for (let i = 0; i < 21; i++) many.push((await app('share_pin', 'POST', { body: { token: S.mintShareToken(), pin: '4071' }, ip: '198.18.0.99' }))._status);
ok(many.slice(0, 20).every(s => s === 404) && many[20] === 429, `twenty tries an hour per address through the shared limiter, the twenty first is 429 (${many.slice(18).join(',')})`);

section('3c. share_submit');
rob().length = 0; client().length = 0;
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: 'Dana', answers: good() } }));
ok(r._status === 401 && !_stores.form_responses.length, 'with a PIN asked, no cookie is 401 and nothing is stored');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: '  ', answers: good() }, cookie: C1 }));
ok(r._status === 400 && r._json.missing.some(m => m.field === 'senderName'), 'Your name is required of a link responder');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: 'Dana', answers: good({ [OKAY]: [] }) }, cookie: C1 }));
ok(r._status === 400 && r._json.missing.some(m => m.field === OKAY) && !_stores.form_responses.length, 'the consent box stays required');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: '<b>Dana</b> from the front desk', answers: good({ evil: 'x', [fid('Which service?')]: 'Coaching' }) }, cookie: C1 }));
const row = _stores.form_responses[0] || {};
ok(r._status === 200 && r._json.line === 'Sent. Thank you.', 'a send with the cookie is stored');
ok(row.via === 'link' && row.senderName === 'Dana from the front desk' && row.consent === true && row.seenAt === '' && row.draft === false && row.leadId === HOME && row.answers.length === 1 && !('evil' in row.answers[0]), 'the row: via link, the name with tags stripped, consent true, unseen, one group, only the form\'s own questions');
ok(!_stores.forms.find(f => String(f._id) === testi.id).status || stored().status === 'draft', 'a link response never marks the form sent or answered');
const pushes = JSON.stringify([...rob(), ...client()]);
ok(rob().length === 1 && rob()[0].title === 'New testimonial for Legacy Therapy' && client().length === 1 && client()[0].leadId === HOME, `Rob gets "New testimonial for Legacy Therapy" and Sharon's account one push (${rob()[0]?.title})`);
ok(client()[0]?.url === 'https://app.visualizeclients.com/', `and it opens the business the form is for, here her first page (${client()[0]?.url})`);
ok(!pushes.includes('Zebra') && !pushes.includes('Dana') && !pushes.includes('J.R.') && !pushes.includes('Coaching'), 'no push carries an answer, a name or the sender');
P.clock.now = () => NIGHT; client().length = 0;
await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: 'Eli', answers: good() }, cookie: C1 });
ok(client().length === 0 && rob().length === 2, 'in the client quiet hours Sharon gets no push; Rob still does');
P.clock.now = () => NOON;
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: 'Fay', answers: good({ [NAME]: '', file: 'https://res.cloudinary.com/vzcloud/image/upload/v1/a.png' }) }, cookie: C1 }));
ok(r._status === 400 && r._json.missing.some(m => m.field === NAME), 'a wrong shaped answer counts as unanswered');

/* The form of her second business: its push opens that business, and while I hide the business from her there is no push at all. */
{
  const n = [client().length, rob().length]; const theirs = await create(TRUCK, 'testimonials'); const by = (label) => theirs.fields.find(f => f.label === label).id;
  const at = tokenOf((await admin('PATCH', { a: 'share' }, { id: theirs.id, op: 'on' }))._json?.share?.link);
  await admin('PATCH', { a: 'share' }, { id: theirs.id, op: 'pinRequired', value: false });
  const send = () => app('share_submit', 'POST', { body: { token: at, senderName: 'Moe', answers: { [by('Name or initials to show')]: 'M.', [by('What changed for you?')]: 'On time', [by('Okay to post this on the website?')]: ['Yes, okay to post'] } } });
  const a = await send(); const truck = _stores.call_leads.find(l => String(l._id) === TRUCK);
  ok(a._status === 200 && client().length === n[0] + 1 && client().at(-1).url === `https://app.visualizeclients.com/b/${TRUCK}`, `an answer for her second business opens that business (${a._status}, ${client().at(-1)?.url}) [share-biz]`);
  truck.portal.shown = false;
  const b = await send();
  ok(b._status === 200 && client().length === n[0] + 1 && rob().length === n[1] + 2, `a business I keep hidden from her pushes me and never her (${b._status}, ${client().length - n[0]}) [share-biz]`);
  truck.portal.shown = true; client().length = n[0]; rob().length = n[1]; _stores.form_responses = _stores.form_responses.filter(x => x.formId !== theirs.id); _stores.forms = _stores.forms.filter(x => String(x._id) !== theirs.id);
}

/* A form with an upload question: the responder never sees it and an upload never rides in. */
const up = await create(HOME, '');
await admin('PATCH', {}, { id: up.id, set: { mode: 'collect', fields: [{ id: 'who', type: 'short', label: 'Who', required: true }, { id: 'pic', type: 'file', label: 'A photo' }, { id: 'okay', type: 'checks', label: 'Okay to post?', required: true, options: ['Yes'] }] } });
const upTok = tokenOf((await admin('PATCH', { a: 'share' }, { id: up.id, op: 'on' }))._json.share.link);
await admin('PATCH', { a: 'share' }, { id: up.id, op: 'pinRequired', value: false });
r = asResponder(await app('share_open', 'GET', { query: { token: upTok } }));
ok(r._status === 200 && r._json.form.fields.map(f => f.id).join() === 'who,okay', 'an upload question is not on a responder\'s form');
r = asResponder(await app('share_submit', 'POST', { body: { token: upTok, senderName: 'Pat', answers: { who: 'Pat', pic: ['https://res.cloudinary.com/vzcloud/image/upload/v1/a.png'], okay: ['Yes'] } } }));
ok(r._status === 200 && !JSON.stringify(_stores.form_responses).includes('cloudinary'), 'no upload rides in through a share link, even on the studio cloud');

section('3d. a new link, a new PIN and off kill every open cookie');
const otherShare = (await admin('PATCH', { a: 'share' }, { id: otherTesti.id, op: 'on' }))._json.share;
r = asResponder(await app('share_submit', 'POST', { body: { token: tokenOf(otherShare.link), senderName: 'Gus', answers: good() }, cookie: C1 }));
ok(r._status === 401 || r._status === 400, 'one form\'s cookie does not open another form');
ok(!_stores.form_responses.some(x => x.formId === otherTesti.id), 'nothing is stored on the other form');
r = await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'pin' });
PIN = r._json.share.pin;
ok(r._status === 200 && stored().share.version === 2 && /^\d{4}$/.test(PIN) && !isWeakCode(PIN), 'New PIN: a fresh PIN, version 2');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN1, senderName: 'Hal', answers: good() }, cookie: C1 }));
ok(r._status === 401, 'after a new PIN the open cookie is dead');
r = asResponder(await app('share_pin', 'POST', { body: { token: TOKEN1, pin: PIN } }));
const C2 = formCookieOf(r);
r = await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'link' });
const TOKEN2 = tokenOf(r._json.share.link);
ok(TOKEN2 && TOKEN2 !== TOKEN1 && stored().share.version === 3, 'New link: a fresh token, version 3');
r = asResponder(await app('share_open', 'GET', { query: { token: TOKEN1 } }));
ok(r._status === 404 && r._json.error === "This link isn't open", 'the old link gets the one answer');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'Ivy', answers: good() }, cookie: C2 }));
ok(r._status === 401, 'a cookie from before the new link is dead on the new one too');
r = asResponder(await app('share_pin', 'POST', { body: { token: TOKEN2, pin: PIN } }));
const C3 = formCookieOf(r);
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'off' });
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'Jo', answers: good() }, cookie: C3 }));
ok(r._status === 404 && r._json.error === "This link isn't open", 'off: the link is the one answer, even with a live cookie');
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'on' });
ok(tokenOf((await admin('GET', { id: testi.id }))._json.form.share.link) === TOKEN2, 'on again keeps the link');
await admin('PATCH', {}, { id: testi.id, set: { status: 'closed' } });
ok((await app('share_open', 'GET', { query: { token: TOKEN2 } }))._status === 404, 'a closed form\'s link is not open');
await admin('PATCH', {}, { id: testi.id, set: { status: 'sent' } });
await admin('PATCH', {}, { id: testi.id, set: { mode: 'change' } });
ok((await app('share_open', 'GET', { query: { token: TOKEN2 } }))._status === 404, 'a form switched to change requests is not open');
await admin('PATCH', {}, { id: testi.id, set: { mode: 'collect' } });

section('3e. no PIN asked, and the 200 cap');
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'pinRequired', value: false });
r = asResponder(await app('share_open', 'GET', { query: { token: TOKEN2 } }));
ok(r._status === 200 && r._json.pin === false && Array.isArray(r._json.form?.fields), 'with no PIN asked the questions come with share_open');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'Kit', answers: good() } }));
ok(r._status === 200, 'and a send needs no cookie');
const have = _stores.form_responses.filter(x => x.formId === testi.id && x.via === 'link').length;
for (let i = have; i < 199; i++) _stores.form_responses.push({ _id: `seed${i}`, formId: testi.id, leadId: HOME, via: 'link', senderName: `S${i}`, answers: [{}], consent: true, draft: false, submittedAt: new Date(NOON - i * 1000).toISOString(), seenAt: '' });
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'Two hundred', answers: good() } }));
ok(r._status === 200, 'the two hundredth link response is stored');
r = asResponder(await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'One too many', answers: good() } }));
ok(r._status === 409 && _stores.form_responses.filter(x => x.formId === testi.id && x.via === 'link').length === 200, 'the two hundred and first is 409 and not stored');
r = asResponder(await app('share_open', 'GET', { query: { token: TOKEN2 } }));
ok(r._json.full === true && r._json.form === null, 'a full form says so and shows no questions');
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'pinRequired', value: true });

section('4. the walls');
const C4 = formCookieOf(asResponder(await app('share_pin', 'POST', { body: { token: TOKEN2, pin: PIN } })));
const raw = C4.split('=')[1];
ok((await portal('GET', undefined, C4))._status === 401, 'vz_form does not open the portal');
ok((await portal('GET', undefined, `vz_client=${raw}`))._status === 401, 'vz_form\'s value under the vz_client name does not open the portal');
ok((await app('me', 'GET', { cookie: C4 }))._json?.signedIn === false && (await app('me', 'GET', { cookie: `vz_client=${raw}` }))._json?.signedIn === false, 'the code door\'s me reads it as signed out');
ok((await admin('GET', { leadId: HOME }, undefined, false))._status === 401 && (await (async () => { const req = { method: 'GET', query: { r: 'forms' }, headers: { cookie: `vz_admin=${raw}` }, url: '/api/admin/index?r=forms', socket: {} }; const res = fakeRes(); await adminIndex(req, res); return res; })())._status === 401, 'nor the admin');
const all = seen.join('\n');
ok(!all.includes('pinEnc') && !all.includes(stored().share.pinEnc) && !/"pin":"\d{4}"/.test(all) && !all.includes(PIN.length === 4 ? `"${PIN}"` : 'never'), 'nothing a responder was answered carries pinEnc or the PIN');
ok(!all.includes('Zebra') && !all.includes('S10'), 'a responder never reads another response');
const b = fakeRes(); await backup({ method: 'GET', query: {}, headers: {} }, b);
ok(b._status === 200 && !String(b._body).includes('pinEnc') && !String(b._body).includes(stored().share.pinEnc), 'the backup carries no pinEnc');

section('5. the client: her three actions and Collected');
const sharon = await signIn(_stores.call_leads[0].portal.token);
r = await portal('POST', { action: 'share_view_pin', id: testi.id }, sharon);
ok(r._status === 404, 'before Rob lets her manage it, her share actions are the one 404');
await admin('PATCH', { a: 'share' }, { id: testi.id, op: 'manage', value: true });
r = await portal('POST', { action: 'share_view_pin', id: testi.id }, sharon);
ok(r._status === 200 && r._json.pin === PIN && Object.keys(r._json).join() === 'pin', 'share_view_pin: the digits, to her own session, and nothing else');
r = await portal('POST', { action: 'share_pin_new', id: testi.id }, sharon);
const herPin = r._json?.pin;
ok(r._status === 200 && /^\d{4}$/.test(herPin) && herPin !== PIN && !isWeakCode(herPin) && stored().share.version === 4 && !JSON.stringify(r._json).includes('pinEnc'), 'share_pin_new: a fresh PIN, the version bumped, no pinEnc');
ok((await app('share_submit', 'POST', { body: { token: TOKEN2, senderName: 'Lou', answers: good() }, cookie: C4 }))._status === 401, 'her New PIN stops the old one right away');
r = await portal('POST', { action: 'share_toggle', id: testi.id, on: false }, sharon);
ok(r._status === 200 && r._json.share.on === false && (await app('share_open', 'GET', { query: { token: TOKEN2 } }))._status === 404, 'share_toggle off closes the link');
r = await portal('POST', { action: 'share_toggle', id: testi.id, on: true }, sharon);
ok(r._status === 200 && r._json.share.on && tokenOf(r._json.share.link) === TOKEN2 && !('pin' in r._json), 'share_toggle on opens the same link, no PIN in that answer');
await admin('PATCH', { a: 'share' }, { id: otherTesti.id, op: 'manage', value: true });
ok((await portal('POST', { action: 'share_view_pin', id: otherTesti.id }, sharon))._status === 404 && (await portal('POST', { action: 'share_toggle', id: change.id, on: true }, sharon))._status === 404, 'another client\'s form and a change form are the one 404');
ok((await portal('POST', { action: 'share_view_pin', id: testi.id }))._status === 401, 'no session, no PIN');
/* Collected on her form block */
await admin('POST', { a: 'sent' }, { id: testi.id, via: 'sms' });
_stores.form_responses.push({ _id: 'mine1', formId: testi.id, leadId: HOME, answers: [{ [NAME]: 'Sharon', [WHAT]: 'My own words' }], draft: false, submittedAt: new Date(NOON + 1000).toISOString() });
_stores.call_leads[0].portal.layout = { tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks: [{ id: 'b1', type: 'form', ref: testi.id }] }] };
r = await portal('GET', undefined, sharon, { biz: HOME });
const card = (r._json?.forms || []).find(f => f.id === testi.id);
ok(r._status === 200 && card?.collect && card.collected.count === 201 && card.collected.team === 200 && card.collected.rows.some(x => x.id === 'mine1' && x.from === '' && x.name === 'Sharon') && card.collected.rows.some(x => x.from && x.from !== 'J.R.' && x.quote === SECRET_WORDS && x.name === 'J.R.'), `her form block reads Collected: the count, how many from her team, rows from you and from a sender (${card?.collected?.count}/${card?.collected?.team})`);
ok(card?.share?.on === true && card.share.link.endsWith(TOKEN2) && !('pin' in card.share) && !JSON.stringify(r._json).includes('pinEnc'), 'and the share without the PIN or pinEnc');

section('6. Mark all seen');
r = await admin('GET', { leadId: HOME });
ok(r._json.forms.find(f => f.id === testi.id).newCount === 200, 'the list counts the unseen link responses');
r = await admin('PATCH', { a: 'seen' }, { id: testi.id });
ok(r._status === 200 && r._json.seen === 200 && (await admin('GET', { leadId: HOME }))._json.forms.find(f => f.id === testi.id).newCount === 0, 'Mark all seen stamps every one');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
