/* The computer revamp's sample data (desktop job): a book of clients that shows every state the Clients page, Home, Today and the
 * work pages can be in, all made up. Laid over mockRoutes (audit-fixtures.mjs): it answers call-leads, projects and posts and keeps
 * what a page writes, so an Undo or a filter reads back what was saved.
 *
 *   await mockRoutes(page, { session: true }); const db = await deskRoutes(page);
 *   db.writes    [{ url, method, body }] every write a page made, in order
 *   db.leads     the leads as they stand now (deskLeads() is a fresh copy)
 *
 * The clients: four who pay every month (one with no amount yet, two whose social Rob runs, one with no next step), four with a job
 * open (one owes and is late, one with no next step and a very long name), four with nothing open (talked 12 days ago, quiet about
 * 45 days, quiet about 4 months, never logged). Then two deals, one that has sat, and three leads in triage. */
const DAY = 864e5;
const ago = (d, h = 0) => new Date(Date.now() - d * DAY - h * 36e5).toISOString();
const ahead = (d) => new Date(Date.now() + d * DAY).toISOString();
const day = (iso) => iso.slice(0, 10);
export const DESK_CLOUD = 'https://res.cloudinary.com/demo/image/upload/';
const logo = (name) => ({ logoUrl: `${DESK_CLOUD}v1/desk-${name}.png` });
const step = (label, inDays) => ({ nextAction: { label, dueAt: ahead(inDays), auto: false, kind: 'custom', taskId: '', doneAt: '', updatedAt: ago(1) } });
const base = (id, business, since, extra) => ({ _id: id, business, stage: 'client', callStatus: 'booked', clientStatus: 'active', phone: '3025550100', email: `${id.toLowerCase()}@example.com`, askFor: 'Dana Reed', location: 'Wilmington DE', industry: 'Services', package: 'brand-starter', createdAt: ago(since + 20), updatedAt: ago(1), clientSince: ago(since), showcase: {}, brand: {}, checklists: [], ...extra });
const monthly = (planId, amount) => ({ retainer: { projectId: '', planId, amount, status: 'active', startedAt: ago(70), billDay: 15, nextBillAt: ahead(12), cancelAt: '' } });

const deal = (packageId, done) => ({ packageId, addonIds: [], plan: null, invoices: [], contractLink: '', metAt: '', stalledSince: '',
  checkpoints: Object.fromEntries(['concepts', 'introSent', 'callDone', 'onboardingSent', 'formReceived', 'contractSent', 'contractAgreed', 'invoiceSent', 'paid'].map(k => [k, done[k] ? { at: ago(done[k]), by: 'rob' } : null])) });

