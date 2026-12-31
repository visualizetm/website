/* The approved design's sample accounts on the REAL handlers, in one small server (portal next). It serves a built dist/ with the
 * single page fallback and gzip (the way scripts/mock-server.mjs does) and answers /api/* by reading vercel.json's rewrites and
 * calling the real functions in a temp copy of an api/ tree, with scripts/fake-mongo.js in place of the database, pushes and
 * emails recorded instead of sent, and every request the handlers would make to another host refused. Nothing here can reach a
 * live service. The data is scripts/portal-accounts.mjs; the clock, here and in every page, starts at its PIN and runs.
 *
 *   node scripts/portal-serve.mjs                       dist and ./api on a free port, all three accounts
 *   node scripts/portal-serve.mjs --port 4360 --dist <dir> --api <dir> --account damian --delay 300
 *     prints the address and one link per account: /__signin?as=damian (sharon, everything, rob) sets the cookie and opens
 *     the app (rob: the admin). &to=/app/money opens another page. The clock starts again at the pin on every sign in link.
 *
 *   import { startPortalServer, clockInit } from './portal-serve.mjs';
 *   const s = await startPortalServer({ dist, api, port, account, delayMs });
 *   await context.addInitScript(clockInit);            the same clock from the first line (index.html carries it too)
 *   await context.addCookies([s.cookieFor('damian')])  through the real code door; String(cookie) is the Cookie header
 *   s.stores                   the live fake database, by collection
 *   s.writes()                 every database write since the last reset, in order: { collection, op, filter, update }, and
 *                              .hash, a sha256 of the whole database (s.hash() alone): two equal hashes, nothing changed
 *   s.pushes()                 what would have been sent since the reset: { to: 'rob' | leadId | 'email', ... }
 *   s.requests()               every request since the reset: { method, path, query, url, api, action, status, at }
 *   s.setDelay(ms, re)         slow the answers whose path and query match (every /api/ one without re); 0 clears it
 *   s.failNext(re, status)     the next matching request answers that status once (0 drops the connection)
 *   s.reset()                  the accounts as they started, the same cookies still good, every record above emptied
 *   await s.close()            stops it and removes the temp copy (also done on exit, Ctrl C included)
 *
 * account is one name or 'all' (the default). tour: false (--first-timer) seeds the accounts as never having seen the walkthrough. The cookies come back without Secure and work on plain http; the server drops
 * Secure from the handlers' own Set-Cookie for the same reason, and changes nothing else of an answer. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createECDH } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clientSignIn } from './client-signin.mjs';
import { ACCOUNTS, PIN, accountStores } from './portal-accounts.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PICS = path.join(REPO, 'docs', 'portal-approved', 'pictures');

/* ── The clock. The same function runs here and, as text, in every page. It never touches performance.now(). ── */
const shift = (off) => {
  if (globalThis.__vzPin) { globalThis.__vzPin.off = off; return; }
  const R = Date; const pin = { off, real: () => R.now() };
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + pin.off); } static now() { return R.now() + pin.off; } static [Symbol.hasInstance](x) { return x instanceof R; } }
  globalThis.__vzPin = pin; globalThis.Date = D;
};
const pinNow = () => shift(PIN - (globalThis.__vzPin ? globalThis.__vzPin.real() : Date.now()));
/** For context.addInitScript(clockInit): the page's clock agrees with the server's. */
export const clockInit = { get content() { return `(${shift.toString()})(${globalThis.__vzPin ? globalThis.__vzPin.off : 0});`; } };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webm': 'video/webm', '.pdf': 'application/pdf' };
const isText = (type) => /^(text\/|application\/(json|javascript|manifest|xml)|image\/svg)/.test(type);
/* A one second blank clip (the black truck video is not in the pictures folder) and an empty page for a document's link. */
const CLIP = Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAH5EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEeTbuMU6uEHFO7a1OsggHj7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAxV0GNTGF2ZjYwLjE2LjEwMUSJiECPQAAAAAAAFlSua8GuAQAAAAAAADjXgQFzxYgqNeFU/8Czv5yBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhB3NZQDgibCBELqBFJqBAhJUw2f8c3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDFzc9ZjwItjxYgqNeFU/8Czv2fIoUWjh0VOQ09ERVJEh5RMYXZjNjAuMzEuMTAyIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDEuMDAwMDAwMDAwAB9DtnW/54EAo6OBAACAEAIAnQEqEAAUAABHCIWFiIWEiAICAAkR64D+/6tQgKOVgQH0ALEBAAEQEAAYABhYL/QACEAAHFO7a5G7j7OBALeK94EB8YIBn/CBAw==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

