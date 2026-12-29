/* Which files a page of Rob's blocks draws from, so All businesses and a page with none of them wait for none of them: his cards of
 * the Project, Money and Files pages, a form on the page, and a project's stages. PortalApp loads them before it draws the page
 * (its PIECES) and hands them to blocks.jsx. */
export const CARD_PAGE = { progress: 'project', revisions: 'project', site_changes: 'project', pay: 'money', invoices: 'money', plan: 'money', retainer: 'money', files: 'files', brand_kit: 'files', documents: 'files' };
export const piecesOf = (blocks) => [...new Set((blocks || []).map(b => (b?.type === 'card' ? CARD_PAGE[b.ref] : { form: 'form', projects: 'stages' }[b?.type])).filter(Boolean))];
