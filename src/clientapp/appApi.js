/* The client app's code door (api/_routes/app-public.js through the /api/app/:action rewrite). Every call answers
 * { ok, status, data }: status 0 is no connection. The code goes in a POST body, never a URL. */
import { readOnce } from './open';

const go = async (url, init) => {
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...init });
    let data = {}; try { data = await r.json(); } catch { data = {}; }
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: {} }; }
};
const post = (a, body) => go(`/api/app/${a}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
export const appApi = {
  me: () => readOnce('/api/app/me'), // the first one was asked for by the page itself (index.html)
  token: (token) => go(`/api/app/token?token=${encodeURIComponent(token)}`),
  set: (token, code, again) => post('set', { token, code, again }),
  signIn: (body) => post('signin', body),
  signOut: () => post('signout'),
  /* A form shared by link (portal fixes, M4): no session; the PIN goes in a POST body, never a URL. */
  shareOpen: (token) => go(`/api/app/share_open?token=${encodeURIComponent(token)}`),
  sharePin: (token, pin) => post('share_pin', { token, pin }),
  shareSubmit: (token, senderName, answers) => post('share_submit', { token, senderName, answers }),
};

/* The phone or email a client signed in with is kept on this device so the next sign in asks only for the four digits.
 * The identifier only, never the code. */
const ID_KEY = 'vz_app_id';
const HOME_KEY = 'vz_app_a2hs';
const read = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };
export const rememberedId = () => read(ID_KEY).slice(0, 200);
export const rememberId = (v) => write(ID_KEY, String(v || '').trim().slice(0, 200));
export const homeCardSeen = () => read(HOME_KEY) === 'seen';
export const markHomeCardSeen = () => write(HOME_KEY, 'seen');
