/* Same-origin admin API helpers.
 *
 * apiFetch: fetch + JSON with a uniform { ok, status, data } result so call
 * sites never repeat the headers/JSON/ok dance. Auth is the signed vz_admin
 * cookie alone (auth rebuild): no request header is required.
 *
 * patchWithRollback: the optimistic PATCH pattern every admin screen uses:
 * apply locally first, send, and undo on failure. `apply` returns the undo
 * function (or nothing); `onError` gets the failure so the screen can show
 * its own loud toast. Returns true on success.
 */

/** True when the browser says there is no network. Writes are refused up front so nothing half applies. */
export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const emit = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* no window */ } };

const warmStore = new Map();
/** Start a GET now and hand it to the first apiFetch for the same URL (see src/shared/warm.js). */
export function warm(urls) { for (const url of urls) if (!warmStore.has(url)) warmStore.set(url, apiFetch(url, { silent: true })); }

export async function apiFetch(url, { method = 'GET', body, headers, silent = false, fresh = false, keepalive = false } = {}) {
  if (method === 'GET' && !fresh && warmStore.has(url)) { const p = warmStore.get(url); warmStore.delete(url); return p; }
  if (method !== 'GET' && isOffline()) {
    // Prompt 14: offline writes are blocked, not queued (see reports/PROMPT-14-REPORT.md section 10).
    emit('vz:offline-write', { url, method });
    return { ok: false, status: 0, data: null, offline: true };
  }
  try {
    const res = await fetch(url, {
      method,
      // fresh (CRM revamp, step 7): the refetch after a send skips every cache; the service worker sees the header and neither serves nor stores it.
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(fresh ? { 'x-vz-fresh': '1' } : {}), ...(headers || {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...(fresh ? { cache: 'no-store' } : {}),
      // keepalive (forms link fix): a stamp sent from a tap that hands the phone to Messages finishes even when the app is put away.
      ...(keepalive ? { keepalive: true } : {}),
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty or non-JSON body */ }
    // A server error (not a 4xx the screen expects, like 401 or 404) is worth a log entry.
    if (!silent && res.status >= 500) emit('vz:api-failed', { url, method, status: res.status, error: data?.error });
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    if (!silent) emit('vz:api-failed', { url, method, status: 0, error: err?.message });
    return { ok: false, status: 0, data: null, error: err };
  }
}

export async function patchWithRollback({ url, id, set, apply, onError }) {
  const undo = apply?.();
  const r = await apiFetch(url, { method: 'PATCH', body: { id, set } });
  if (!r.ok) {
    if (typeof undo === 'function') undo();
    onError?.(r);
    return false;
  }
  return true;
}