export const deskLeads = () => [
  base('D1', 'Northline Tree Care', 210, { ...monthly('site-social-ads', 600), runsSocial: true, showcase: logo('wide'), callLog: [{ at: ago(4), outcome: 'talked', by: 'rob' }], ...step('Send the January posts', 2) }),
  base('D2', 'Copper Kettle Cafe', 160, { ...monthly('site-social', 300), runsSocial: true, showcase: logo('badge'), contactLog: [{ type: 'text', at: ago(9), note: '' }], ...step('Film two short videos', 5) }),
  base('D3', 'Bright Harbor Dental', 95, { ...monthly('site-care', 0), showcase: logo('tall'), contactLog: [{ type: 'email', at: ago(15), note: '' }], ...step('Update the hours on the site', 1) }),
  base('D4', 'Pine and Pearl Weddings', 330, { ...monthly('site-care', 100), showcase: logo('mark'), callLog: [{ at: ago(41), outcome: 'talked', by: 'rob' }] }),
  base('D5', 'Riverbend Auto Detailing', 40, { showcase: logo('mark'), callLog: [{ at: ago(3), outcome: 'talked', by: 'rob' }], ...step('Send the first design', 0) }),
  base('D6', 'The Greater Brandywine Valley Landscaping and Snow Removal Company', 28, { showcase: logo('wide'), contactLog: [{ type: 'meeting', at: ago(8), note: '' }] }),
  base('D7', 'Oak Street Barbers', 60, { showcase: logo('badge'), callLog: [{ at: ago(20), outcome: 'talked', by: 'rob' }], ...step('Get the logo approved', 3) }),
  base('D8', 'Sunroom Yoga', 18, { ...step('Collect the photos', 6), contactLog: [{ type: 'text', at: ago(2), note: '' }] }),
  base('D9', 'Millcreek Movers', 260, { clientStatus: 'delivered', showcase: logo('tall'), contactLog: [{ type: 'text', at: ago(12), note: '' }] }),
  base('D10', 'Lantern Bookshop', 300, { clientStatus: 'delivered', showcase: logo('badge'), callLog: [{ at: ago(45), outcome: 'talked', by: 'rob' }] }),
  base('D11', 'First Avenue Tailors', 400, { clientStatus: 'delivered', showcase: logo('wide'), contactLog: [{ type: 'email', at: ago(124), note: '' }] }),
  base('D12', 'Quiet Pond Kennels', 420, { clientStatus: 'delivered' }),
  { ...base('D20', 'Marlowe Family Bakery and Coffee House', 0, { stage: 'deal', clientStatus: '', clientSince: '', package: 'launch-plan', showcase: logo('badge') }), bookedAt: ago(42), meeting: { date: day(ago(40)), time: '10:00', type: 'Call' }, deal: deal('launch-plan', { concepts: 41, introSent: 41, callDone: 40, onboardingSent: 38 }) },
  { ...base('D21', 'Tidewater Roofing', 0, { stage: 'deal', clientStatus: '', clientSince: '', package: 'web-essentials' }), bookedAt: ago(6), meeting: { date: day(ago(4)), time: '14:00', type: 'Call' }, deal: deal('web-essentials', { concepts: 5, introSent: 5, callDone: 4 }) },
  ...[['D30', 'Cedar Lane Veterinary Hospital and Boarding', 82, 'Newark DE'], ['D31', 'Pike Creek Upholstery', 55, 'Pike Creek DE'], ['D32', 'Hollow Tree Pottery Studio', 20, 'Hockessin DE']].map(([_id, business, score, location], i) => ({ _id, business, stage: 'triage', callStatus: 'not-called', phone: `302555014${i}`, email: '', askFor: '', location, industry: 'Local shop', score, source: 'scraper', notes: 'Found on the map with no website.', createdAt: ago(i + 1), updatedAt: ago(i + 1) })),
];

const WEB = ['kickoff', 'design', 'revisions', 'build', 'delivery', 'delivered'];
const project = (id, leadId, name, kind, stage, extra = {}) => ({ _id: id, leadId, name, kind, packageId: kind === 'brand' ? 'brand-starter' : 'web-essentials', stage, stages: kind === 'brand' ? WEB.filter(x => x !== 'build') : WEB, total: 1200, plan: null, links: { drive: '' }, deliverables: [], checklists: [], monthly: [],
  revisions: { max: 2, used: 0, log: [] }, delivery: { driveShared: false, emailSent: false, pitchSent: false, reviewLinkSent: false, followUpLeadCallbackAt: '' }, invoices: [], archived: false, createdAt: ago(30), updatedAt: ago(1), stageAt: ago(9), ...extra });
const bill = (id, amount, dueIn, paid = false) => ({ id, label: paid ? 'Deposit' : 'Second half', amount, dueAt: day(ahead(dueIn)), status: paid ? 'paid' : 'sent', sentAt: ago(12), note: '', ledgerId: '', ...(paid ? { paidAt: ago(-dueIn) } : {}) });
export const deskProjects = () => [
  project('DP5', 'D5', 'Website', 'web', 'build', { invoices: [bill('i1', 600, -14, true), bill('i2', 600, -6)] }),
  project('DP6', 'D6', 'Logo and website for the winter season', 'combined', 'design', { invoices: [bill('i3', 800, -20, true), bill('i4', 800, 12)] }),
  project('DP7', 'D7', 'New logo', 'brand', 'revisions', { total: 350, invoices: [bill('i5', 350, -9, true)] }),
  project('DP8', 'D8', 'Website', 'web', 'kickoff', { total: 1000, invoices: [bill('i6', 500, -3, true), bill('i7', 500, 20)] }),
  project('DP9', 'D9', 'Truck graphics', 'brand', 'delivered', { total: 350, deliveredAt: ago(80), invoices: [bill('i8', 350, -90, true)] }),
  project('DP10', 'D10', 'Website', 'web', 'delivered', { deliveredAt: ago(120), invoices: [bill('i9', 1200, -120, true)] }),
  project('DP11', 'D11', 'Logo', 'brand', 'delivered', { total: 350, deliveredAt: ago(200), invoices: [bill('i10', 350, -210, true)] }),
];

