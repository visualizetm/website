#!/usr/bin/env node
/* Every lead loads (the desktop job, part 2): GET call-leads against the real handler and the real wrapper.
 *
 *   - 1,200 leads with the clients the oldest of all: every client, won, deal and booked record comes back, and comes first
 *   - the rest are newest first; two thousand in all, and whoever I work with is never the one left out
 *   - deleted records stay out, and a client's code still leaves only as its status
 *   - gzipped when the caller takes it, the same JSON either way, and what is sent for 1,200 records shaped like the real ones is under 2 MB
 *   - signed out it is still a 401, and the log line says a size and never a name
 *
 *   node scripts/leads-load-test.mjs      LEADS_FAULT=order|cap|gzip|deleted   puts one fault back in the copy (the proof below runs them)
 *   node scripts/leads-load-test.mjs --prove */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FAULTS = {
  order: [['_routes/call-leads.js', "return [...first, ...rest].slice(0, LEADS_MAX);", "return [...rest, ...first].slice(0, LEADS_MAX);"], /come first/],
  cap: [['_routes/call-leads.js', 'const LEADS_MAX = 2000;', 'const LEADS_MAX = 500;'], /every one of the 1,200/],
  gzip: [['_lib/handler.js', 'if (!takesGzip(req)) {', 'if (takesGzip(req) || true) {'], /under 2 MB/],
  deleted: [['_routes/call-leads.js', 'col.find({ deleted: { $ne: true }, stage })', 'col.find({ stage })'], /a deleted record stays out/],
};
if (process.argv.includes('--prove')) {
  let bad = 0;
  for (const [name, [, flag]] of Object.entries(FAULTS)) {
    const r = spawnSync(process.execPath, ['scripts/leads-load-test.mjs'], { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, LEADS_FAULT: name } });
    const own = r.stdout.split('\n').filter(l => l.startsWith('FAIL') && flag.test(l));
    if (r.status !== 0 && own.length) console.log(`ok   ${name}: ${own[0].slice(5, 120)}`); else { bad++; console.log(`FAIL ${name}: its own check still passes`); }
  }
  console.log(bad ? `${bad} not proven` : `Every fault proven: ${Object.keys(FAULTS).length}`); process.exit(bad ? 1 : 0);
}

const tmpBase = path.join(repoRoot, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
const tmp = fs.mkdtempSync(path.join(tmpBase, 'leads-load-')); const apiDst = path.join(tmp, 'api');
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
fs.cpSync(path.join(repoRoot, 'api'), apiDst, { recursive: true });
fs.writeFileSync(path.join(apiDst, '_lib', 'mongo.js'), fs.readFileSync(path.join(repoRoot, 'scripts', 'fake-mongo.js'), 'utf8'));
if (process.env.LEADS_FAULT) {
  const [[file, from, to]] = FAULTS[process.env.LEADS_FAULT]; const p = path.join(apiDst, file); const src = fs.readFileSync(p, 'utf8');
  if (!src.includes(from)) { console.log(`the fault found nothing to change in ${file}`); process.exit(2); }
  fs.writeFileSync(p, src.replace(from, to));
}
process.env.SESSION_SECRET = 'test-secret-not-real'; process.env.ADMIN_PASSWORD = `made-up-${Math.random()}`; delete process.env.VERCEL;
const load = (rel) => import(pathToFileURL(path.join(apiDst, rel)).href);
const { _stores, _reset } = await load('_lib/mongo.js');
const { route, takesGzip } = await load('_lib/handler.js');
const { signSession } = await load('_lib/auth.js');
const leads = route((await load('_routes/call-leads.js')).handler, { methods: ['GET', 'POST', 'PATCH', 'DELETE'] });
const lines = []; const log = console.log; console.log = (...a) => (String(a[0]).startsWith('[call-leads]') ? lines.push(a.join(' ')) : log(...a));

let fails = 0; let passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; log('FAIL ' + m); } };
/* The one way out: what the wire would carry, with the headers it goes with. */
const cookie = `vz_admin=${signSession()}`;
async function get({ encoding, signedIn = true, query = {} } = {}) {
  const res = { headersSent: false, code: 200, headers: {}, wire: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, getHeader(k) { return this.headers[k.toLowerCase()]; }, status(c) { this.code = c; return this; }, json(b) { this.wire = Buffer.from(JSON.stringify(b)); this.headersSent = true; return this; }, send(b) { this.wire = Buffer.isBuffer(b) ? b : Buffer.from(String(b)); this.headersSent = true; return this; } };
  await leads({ method: 'GET', url: '/api/admin/call-leads', query, socket: {}, headers: { ...(signedIn ? { cookie } : {}), ...(encoding ? { 'accept-encoding': encoding } : {}) } }, res);
  const zipped = res.headers['content-encoding'] === 'gzip';
  return { ...res, zipped, text: (zipped ? zlib.gunzipSync(res.wire) : res.wire).toString('utf8') };
}
/* Records shaped like the real ones, measured in the live database by size and count alone: about 8.6 KB each, most of it the call script
 * that nine neighbours in ten carry word for word (seven versions here), and about 2 KB that is nobody else's: the hook, the homework,
 * the ask, the notes, the angle, what was found. */
