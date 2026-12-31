/* One wrapper for the dispatched api/ routes (Prompt 15, trimmed in the auth
 * rebuild).
 *
 *   route(handler, { methods: ['GET', 'PATCH'], admin: true, maxBody: 512 * 1024 })
 *
 * In order: the method allow list (405 with Allow), the body size cap (413,
 * from Content-Length; Vercel itself refuses anything over 4.5MB), the admin
 * guard (401, requireAdmin in auth.js: a valid signed cookie, nothing else),
 * then the handler inside one try/catch. A thrown error answers
 * { error: 'server error' } with the stack logged server side only.
 *
 * admin: false for the public routes (submissions, push-key) and for the
 * routes that verify their own secret (the Stripe webhook, both crons). The
 * three auth endpoints (api/admin/login.js, logout.js, session.js) are plain
 * handlers with their own method check and do not use this wrapper.
 *
 * role (Billy's Call Room): 'admin' (the default), 'caller' (requireCaller:
 * the vz_caller cookie at the stored version) or 'public' (what admin: false
 * means). The guard is chosen here, never skipped: a caller route never
 * accepts the admin cookie and an admin route never accepts the caller's,
 * and a role this wrapper does not know is treated as admin.
 */
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { requireAdmin, requireCaller } from './auth.js';

export function route(handler, { methods = ['GET'], admin = true, role = admin ? 'admin' : 'public', maxBody = 512 * 1024 } = {}) {
  const allow = methods.join(', ');
  return async function wrapped(req, res) {
    try {
      if (!methods.includes(req.method)) { res.setHeader('Allow', allow); return res.status(405).json({ error: 'method not allowed' }); }
      const len = Number(req.headers['content-length'] || 0);
      if (len > maxBody) return res.status(413).json({ error: 'request too large' });
      if (role === 'caller') { if (!(await requireCaller(req, res))) return undefined; }
      else if (role !== 'public' && !requireAdmin(req, res)) return undefined;
      return await handler(req, res);
    } catch (err) {
      console.error(`[api] ${req.method} ${req.url}`, err?.stack || err);
      if (!res.headersSent) return res.status(500).json({ error: 'server error' });
      return undefined;
    }
  };
}

const zip = promisify(gzip);
/** Whether the caller takes gzip: named in Accept-Encoding and not turned off with q=0. */
export const takesGzip = (req) => String(req.headers?.['accept-encoding'] || '').split(',').some(part => {
  const [name, ...rest] = part.trim().toLowerCase().split(';').map(s => s.trim());
  return name === 'gzip' && !rest.some(r => /^q=0(\.0*)?$/.test(r));
});
/** A long JSON answer, gzipped when the caller takes it: Vercel refuses a function's answer over 4.5MB, and what it counts is what is sent.
 *  The JSON is the same either way. Answers the bytes sent, for a log line that says a size and never what is in it. */
export async function sendJson(req, res, status, body) {
  res.setHeader('Vary', 'Accept-Encoding');
  if (!takesGzip(req)) { res.status(status).json(body); return 0; }
  const out = await zip(JSON.stringify(body));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Encoding', 'gzip');
  res.status(status).send(out);
  return out.length;
}

/** Client IP behind Vercel: the first X-Forwarded-For entry, else the socket. */
export const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
