import { useCallback, useEffect, useState } from 'react';
import { Card, Stack, Row, Button, Pill, IconTile, ErrorState, SkeletonBlock, SkeletonText, useToast } from '../../ui';
import { apiFetch } from '../../shared/api';
import { COPY } from '../../shared/copy';

/* Settings, Emails: Google Calendar (the Google Calendar job), beside Draft into Gmail and in its style. The status line says what
 * the server says (Not connected, Connected as, Needs reconnect, Calendar API is not switched on, Google's refusal by code); Connect
 * goes to Google's consent screen and comes back here; Disconnect deletes the stored token only; Check connection reads the next
 * seven days and says how many events it found, writing nothing. The token never reaches this page. */
const TONE = { connected: 'booked', reconnect: 'danger', 'api-off': 'new', scope: 'new', 'not-connected': 'neutral', 'not-configured': 'neutral' };
const LABEL = { connected: 'Connected', reconnect: 'Needs reconnect', 'api-off': 'Calendar API is not switched on', scope: 'Google refused', 'not-connected': 'Not connected', 'not-configured': 'Not set up' };

export default function GcalPanel() {
  const toast = useToast();
  const C = COPY.gcal;
  const [st, setSt] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState('');
  const [checked, setChecked] = useState('');
  const load = useCallback(async () => {
    const r = await apiFetch('/api/admin/email/gcal');
    if (!r.ok) { setError(true); return; }
    setError(false); setSt(r.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  /* Back from Google: ?gcal=connected, or failed with Google's reason. */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('gcal'); if (!v) return;
    if (v === 'connected') toast.success(C.connected); else toast.error(q.get('reason') ? `${C.failed} (${q.get('reason').slice(0, 60)})` : C.failed);
    try { const u = new URL(window.location.href); u.searchParams.delete('gcal'); u.searchParams.delete('reason'); window.history.replaceState(window.history.state, '', u.pathname + u.search); } catch { /* the query just stays */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const post = async (action) => {
    setBusy(action);
    const r = await apiFetch('/api/admin/email/gcal', { method: 'POST', body: { action } });
    setBusy('');
    return r;
  };
  const connect = async () => { const r = await post('connect'); if (r.ok && r.data?.url) { window.location.href = r.data.url; return; } toast.error(r.data?.error || C.startFailed); };
  const disconnect = async () => { const r = await post('disconnect'); if (r.ok) { setSt(r.data); setChecked(''); toast.success(C.disconnected); } else toast.error(COPY.error.save); };
  const check = async () => {
    const r = await post('check');
    if (!r.ok) { toast.error(C.checkFailed); return; }
    setSt(s => ({ ...(s || {}), ...r.data }));
    setChecked(r.data?.ok ? C.checkLine(r.data.count) : '');
  };

  if (error && !st) return <Card className="st-card"><ErrorState title={C.errorTitle} description={C.errorBody} onRetry={load} /></Card>;
  if (!st) return <Card className="st-card st-integration" aria-busy="true" data-card="gcal" style={{ minHeight: 120 }}><SkeletonBlock width={160} height={12} /><SkeletonText lines={2} /></Card>;
  const state = st.state || 'not-connected';
  const connected = !!st.connected;
  return (
    <Card className="st-card st-integration gc" data-card="gcal" data-gcal-state={state}>
      <Row gap={3} align="start"><IconTile icon="Calendar" tone={state === 'connected' ? 'booked' : 'neutral'} size="md" /><Stack gap={1} style={{ flex: 1, minWidth: 0 }}>
        <Row gap={2} align="center" wrap><p className="pb-card-h" style={{ margin: 0 }}>{C.title}</p><Pill tone={TONE[state] || 'neutral'} label={state === 'connected' && st.email ? `${LABEL.connected} as ${st.email}` : LABEL[state] || LABEL['not-connected']} size="sm" icon={state === 'connected' ? 'CheckCircle' : false} className="gc-status" /></Row>
        <p className="dt-muted gc-line" role="status">{st.line}</p>
        {(state === 'scope' || state === 'reconnect' || state === 'connected') && <p className="dt-muted gc-testing">{st.testingNote}</p>}
        {checked && <p className="gc-checked" role="status">{checked}</p>}
        <Row gap={2} wrap>
          {!connected || state === 'reconnect' || state === 'scope'
            ? <Button size="md" icon="Link01" loading={busy === 'connect'} onClick={connect} disabled={!st.configured} className="gc-connect">{C.connect}</Button> : null}
          {connected && <Button variant="secondary" size="md" icon="RefreshCw01" loading={busy === 'check'} onClick={check} className="gc-check">{C.check}</Button>}
          {connected && <Button variant="ghost" size="md" icon="XClose" loading={busy === 'disconnect'} onClick={disconnect} className="gc-disconnect">{C.disconnect}</Button>}
        </Row>
      </Stack></Row>
      <style>{`.gc-checked { margin: 0; font-size: var(--v-text-sm); color: var(--v-status-booked-text); }`}</style>
    </Card>
  );
}
