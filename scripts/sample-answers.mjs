/* The approved design's sample accounts (Damian, Sharon and everything) for the suites that mock their network (portal next). There is
 * one source and it is scripts/portal-accounts.mjs: scripts/portal-serve.mjs runs the real handlers over it in a child process, and
 * mockRoutes (scripts/audit-fixtures.mjs) asks that child for every answer, so an audit sees what the doors really send and a write
 * lands in the same data. Nothing is saved here, so nothing can drift.
 *
 *   SAMPLE_TOKENS          token to account: appSignIn(page, SAMPLE.damian) signs a page in as him
 *   sampleOf(text)         the account a token, a path or an address names, or ''
 *   sampleAnswer(q)        { status, headers, body } for one request: { as, method, path, body }
 *   sampleReset()          the accounts as they started (once a page, so one state never reads another's write)
 *   samplePageClock        for page.addInitScript: a page signed in as one of them reads the accounts' own day, Mon, Dec 28, 2026,
 *                          5:30 PM in New York; every other page keeps the clock it had
 *
 * The child is started by the first question and ends with this process. It needs no build: an audit serves its own. */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACCOUNTS, PIN } from './portal-accounts.mjs';

const HERE = fileURLToPath(import.meta.url);
const PICS = path.resolve(path.dirname(HERE), '..', 'docs', 'portal-approved', 'pictures');
export const SAMPLE = Object.fromEntries(Object.entries(ACCOUNTS).map(([name, a]) => [name, a.token]));
export const SAMPLE_TOKENS = Object.fromEntries(Object.entries(ACCOUNTS).map(([name, a]) => [a.token, name]));
const NAMES = Object.entries(ACCOUNTS).map(([name, a]) => [name, [a.token, a.lead, a.linked].filter(Boolean)]);
export const sampleOf = (text) => (NAMES.find(([, keys]) => keys.some(k => String(text || '').includes(k))) || [''])[0];

let child = null; // { proc, ready: Promise<{ base, cookies }>, ask(message) }
function start() {
  const proc = fork(HERE, ['--child'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'], cwd: path.resolve(path.dirname(HERE), '..') });
  const waits = new Map(); let n = 0;
  const ask = (type) => new Promise((ok, no) => { const id = ++n; waits.set(id, { ok, no }); proc.ref(); proc.channel?.ref(); proc.send({ id, type }); });
  proc.on('message', (m) => { const w = waits.get(m.id); waits.delete(m.id); if (!waits.size) { proc.unref(); proc.channel?.unref(); } if (m.error) w?.no(new Error(m.error)); else w?.ok(m); });
  proc.on('exit', (code) => { for (const w of waits.values()) w.no(new Error(`the sample accounts stopped (${code})`)); waits.clear(); child = null; });
  process.once('exit', () => proc.kill());
  child = { ready: ask('ready'), ask };
  return child;
}
const up = () => child || start();

/** One request as one of the accounts, answered by the real handlers. Addresses of the child's own pictures come back as this origin's. */
export async function sampleAnswer({ as, method = 'GET', path: where, body = '' }) {
  const { base, cookies } = await up().ready;
  const r = await fetch(base + where, { method, headers: { Cookie: cookies[as] || '', ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) }, ...(method === 'GET' ? {} : { body: body || '{}' }) });
  const text = (await r.text()).replaceAll(base, '');
  return { status: r.status, headers: { 'Cache-Control': 'no-store' }, contentType: r.headers.get('content-type') || 'application/json', body: text };
}
export const sampleReset = async () => { if (child) await child.ask('reset'); };
/** A picture or a paper the accounts name (/__pics/p1.jpg), read from the design's own folder. */
export function samplePicture(pathname) {
  const m = /^\/__(pics|files)\/([A-Za-z0-9._-]+)$/.exec(pathname); if (!m) return null;
  const f = path.join(PICS, m[2]); const file = fs.existsSync(f) ? f : m[1] === 'files' ? path.join(PICS, 'logo.png') : '';
  const type = { '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(file)];
  return file && type ? { contentType: type, body: fs.readFileSync(file) } : null;
}
export const samplePageClock = { content: `(${((pin, keys) => {
  let mine = false; try { const seen = `${document.cookie} ${location.href}`; mine = keys.some(k => seen.includes(k)); } catch { mine = false; }
  if (!mine) return;
  const R = Date; const off = pin - R.now();
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }
  globalThis.Date = D;
}).toString()})(${PIN}, ${JSON.stringify(NAMES.flatMap(([, keys]) => keys))});` };

if (process.argv[2] === '--child' && process.send) {
  const { startPortalServer } = await import('./portal-serve.mjs');
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-')); fs.writeFileSync(path.join(dist, 'index.html'), '<head></head>');
  const s = await startPortalServer({ dist, api: 'api' }); fs.rmSync(dist, { recursive: true, force: true });
  const cookies = Object.fromEntries([...s.accounts, 'rob'].map(n => [n, String(s.cookieFor(n))]));
  process.on('message', (m) => { if (m.type === 'reset') s.reset(); process.send({ id: m.id, base: s.base, cookies }); });
  process.on('disconnect', () => process.exit(0));
}
