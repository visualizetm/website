import { lazy, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { LogoSpinner } from '../ui';
import { COPY } from '../shared/copy';
import { ADMIN_HOME } from '../lib/adminPaths';
import { useHead } from '../marketing/useHead';

/* Rob's read only preview of a client's panel (client app job), on the admin host at /preview/portal/:id and
 * /preview/planner/:id (/admin/preview/... on localhost). The same screens draw the exact answer the client's door gives
 * (GET /api/admin/client-app, behind the admin cookie), with no write control; no client cookie is ever made for Rob.
 * Opened in its own tab from the CRM, so it has no Back of its own. */
const PortalApp = lazy(() => import('./portal/PortalApp'));
const Planner = lazy(() => import('../pages/Planner'));
const FormPreview = lazy(() => import('./forms/FormScreen'));
const PreviewFrame = lazy(() => import('./PreviewFrame'));
const PREVIEW = /\/preview\/(portal|planner|forms)\/([A-Za-z0-9_-]{1,64})(\/b\/[A-Za-z0-9_-]{1,64})?(\/(?:project|money|files|you|tasks|t\/[A-Za-z0-9_-]{1,32}|forms\/[A-Za-z0-9_-]{1,64}))?\/?$/;

/* Preview exact job (docs/PREVIEW-EXACT-DECISIONS.md): /preview/portal/:id is Rob's frame page (PreviewFrame.jsx), and the same path
 * with ?bare=1 is only her app, which the frame's iframe loads. Her app navigates by its own paths and drops the query, so a
 * document that opened bare stays bare (BARE_DOC, read once when this chunk loads in that document), and a framed document is
 * always bare, so a frame never draws a frame inside itself (the portal builder's preview iframe included). */
const inFrame = () => { try { return typeof window !== 'undefined' && window.self !== window.top; } catch { return true; } };
const bareIn = (search) => { try { return new URLSearchParams(search || '').get('bare') === '1'; } catch { return false; } };
const BARE_DOC = typeof window !== 'undefined' && bareIn(window.location.search);

/** The bare route: her app alone, and where she is told to the frame page around it (same origin only). */
function BarePortal({ pathname, ...props }) {
  useEffect(() => {
    if (!inFrame()) return;
    try { window.parent.postMessage({ type: 'vz-preview-path', path: pathname }, window.location.origin); } catch { /* the frame follows on load instead */ }
  }, [pathname]);
  /* Preview frame fix: once, on mount, tell the frame page the app is up, so its eight second fallback stays away. */
  useEffect(() => {
    if (!inFrame()) return;
    try { window.parent.postMessage({ type: 'preview-ready' }, window.location.origin); } catch { /* the frame shows its fallback */ }
  }, []);
  return <PortalApp {...props} />;
}

export default function ClientPreview() {
  const { pathname, search } = useLocation();
  useHead({ title: 'Preview | Visualize.', description: 'A read only preview of a client panel.', noindex: true });
  const m = PREVIEW.exec(pathname);
  const [, view, id, bizPart = '', sub = ''] = m || [];
  /* The portal builder: /b/:biz previews one business on the account (?biz=), with the Main portal at the preview's root. */
  const biz = bizPart ? bizPart.slice(3) : '';
  const trimmed = pathname.replace(/\/$/, '');
  const base = sub ? trimmed.slice(0, trimmed.length - sub.length) : trimmed;
  const root = bizPart ? base.slice(0, base.length - bizPart.length) : base;
  const api = `/api/admin/client-app?view=${view}&id=${encodeURIComponent(id || '')}${biz ? `&biz=${encodeURIComponent(biz)}` : ''}`;
  /* Signed out of the CRM: to the CRM, the whole tab when the app is inside the frame. */
  const toCrm = () => { try { (inFrame() ? window.top : window).location.assign(ADMIN_HOME); } catch { window.location.assign(ADMIN_HOME); } };
  /* The portal app draws its own landmarks, its own note and its four tabs under this preview path (portal revamp). */
  /* Custom forms: the form as the client sees it (GET /api/admin/forms?a=preview), no write control. */
  if (view === 'forms') return <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}><FormPreview api={`/api/admin/forms?a=preview&id=${encodeURIComponent(id || '')}`} readOnly /></Suspense>;
  if (view === 'portal' && (BARE_DOC || bareIn(search) || inFrame())) return <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}><BarePortal key={api} pathname={pathname} api={api} base={base} root={root} hasMain={!!biz} readOnly onSignIn={toCrm} /></Suspense>;
  /* The frame page: the bar and her app in an iframe at the device's size. An old link's /b/:biz and tab open on Phone. */
  if (view === 'portal') {
    const prefix = pathname.slice(0, pathname.indexOf('/preview/'));
    return <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}><PreviewFrame id={id} prefix={prefix} pathBiz={biz} pathTab={sub} search={search} /></Suspense>;
  }
  return (
    <>
      <header className="ca-preview-note"><p className="ca-preview-line" role="note">{COPY.clientApp.preview.note}</p></header>
      <main className="page-shell">
        <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}>
          <Planner api={api} readOnly onSignIn={toCrm} />
        </Suspense>
      </main>
      <style>{previewStyles}</style>
    </>
  );
}
const previewStyles = `
  .ca-preview-note { position: sticky; top: 0; z-index: 50; margin: 0; padding: var(--space-2) var(--space-3); text-align: center; font-size: 0.875rem; background: var(--bg-card); color: var(--text); border-bottom: 1px solid var(--border-light); }
  .ca-preview-line { margin: 0; }
`;