/* ── No way out: this process refuses every host but its own, and holds no real key. ── */
function shutTheDoors() {
  if (!globalThis.__vzNoNet) {
    const real = globalThis.fetch; globalThis.__vzNoNet = [];
    globalThis.fetch = async (u, o) => { const h = new URL(String(u?.url || u)).hostname; if (h === '127.0.0.1' || h === 'localhost') return real(u, o); globalThis.__vzNoNet.push(h); throw new Error(`portal-serve: no outside network (${h})`); };
  }
  for (const k of Object.keys(process.env)) if (/^(VERCEL|RESEND_|CALENDLY_|STRIPE_|MONGODB_|GMAIL_|VAPID_|CRON_SECRET|ADMIN_)/.test(k)) delete process.env[k];
  process.env.SESSION_SECRET = 'portal-serve-not-real'; process.env.VITE_CLOUDINARY_CLOUD_NAME = 'vzcloud';
  const pair = createECDH('prime256v1'); pair.generateKeys(); process.env.VAPID_PUBLIC_KEY = pair.getPublicKey('base64url', 'uncompressed'); // a throwaway public key, so Alerts can be walked; pushes are recorded
}
const notifyStub = (key) => `const put = (m) => { globalThis[${JSON.stringify(key)}].push(m); return { attempted: 1, delivered: 1, removed: 0, errors: [] }; };
export const PUSH_DELIVERY = {}; export const ownerSubs = async () => []; export const clientSubs = async () => [];
export async function sendPush(db, m) { return put({ to: 'rob', ...m }); } export async function sendClientPush(db, id, m) { return put({ to: String(id), ...m }); }
export async function sendEmail(m) { put({ to: 'email', ...m }); return { ok: true }; }\n`;

/* ── The temp copies, removed on close and on every kind of exit. ── */
const temps = new Set();
const sweep = () => { for (const t of temps) { try { fs.rmSync(t, { recursive: true, force: true }); } catch { /* gone already */ } } temps.clear(); };
let hooked = false;
const hookExit = () => { if (hooked) return; hooked = true; process.on('exit', sweep); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { sweep(); process.exit(130); }); };

/* vercel.json's rewrites as matchers: '/api/app/:action' to { r: 'app', a: <action> } on '/api/showcase'. */
const rewritesOf = (vercel) => (vercel.rewrites || []).filter(r => !(r.has || r.missing) && r.source.startsWith('/api/')).map(r => {
  const names = []; const re = new RegExp(`^${r.source.replace(/:([A-Za-z]+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}/?$`);
  return (p) => { const m = re.exec(p); if (!m) return null; let to = r.destination; names.forEach((n, i) => { to = to.replace(`:${n}`, encodeURIComponent(decodeURIComponent(m[i + 1]))); }); return new URL(to, 'http://x'); };
});

