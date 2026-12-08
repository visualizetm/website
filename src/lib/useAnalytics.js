import { useEffect, useState } from 'react';
import { apiFetch } from '../shared/api';

/* The analytics read (/api/admin/analytics?range=), shared by the Analytics page and Home's one money line. The payload is small and
 * cached here for a minute per range, so opening Home and then Analytics on the same range is one request. */
const CACHE_MS = 60e3;
const cache = new Map(); // range -> { at, data }

export default function useAnalytics(range) {
  const [state, setState] = useState(() => { const c = cache.get(range); return c && Date.now() - c.at < CACHE_MS ? { data: c.data, loading: false, error: false } : { data: c?.data || null, loading: true, error: false }; });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const c = cache.get(range);
    if (c && Date.now() - c.at < CACHE_MS && n === 0) { setState({ data: c.data, loading: false, error: false }); return undefined; }
    setState(s => ({ ...s, loading: true, error: false }));
    apiFetch(`/api/admin/analytics?range=${range}`, { fresh: n > 0 }).then(r => {
      if (!live) return;
      if (r.ok && r.data?.kpis) { cache.set(range, { at: Date.now(), data: r.data }); setState({ data: r.data, loading: false, error: false }); } else setState(s => ({ ...s, loading: false, error: true }));
    });
    return () => { live = false; };
  }, [range, n]);
  return { ...state, retry: () => setN(x => x + 1) };
}
