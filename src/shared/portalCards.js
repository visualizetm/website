/* The few small maps a client's app needs to draw a portal that was already resolved for it: which page a card lives on, which glyph a
 * page draws and which stock tip a block shows. Mirrored byte for byte in api/_lib/portalCards.js; scripts/portal-blocks-test.mjs
 * asserts it. In a file of its own, with no imports, so the app does not carry the registry, the block schema, the invoices and the
 * price list for them (docs/PORTAL-NEXT-PLAN-OPENING.md); portalBlocks.js reads them from here and hands the same names on. */

/** The Untitled UI glyph each tab icon draws. */
export const TAB_ICON_GLYPH = { home: 'Home02', tasks: 'CheckSquare', money: 'CurrencyDollar', files: 'Folder', calls: 'PhoneCall01', project: 'Briefcase01', star: 'Star01' };

/** Rob's layout as the app's pages: the first at the root, the rest at /t/:id. */
export const layoutTabs = (layout) => (layout?.tabs || []).map((t, i) => ({ id: t.id, label: t.name, icon: TAB_ICON_GLYPH[t.icon] || 'Home02', path: i === 0 ? '/' : `/t/${t.id}` }));

/* Where each module's card lives in the four tab app (portal revamp): Home if it asks the client to act, Project if it is about
 * the work, Money if it carries an amount, Files if it is a file, else You. contact is not a screen's card: it feeds the Message
 * Rob sheet. src/lib/portalApp.js reads this same map. */
export const CARD_TAB = {
  home: 'home', needs_you: 'home', planner: 'home', meetings: 'home', book: 'home',
  approvals: 'project', progress: 'project', revisions: 'project', concepts: 'project', site_changes: 'project',
  pay: 'money', plan: 'money', invoices: 'money', retainer: 'money',
  files: 'files', brand_kit: 'files', documents: 'files',
  review: 'you', referral: 'you', reorder: 'you', notifications: 'you', their_reviews: 'you', showcase: 'you',
  contact: 'sheet',
};

/* Tips (inline forms job): which stock tip a block draws when Rob wrote none, or '' for none. A form that is an ask (kind 'ask',
   when the caller knows it) reads the ask's tip; the Testimonials team card's tip ('team') is drawn by that card itself. */
export const CARD_TIP = { meetings: 'call', book: 'call', pay: 'pay', invoices: 'pay', plan: 'pay', files: 'files', progress: 'steps' };
export function tipKeyOf(b, { ask = false } = {}) {
  if (!b) return '';
  if (b.type === 'form') return ask ? 'ask' : 'form';
  if (b.type === 'tasks') return 'tasks';
  if (b.type === 'steps' || b.type === 'projects') return 'steps';
  if (b.type === 'card') return CARD_TIP[b.ref] || '';
  return '';
}