let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const word = () => { let w = ''; const n = 3 + Math.floor(rnd() * 5); for (let i = 0; i < n; i++) w += 'etaoinshrdlucmfwypvbgkjq'[Math.floor(rnd() * rnd() * 24)]; return w; };
const chars = (n) => { let s = word(); while (s.length < n) s += ` ${word()}`; return s; };
const VERSIONS = Array.from({ length: 7 }, () => ({
  objections: Array.from({ length: 10 }, () => ({ say: chars(40), respond: chars(170) })), close: { lockIt: chars(200), ifNo: chars(200), noAnswer: chars(180) },
  beforeYouDial: Array.from({ length: 5 }, () => chars(105)), followUpChecklist: Array.from({ length: 8 }, () => chars(62)), intro: chars(118), confirm: chars(66), question: chars(120), more: chars(1500),
}));
const record = (i, stage, at) => {
  const { intro, confirm, question, more, ...v } = VERSIONS[Math.floor(i / 9) % 7];
  return {
    _id: `6a00000000000000000${String(i).padStart(5, '0')}`, business: `${chars(16)} ${i}`, stage, createdAt: new Date(at), phone: `302-555-${String(i).padStart(4, '0')}`, email: `${word()}@example.com`, address: chars(40), ...v,
    descriptor: chars(80), angle: chars(190), notes: chars(600), phoneNote: chars(90), socials: { instagram: `https://instagram.com/${word()}`, facebook: `https://facebook.com/${word()}` },
    script: { confirm, intro, question, more, homework: chars(116), hook: chars(303), ask: chars(181) }, callLog: [], enrichment: { found: chars(330) },
  };
};
const START = Date.parse('2026-01-01T00:00:00Z');
const WORK = ['client', 'won', 'deal', 'booked']; const OPEN = ['triage', 'lead', 'nurture', 'declined'];
function fill(open, work) {
  _reset();
  _stores.call_leads = [
    ...Array.from({ length: work }, (_, i) => record(i, WORK[i % 4], START + i * 1000)), // the oldest of all
    ...Array.from({ length: open }, (_, i) => record(work + i, OPEN[i % 4], START + 864e5 + i * 60000)),
  ];
}

log('1. 1,200 leads, the clients the oldest');
fill(1160, 40);
Object.assign(_stores.call_leads[0], { portal: { token: 'aToken0123456789abcdefgh', code: { hash: 'THEHASH', salt: 'THESALT', version: 2, setAt: '2026-12-01T00:00:00.000Z' } } });
_stores.call_leads.push({ ...record(9001, 'client', START), deleted: true }, { ...record(9002, 'lead', Date.now()), deleted: true });
const inDb = JSON.stringify(_stores.call_leads.filter(l => !l.deleted)).length;
const zipped = await get({ encoding: 'gzip, deflate, br' }); const items = JSON.parse(zipped.text).items;
ok(zipped.code === 200 && items.length === 1200, `every one of the 1,200 comes back (${items.length})`);
ok(_stores.call_leads.filter(l => !l.deleted && WORK.includes(l.stage)).every(l => items.some(x => x._id === l._id)), 'every client, won, deal and booked record is there, the oldest included');
ok(items.slice(0, 40).every(l => WORK.includes(l.stage)) && items.slice(40).every(l => OPEN.includes(l.stage)), 'and they come first');
const newest = (l) => l.every((x, i) => !i || x.createdAt <= l[i - 1].createdAt);
ok(newest(items.slice(0, 40)) && newest(items.slice(40)), 'newest first inside each half');
ok(!items.some(l => /900[12]$/.test(l._id)), 'a deleted record stays out');
ok(!zipped.text.includes('THEHASH') && !zipped.text.includes('THESALT'), "a client's code never leaves with it");
const mb = (n) => `${(n / 1048576).toFixed(2)} MB`;
ok(inDb > 9 * 1048576 && zipped.zipped && zipped.wire.length < 2 * 1048576, `what is sent is under 2 MB (${mb(zipped.wire.length)} for ${mb(inDb)} of records)`);
ok(/^application\/json/.test(zipped.headers['content-type'] || '') && zipped.headers.vary === 'Accept-Encoding', `it is JSON, and says it varies by what the caller takes (${zipped.headers['content-type']}, ${zipped.headers.vary})`);
ok(lines.length === 1 && /^\[call-leads\] 1200 records, \d+ KB gzipped$/.test(lines[0]), `the log says how many and how big, nothing else (${lines[0]})`);

log('2. The same JSON without gzip');
const plain = await get(); ok(!plain.zipped && plain.text === zipped.text, 'a caller that does not take gzip gets the same JSON as it is');
const off = await get({ encoding: 'gzip;q=0, identity' }); ok(!off.zipped && off.text === zipped.text, 'and so does one that turns it off');
ok([['gzip', true], ['br, gzip;q=0.5', true], ['GZIP', true], ['deflate', false], ['gzip; q=0.0', false], ['xgzip', false], ['', false]].every(([h, want]) => takesGzip({ headers: { 'accept-encoding': h } }) === want) && takesGzip({}) === false, 'what counts as taking it');
const out = await get({ encoding: 'gzip', signedIn: false }); ok(out.code === 401 && !out.zipped && !out.text.includes('business'), `signed out it is a 401 (${out.code})`);

log('3. Two thousand is the most');
fill(2100, 60); const full = JSON.parse((await get({ encoding: 'gzip' })).text).items;
ok(full.length === 2000 && full.slice(0, 60).every(l => WORK.includes(l.stage)) && new Set(full.map(l => l._id)).size === 2000, `with 2,160 on file, 2,000 come back (${full.length}) and all sixty I work with are in them`);
ok(!full.some(l => l._id === _stores.call_leads[60]._id) && full.some(l => l._id === _stores.call_leads.at(-1)._id), 'what is left out is the oldest of the rest');
fill(0, 0); ok((await get({ encoding: 'gzip' })).text === '{"items":[]}', 'and nothing at all is an empty list');

log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
