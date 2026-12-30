/* Which files a page of Rob's blocks draws from, so All businesses and a page with none of them wait for none of them: his cards of
 * the Project, Money and Files pages, a form on the page, their list of tasks, a project's stages, and the icons his cards are drawn with. PortalApp loads them before it draws the page
 * (its PIECES) and hands them to blocks.jsx. */
export const CARD_PAGE = { progress: 'project', revisions: 'project', site_changes: 'project', pay: 'money', invoices: 'money', plan: 'money', retainer: 'money', files: 'files', brand_kit: 'files', documents: 'files' };
export const piecesOf = (blocks) => [...new Set((blocks || []).flatMap(b => (b?.type === 'card' ? [CARD_PAGE[b.ref], 'icons'] : [{ form: 'form', projects: 'stages', tasks: 'tasks' }[b?.type]])).filter(Boolean))];