const post = (id, leadId, status, inDays, art) => ({ _id: id, leadId, kind: 'post', format: 'portrait', status, month: day(ahead(inDays)).slice(0, 7), date: day(ahead(inDays)), time: '09:00', platform: 'instagram', platforms: ['instagram'], caption: 'Winter hours start Monday.', hashtags: '', note: '', clientNote: '', order: 0, archived: false, imageUrl: `${DESK_CLOUD}v1/desk-post-${art}.png`, createdAt: ago(5), updatedAt: ago(1), ...(status === 'review' ? { reviewAt: ago(2) } : {}), ...(status === 'approved' ? { decidedAt: ago(6), approvedAt: ago(6) } : {}) });
export const deskPosts = () => [
  ...[1, 2, 3].map(n => post(`DW${n}`, 'D1', 'review', n + 1, n)), ...[4, 5].map(n => post(`DW${n}`, 'D1', 'approved', n + 3, n)),
  post('DW6', 'D2', 'review', 4, 6), ...[7, 8, 1, 2].map((n, i) => post(`DX${i}`, 'D2', 'approved', i + 6, n)),
];

/* The drawings Cloudinary would send, answered here: four shapes of logo (each file has empty space round it until it is asked for
   trimmed) and eight flat pictures for the posts. */
const LOGOS = {
  wide: [1200, 300, '<text x="600" y="220" font-family="Inter, sans-serif" font-weight="800" font-size="210" fill="#e8e2d6" text-anchor="middle" textLength="1180" lengthAdjust="spacingAndGlyphs">NORTHLINE</text>'],
  badge: [500, 500, '<circle cx="250" cy="250" r="248" fill="#e8e2d6"/><circle cx="250" cy="250" r="205" fill="none" stroke="#1f4d3a" stroke-width="12"/><path d="M250 120 L370 330 H130 Z" fill="#1f4d3a"/>'],
  tall: [320, 640, '<path d="M160 0 L320 220 H215 V640 H105 V220 H0 Z" fill="#7fb2ff"/>'],
  mark: [620, 480, '<path d="M0 480 L170 0 H300 L470 480 H340 L235 170 L130 480 Z" fill="#f4c04d"/><path d="M420 0 H620 V120 H540 V480 H430 Z" fill="#fafafa"/>'],
};
const HUES = ['#24483a', '#6b3f2a', '#2a3f6b', '#6b5a2a', '#4a2a6b', '#2a6b63', '#6b2a3c', '#3c3c3c'];
export function deskPicture(url) {
  const name = /desk-([a-z]+)(?:-(\d+))?\.png/.exec(url); if (!name) return null;
  if (name[1] === 'post') return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="${HUES[(Number(name[2]) - 1) % 8]}"/><circle cx="200" cy="220" r="90" fill="#ffffff" opacity="0.28"/><rect x="60" y="380" width="280" height="24" rx="12" fill="#ffffff" opacity="0.5"/></svg>`;
  const f = LOGOS[name[1]]; if (!f) return null; const [w, h, art] = f; const pad = url.includes('/e_trim/') ? 0 : 60;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}">${art}</svg>`;
}

export async function deskRoutes(page, { leads = deskLeads(), projects = deskProjects(), posts = deskPosts() } = {}) {
  const db = { leads, projects, posts, writes: [] };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const door = async (path, key) => page.route(`**/api/admin/${path}**`, async (r) => {
    const q = r.request(); const m = q.method(); const url = new URL(q.url());
    if (m === 'GET') return url.pathname.endsWith(`/${path}`) ? json(r, { items: db[key] }) : r.fallback();
    let body = {}; try { body = JSON.parse(q.postData() || '{}'); } catch { /* none */ }
    db.writes.push({ url: url.pathname + url.search, method: m, body });
    if (m === 'PATCH' && body.id && body.set) { const now = new Date().toISOString(); db[key] = db[key].map(x => (String(x._id) === String(body.id) ? { ...x, ...body.set, updatedAt: now } : x)); return json(r, { ok: true, set: { ...body.set, updatedAt: now }, item: db[key].find(x => String(x._id) === String(body.id)) }); }
    if (m === 'PATCH' && Array.isArray(body.ids) && body.set) { db[key] = db[key].map(x => (body.ids.map(String).includes(String(x._id)) ? { ...x, ...body.set } : x)); return json(r, { ok: true, count: body.ids.length }); }
    return r.fallback();
  });
  await door('call-leads', 'leads'); await door('projects', 'projects'); await door('posts', 'posts');
  await page.route('https://res.cloudinary.com/**', (r) => { const svg = deskPicture(r.request().url()); return svg ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg }) : r.fallback(); });
  return db;
}
