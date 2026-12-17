import { lazy, Suspense } from 'react';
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
const PREVIEW = /\/preview\/(portal|planner|forms)\/([A-Za-z0-9_-]{1,64})(\/b\/[A-Za-z0-9_-]{1,64})?(\/(?:project|money|files|you|t\/[A-Za-z0-9_-]{1,32}|forms\/[A-Za-z0-9_-]{1,64}))?\/?$/;

export default function ClientPreview() {
  const { pathname } = useLocation();
  useHead({ title: 'Preview | Visualize.', description: 'A read only preview of a client panel.', noindex: true });
  const m = PREVIEW.exec(pathname);
  const [, view, id, bizPart = '', sub = ''] = m || [];
  /* The portal builder: /b/:biz previews one business on the account (?biz=), with the Main portal at the preview's root. */
  const biz = bizPart ? bizPart.slice(3) : '';
  const trimmed = pathname.replace(/\/$/, '');
  const base = sub ? trimmed.slice(0, trimmed.length - sub.length) : trimmed;
  const root = bizPart ? base.slice(0, base.length - bizPart.length) : base;
  const api = `/api/admin/client-app?view=${view}&id=${encodeURIComponent(id || '')}${biz ? `&biz=${encodeURIComponent(biz)}` : ''}`;
  const toCrm = () => window.location.assign(ADMIN_HOME);
  /* The portal app draws its own landmarks, its own note and its four tabs under this preview path (portal revamp). */
  /* Custom forms: the form as the client sees it (GET /api/admin/forms?a=preview), no write control. */
  if (view === 'forms') return <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}><FormPreview api={`/api/admin/forms?a=preview&id=${encodeURIComponent(id || '')}`} readOnly /></Suspense>;
  if (view === 'portal') return <Suspense fallback={<LogoSpinner layout="page" className="client-boot" />}><PortalApp key={api} api={api} base={base} root={root} hasMain={!!biz} readOnly onSignIn={toCrm} /></Suspense>;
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