export async function startPortalServer({ dist = 'dist', api = 'api', port = 0, account = 'all', delayMs = 0, tour = true } = {}) {
  const DIST = path.resolve(dist); const API = path.resolve(api);
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(`portal-serve: no index.html in ${DIST}`);
  const names = account === 'all' ? Object.keys(ACCOUNTS) : [account];
  if (names.some(n => !ACCOUNTS[n])) throw new Error(`portal-serve: account is all, ${Object.keys(ACCOUNTS).join(', ')}, not "${account}"`);
  shutTheDoors(); hookExit(); pinNow();

  const tmpBase = path.join(REPO, '.tmp-verify'); fs.mkdirSync(tmpBase, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(tmpBase, 'serve-')); temps.add(tmp);
  const dst = path.join(tmp, 'api'); fs.cpSync(API, dst, { recursive: true });
  const pushKey = `__vzPushes_${path.basename(tmp)}`; globalThis[pushKey] = [];
  fs.copyFileSync(path.join(REPO, 'scripts', 'fake-mongo.js'), path.join(dst, '_lib', 'mongo.js'));
  fs.writeFileSync(path.join(dst, '_lib', 'notify.js'), notifyStub(pushKey));
  const load = (rel) => import(pathToFileURL(path.join(dst, rel)).href);
  const { _stores, _log } = await load('_lib/mongo.js');
  const vercelFile = [path.join(path.dirname(API), 'vercel.json'), path.join(REPO, 'vercel.json')].find(f => fs.existsSync(f));
  const vercel = JSON.parse(fs.readFileSync(vercelFile, 'utf8'));
  const rewrites = rewritesOf(vercel);
  const plain = (vercel.headers || []).filter(h => !(h.has || h.missing));
  const headersFor = (p) => plain.filter(h => new RegExp(`^${h.source}$`).test(p)).flatMap(h => h.headers).filter(h => h.key !== 'Strict-Transport-Security');

  let delays = []; let fails = []; let reqs = [];
  const zipped = new Map();
  const reply = (req, res, status, body, type, cache) => {
    let out = Buffer.isBuffer(body) ? body : Buffer.from(String(body ?? ''));
    if (type && !res.getHeader('Content-Type')) res.setHeader('Content-Type', type);
    if (cache && !res.getHeader('Cache-Control')) res.setHeader('Cache-Control', cache);
    if (out.length > 200 && !res.getHeader('Content-Encoding') && isText(String(res.getHeader('Content-Type') || '')) && /gzip/.test(req.headers['accept-encoding'] || '')) { const k = zipped.get(body) || gzipSync(out); if (Buffer.isBuffer(body)) zipped.set(body, k); out = k; res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); }
    res.statusCode = status; res.setHeader('Content-Length', out.length); res.end(req.method === 'HEAD' ? undefined : out);
  };

  /* A real function, called the way the platform calls it: the file at the path first, then the rewrites. */
  const fileOf = (p) => { const rel = decodeURIComponent(p).replace(/^\/api\/?/, ''); if (!/^[A-Za-z0-9/-]*$/.test(rel) || rel.split('/').some(x => x.startsWith('_'))) return ''; return [`${rel}.js`, `${rel}/index.js`].find(f => fs.existsSync(path.join(dst, f))) || ''; };
  async function callApi(req, res, url, entry) {
    let file = fileOf(url.pathname); let extra = null;
    if (!file) for (const rw of rewrites) { const to = rw(url.pathname); if (to) { file = fileOf(to.pathname); extra = to.searchParams; break; } }
    if (!file) return false;
    const chunks = []; try { for await (const c of req) chunks.push(c); } catch { return true; } // the page was left while it sent: nobody is waiting for an answer
    const raw = Buffer.concat(chunks).toString('utf8');
    req.query = { ...Object.fromEntries(url.searchParams), ...(extra ? Object.fromEntries(extra) : {}) };
    try { req.body = raw && /json/.test(req.headers['content-type'] || 'json') ? JSON.parse(raw) : raw || undefined; } catch { req.body = raw; }
    entry.action = String(req.body?.action || '');
    const set = res.setHeader.bind(res);
    res.setHeader = (k, v) => set(k, String(k).toLowerCase() === 'set-cookie' ? [].concat(v).map(c => String(c).replace(/;\s*Secure/i, '')) : v);
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (b) => { reply(req, res, res.statusCode, JSON.stringify(b), 'application/json; charset=utf-8', 'no-store'); return res; };
    res.send = (b) => { if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return res.json(b); reply(req, res, res.statusCode, b, 'text/html; charset=utf-8'); return res; };
    try { await (await load(file)).default(req, res); } catch (e) { console.error('[portal-serve]', req.method, url.pathname, e?.stack || e); if (!res.headersSent) res.status(500).json({ error: 'server error' }); }
    if (!res.writableEnded) res.end();
    return true;
  }
  const readFile = (f) => (fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null);
  const cached = new Map();
  function serveStatic(req, res, url) {
    let p; try { p = decodeURIComponent(url.pathname); } catch { p = '/'; }
    const pic = /^\/__(pics|files)\/([A-Za-z0-9._-]+)$/.exec(p);
    if (pic) {
      const body = pic[2] === 'p6.webm' ? CLIP : readFile(path.join(PICS, pic[2])) || (/\.pdf$/.test(pic[2]) ? PDF : pic[1] === 'files' ? readFile(path.join(PICS, 'logo.png')) : null);
      return body ? reply(req, res, 200, body, TYPES[path.extname(pic[2])] || 'application/octet-stream', 'public, max-age=3600') : reply(req, res, 404, 'not found', TYPES['.txt']);
    }
    const f = path.join(DIST, path.normalize(p)); const hit = f.startsWith(DIST + path.sep) && p !== '/index.html' ? cached.get(f) || readFile(f) : null;
    if (hit) { cached.set(f, hit); return reply(req, res, 200, hit, TYPES[path.extname(f)] || 'application/octet-stream', 'public, max-age=0'); }
    const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8').replace(/<head>/i, () => `<head><script>${clockInit.content}</script>`);
    return reply(req, res, 200, html, TYPES['.html'], 'no-cache');
  }

  const cookies = {}; const codes = {}; let adminCookie = '';
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'); const isApi = url.pathname.startsWith('/api/'); const full = url.pathname + url.search;
    const entry = { method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), url: full, api: isApi, action: '', status: 0, at: Date.now() };
    if (url.pathname === '/__signin') {
      const as = url.searchParams.get('as') || names[0]; const to = url.searchParams.get('to') || '';
      if (as !== 'rob' && !cookies[as]) return reply(req, res, 404, `Not an account here: ${names.join(', ')}, rob`, TYPES['.txt']);
      pinNow();
      res.setHeader('Set-Cookie', as === 'rob' ? `vz_admin=${adminCookie}; Path=/; HttpOnly; SameSite=Lax` : `vz_client=${cookies[as]}; Path=/; HttpOnly; SameSite=Lax`);
      res.setHeader('Location', /^\/(?!\/)[^\s\\]*$/.test(to) ? to : as === 'rob' ? '/admin' : '/app');
      return reply(req, res, 302, '', TYPES['.txt'], 'no-store');
    }
    reqs.push(entry); res.on('finish', () => { entry.status = res.statusCode; });
    for (const h of headersFor(url.pathname)) res.setHeader(h.key, h.value);
    const ms = (delays.find(d => d.re && d.re.test(full)) || (isApi && delays.find(d => !d.re)) || { ms: isApi ? delayMs : 0 }).ms;
    if (ms > 0) await new Promise(r => { setTimeout(r, ms); });
    const i = fails.findIndex(x => x.re.test(full));
    if (i >= 0) { const [{ status }] = fails.splice(i, 1); entry.status = status; if (!status) return req.socket.destroy(); return reply(req, res, status, JSON.stringify({ error: 'server error' }), TYPES['.json'], 'no-store'); }
    if (isApi && await callApi(req, res, url, entry)) return undefined;
    return serveStatic(req, res, url);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const leadsOf = (n) => _stores.call_leads.find(l => String(l._id) === ACCOUNTS[n].lead);
  const seed = () => { for (const k of Object.keys(_stores)) delete _stores[k]; Object.assign(_stores, accountStores({ base, names, tour })); for (const n of names) if (codes[n]) leadsOf(n).portal.code = structuredClone(codes[n]); };
  const forget = () => { _log.length = 0; globalThis[pushKey].length = 0; reqs = []; delays = []; fails = []; };
  /* Each account sets its code through the real door once; the code stays with the account across reset(), so its cookie does too. */
  seed();
  const signIn = clientSignIn({ load, stores: _stores });
  for (const n of names) { cookies[n] = (await signIn(ACCOUNTS[n].token)).replace(/^vz_client=/, ''); codes[n] = structuredClone(leadsOf(n).portal.code); if (!cookies[n]) throw new Error(`portal-serve: ${n} could not sign in through the code door`); }
  adminCookie = (await load('_lib/auth.js')).signSession();
  seed(); forget();

  const hash = () => createHash('sha256').update(JSON.stringify(Object.keys(_stores).sort().map(k => [k, _stores[k]]))).digest('hex');
  const writes = () => { const out = _log.filter(x => !['find', 'findOne', 'count'].includes(x.op)).map(x => JSON.parse(JSON.stringify({ collection: x.collection, op: x.op, filter: x.filter ?? null, update: x.update ?? null }))); out.hash = hash(); return out; };
  const cookieFor = (name = names[0]) => {
    const rob = name === 'rob'; if (!rob && !cookies[name]) throw new Error(`portal-serve: no account ${name} here`);
    const c = { name: rob ? 'vz_admin' : 'vz_client', value: rob ? adminCookie : cookies[name], url: base };
    Object.defineProperty(c, 'toString', { value: () => `${c.name}=${c.value}` });
    return c;
  };
  return {
    base, port: server.address().port, accounts: names, stores: _stores, cookieFor, writes, hash,
    pushes: () => [...globalThis[pushKey]], requests: () => [...reqs], refused: () => [...globalThis.__vzNoNet],
    reset: () => { seed(); forget(); pinNow(); },
    setDelay: (ms, re = null) => { delays = delays.filter(d => String(d.re) !== String(re)); if (ms > 0) delays.unshift({ ms, re }); },
    failNext: (re, status = 500) => { fails.push({ re, status }); },
    close: async () => { server.closeAllConnections?.(); await new Promise(r => { server.close(r); }); fs.rmSync(tmp, { recursive: true, force: true }); temps.delete(tmp); delete globalThis[pushKey]; },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const s = await startPortalServer({ dist: arg('dist', process.env.AUDIT_DIST || 'dist'), api: arg('api', process.env.AUDIT_API || 'api'), port: Number(arg('port', 0)), account: arg('account', 'all'), delayMs: Number(arg('delay', 0)), tour: !process.argv.includes('--first-timer') });
  console.log(`portal-serve ${s.base}  (sample data, Mon, Dec 28, 2026, 5:30 PM New York, nothing is sent)`);
  for (const n of [...s.accounts, 'rob']) console.log(`ready ${n.padEnd(10)} ${s.base}/__signin?as=${n}`);
}
