/* Shared audit fixtures and API mocks (Prompt 14). The layout audit and the
 * feel audit register the same mocked admin endpoints against the same
 * deliberately hostile data, so both walk the same screens.
 *
 *   import { mockRoutes, leads, items, ... } from './audit-fixtures.mjs';
 *   await mockRoutes(page, { delay: 400, empty: ['leads'], fail: ['orders'], session: 'hang' });
 *
 * Every audit context is created with serviceWorkers: 'block' (Prompt 15): a
 * registered worker answers fetches itself and Playwright's route mocks never
 * see them, so the walk would run against the preview server's SPA fallback.
 *
 * Resource names for `empty` and `fail`: leads, submissions, orders, packs,
 * projects, settings, calendly, stripe. `delay` adds milliseconds to every
 * admin GET so a real skeleton shows before data lands. `session` is true
 * (signed in, the default), false (the login screen), or 'hang' (never answers,
 * the boot frame).
 */
import { computeAnalytics } from '../src/lib/analytics.js';
import { isPublicTestimonial, isFeaturedTestimonial, publicCard, newestFirst, averageRatingStat } from '../src/lib/reviewPublic.js';
/* The email system (milestone 3): the mocked preview renders with the real renderer and templates over these fixtures, so Compose, the
   Emails section and Settings, Emails see the HTML the server would make; nothing here needs a database or a key. */
import { renderEmail } from '../api/_lib/email/render.js';
import { EMAIL_TEMPLATES, effectiveTemplate, templateOf } from '../api/_lib/email/templates.js';
import { resolveVars, varRows } from '../api/_lib/email/vars.js';
import { availabilityFor, lackingOf } from '../api/_lib/email/send.js';
import { invoicesOf } from '../api/_lib/invoices.js';
import { isWeakCode, codeShape } from '../src/shared/clientCode.js';
import { slidesOf } from '../src/shared/slides.js';
import { formFromTemplate } from '../src/shared/formFields.js';
import { dealOf } from '../api/_lib/deal.js';
import { formsStore, acctFormsStore, formsAdminHandler, formsDoorHandler } from './audit-forms-fixtures.mjs';
import { sanitizeLayout, sanitizeLook, sanitizeMain, sanitizeTemplates, defaultMain, lookOf, layoutOf } from '../src/shared/portalBlocks.js';
import { portalCards, portalClient } from '../src/shared/portalModules.js';
import { answeredCount } from '../src/shared/formFields.js';
import { needsOf, ownNeeds, tasksOf, projectsOf, projectNow, accountRead } from '../api/_lib/portalAccount.js';
import { reviewQueue, whenOf } from '../src/lib/plannerView.js';
import { newYorkDay, weekOf } from '../src/shared/portalNeeds.js';
/* The approved design's sample clients (portal next): Damian, Sharon and everything, answered by the real handlers. */
import { SAMPLE, SAMPLE_TOKENS, sampleOf, sampleAnswer, sampleReset, samplePicture, samplePageClock } from './sample-answers.mjs';
/* Billy's Call Room: the mocked caller endpoints answer through the server's own whitelist, so the screens see the shapes production sends. */
import { callerLead, callerList, callerBooked, callerMay } from '../api/_lib/callerView.js';
// Hostile fixtures: very long unbroken + slash-joined names, long emails.
export const LONG = 'Philly Mobile Detailing / KG Mobile Auto Detailing & Ceramic Coating Specialists';
export const UNBROKEN = 'Superlongunbrokenbusinessnamethatcouldforcewidth' + 'x'.repeat(40);

export const BOOKED_EXTRA = {
  stage: 'booked', callStatus: 'booked',
  meeting: { date: new Date().toISOString().slice(0, 10), time: '16:30', type: 'call', location: 'Zoom ' + UNBROKEN.slice(0, 20) },
  servicesPlanned: ['logo', 'site-onepager', 'stickers', 'brand-kit'],
  pricingOptions: [
    { label: 'Recommended', price: 1150, plan: '6mo', retainer: '$95/mo growth retainer', notes: LONG },
  ],
  conceptsTracker: { items: [{ label: 'Logo concept ' + UNBROKEN.slice(0, 40), done: false }], demoUrl: 'https://example.com/' + UNBROKEN, driveUrl: '' },
  prepNotes: UNBROKEN,
};

export const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const monthsAgo = (n, day) => { const d = new Date(); d.setMonth(d.getMonth() - n); if (day) d.setDate(day); return dayKey(d); };
export const daysFrom = (n) => dayKey(Date.now() + n * 864e5);
export const NOW_ISO = new Date().toISOString();

// Clients module fixtures (Prompt 10): one single-project client (L10, won), one
// payment plan client at month 5 of 6 (L11), one Content Kit retainer client
// (L12), one delivered client (L13).
export const PIPE_EXTRA = {
  /* CRM revamp, step 1: one declined and one nurture record for the parked pools. */
  2: { stage: 'declined', callStatus: 'no', declined: { reason: 'well-branded', note: 'Their site is new and it is good.', at: daysFrom(-3) } },
  5: { stage: 'nurture', callStatus: 'callback', nurture: { until: daysFrom(23).slice(0, 10), reason: 'Later' } },
  /* CRM revamp, step 4: three triage records for the pile. L16 from the scraper (top score), L17 an import with a dead site, L18 captured by hand with only a handle. */
  16: { stage: 'triage', callStatus: 'not-called', callLog: [], score: 80, sourceId: 'gm:16', intel: { accomplishments: ['4.9 stars on 212 reviews'], gaps: ['Website is a dead link', 'No hours listed on Google'], dropLines: [] }, socials: { instagram: 'https://instagram.com/x', website: 'https://example.com', facebook: 'https://facebook.com/x' } },
  17: { stage: 'triage', callStatus: 'not-called', callLog: [], score: 40, source: 'import', industry: 'Bakery', area: 'Newark DE', intel: { accomplishments: [], gaps: ['Site expired ' + UNBROKEN.slice(0, 40)], dropLines: [] }, socials: {} },
  18: { stage: 'triage', callStatus: 'not-called', callLog: [], score: 15, source: 'capture', industry: '', area: '', phone: '', intel: { accomplishments: [], gaps: [], dropLines: [] }, socials: { instagram: 'https://instagram.com/thebakeryco' } },
  /* CRM revamp, step 5: L8 is a booking with its deal started (the package from the recommended option, no ticks yet); L9 is a deal in play: concepts, intro and the call ticked, the form back, a sent invoice, and stalled since the contract went quiet. */
  8: { deal: { checkpoints: { concepts: null, introSent: null, callDone: null, onboardingSent: null, formReceived: null, contractSent: null, contractAgreed: null, invoiceSent: null, paid: null }, packageId: 'launch-plan', addonIds: [], plan: { months: 6, monthly: 200 }, invoices: [], contractLink: '', metAt: '', stalledSince: '' } },
  9: { stage: 'deal', callStatus: 'booked', meeting: { date: daysFrom(-12).slice(0, 10), time: '10:00', type: 'call', location: '' }, calendlyEventUri: 'https://api.calendly.com/scheduled_events/old9',
       deal: { checkpoints: { concepts: { at: daysFrom(-13), by: 'auto' }, introSent: { at: daysFrom(-14), by: 'rob' }, callDone: { at: daysFrom(-12), by: 'auto' }, onboardingSent: { at: daysFrom(-11), by: 'rob' }, formReceived: { at: daysFrom(-10), by: 'auto' }, contractSent: { at: daysFrom(-9), by: 'rob' }, contractAgreed: null, invoiceSent: null, paid: null },
              packageId: 'web-complete', addonIds: ['rush'], plan: null, invoices: [{ id: 'dv1', label: 'Web Complete', amount: 770, dueAt: daysFrom(-2).slice(0, 10), status: 'sent', sentAt: daysFrom(-9), paidAt: '', note: 'Half now, half on delivery ' + UNBROKEN.slice(0, 30) }], contractLink: 'https://example.com/contract/' + UNBROKEN.slice(0, 20), metAt: daysFrom(-12), stalledSince: daysFrom(-2) } },
  10: { stage: 'won', callStatus: 'booked', bookedOutcome: { result: 'won', reason: '', at: '2027-01-02T10:00:00Z' },
        servicesPlanned: ['logo', 'site-full'], checklists: [{ name: 'Kickoff ' + UNBROKEN.slice(0, 30), items: [{ text: UNBROKEN, done: false }, { text: 'Send contract', done: true }] },
          /* The email system (milestone 8): the form nudge rule drafted its email (EL7 below); the task carries the entry and is due today, so Next up shows the row with Send and Edit. */
          { id: 'ckL10e', name: 'Emails', templateId: '', items: [{ id: 'edEL7', text: 'Email ready: Form nudge for Business 10. Three days with no form', done: false, doneAt: '', due: new Date(new Date().setHours(9, 0, 0, 0)).toISOString(), note: '', order: 0, pinned: false, remindAt: '', notifiedAt: '', source: 'manual', suggestionId: '', emailId: 'EL7' }] }] },
  11: { referredBy: { code: 'business-13', leadId: 'L13', business: 'Business 13' }, stage: 'client', callStatus: 'booked', clientSince: '2027-01-05T10:00:00Z', clientStatus: 'active',
        /* Planner prompt 2: the client with a planner switched ON and a full
           month, including a post in review carrying a client note. */
        askFor: 'Damian Ortiz', /* Planner v2: the greeting reads the first word of the contact */
        planner: { enabled: true, token: 'plnrTESTtoken0123456789abcdEF', tokenCreatedAt: daysFrom(-30), lastViewedAt: new Date(Date.now() - 4 * 3600e3).toISOString(), postsPerMonth: 8, welcome: 'Here is what is going out this month. Tap any post to read it.' },
        servicesPlanned: ['brand-kit', 'site-shop', 'stickers'],
        pricingOptions: [{ label: LONG, price: 1150, plan: '6mo', retainer: LONG, notes: 'A\nB\nC' }],
        /* The task system (milestone 5): a legacy list (no ids) beside a normalized one with an overdue task, one due tomorrow, one with a note and one with no date. */
        checklists: [
          { name: 'Launch', items: [{ text: 'Domain live', done: true }] },
          { id: 'ckL11a', name: 'Content month', templateId: 'content-month', items: [
            { id: 'tkL11a1', text: 'Plan the month', done: true, doneAt: daysFrom(-3), due: daysFrom(-3), note: '', order: 0, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' },
            { id: 'tkL11a2', text: 'Make graphics', done: false, doneAt: '', due: daysFrom(-2), note: 'Three squares and one story', order: 1, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' , client: true, url: 'https://docs.google.com/spreadsheets/d/fixture-content'},
            { id: 'tkL11a3', text: 'Write captions', done: false, doneAt: '', due: daysFrom(1), note: '', order: 2, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' },
            { id: 'tkL11a4', text: 'Send for approval', done: false, doneAt: '', due: '', note: '', order: 3, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' },
          ] },
        ],
        links: { website: 'https://example.com/' + UNBROKEN, drive: 'https://drive.google.com/drive/folders/' + UNBROKEN, instagram: '' },
        brand: { primary: '#d44c43', colors: ['#080808', '#fafafa', 'notahex', ''], fontDisplay: 'Barlow Condensed ' + UNBROKEN.slice(0, 20), fontBody: 'Inter', logoLink: 'https://example.com/' + UNBROKEN, notes: UNBROKEN },
        purchases: [
          { id: 'lg1', label: 'Launch Plan: Month 1 of 6', amount: 200, at: monthsAgo(4, 5), notes: UNBROKEN.slice(0, 50), projectId: 'P11' },
          { id: 'lg2', label: 'Launch Plan: Month 2 of 6', amount: 200, at: monthsAgo(3, 5), notes: '', projectId: 'P11' },
          { id: 'lg3', label: 'Launch Plan: Month 3 of 6', amount: 200, at: monthsAgo(2, 5), notes: '', projectId: 'P11' },
          { id: 'lg4', label: 'Launch Plan: Month 4 of 6', amount: 200, at: monthsAgo(1, 5), notes: '', projectId: 'P11' },
          { label: LONG, amount: 40, at: '2027-01-05', notes: UNBROKEN.slice(0, 50) },
        ],
        contactLog: [{ type: 'meeting', at: '2027-02-03', note: UNBROKEN }],
        // Site Prompt 2/3 fixture: the "all four sections" published showcase client.
        showcase: {
          published: true, slug: 'full-showcase-co', displayName: LONG, type: 'Auto Detailing',
          blurb: 'Mobile detailing that never misses a spot, booked end to end online.', cover: '/showcase/fixtures/wide.svg', year: '2026',
          brand: { enabled: true, logo: { light: '/showcase/fixtures/logo.svg', dark: '/showcase/fixtures/logo.svg' },
            images: [{ link: '/showcase/fixtures/portrait.svg', caption: 'Fleet wrap' }, { link: '/showcase/fixtures/pano.svg', caption: '' }], notes: 'Full brand refresh, ' + UNBROKEN.slice(0, 30) },
          website: { enabled: true, url: 'https://example.com/full-showcase', screenshots: [{ link: '/showcase/fixtures/wide.svg', caption: 'Booking page' }], notes: '' },
          cards: { enabled: true, front: '/showcase/fixtures/pano.svg', back: '/showcase/fixtures/portrait.svg', notes: '' },
          print: { enabled: true, items: [{ label: 'Door hanger', image: '/showcase/fixtures/square.svg', caption: 'Neighborhood drop' }, { label: 'Yard sign', image: '', caption: 'No image yet' }], notes: '' },
          featured: { landing: true, logoStrip: true, work: true, order: 0 },
          updatedAt: NOW_ISO,
        } },
  12: { stage: 'client', callStatus: 'booked', clientSince: '2026-12-01T10:00:00Z', clientStatus: 'active',
        /* Client portal: a live link with views, a PIN, the brand template, one card off and two documents (the Portal card and sheet). */
        /* The client app: the CRM reads a client's code as its status (codeStatus on the server), never the hash. */
        portal: { code: { set: true, setAt: daysFrom(-3), locked: false, lockedUntil: '', fails: 0 }, token: 'prtlTESTtoken0123456789abcd', createdAt: daysFrom(-8), callRequest: { start: new Date(Math.ceil(Date.now() / 864e5 + 2) * 864e5 + 15 * 3600e3).toISOString(), at: daysFrom(0), taskId: 'crfixture' }, messages: [{ id: 'm1', text: 'Can the logo on the van be a little bigger?', at: daysFrom(-2) }, { id: 'm2', text: 'Also, is Thursday still good for the print proofs?', at: new Date(Date.now() - 3 * 3600e3).toISOString() }], regeneratedAt: '', sentAt: daysFrom(-7), views: 12, lastViewedAt: new Date(Date.now() - 5 * 3600e3).toISOString(), pin: 'hashed-not-the-digits', modules: { contact: 'auto', book: 'off', documents: 'auto', showcase: 'auto' }, template: 'brand', documents: [{ id: 'd1', label: 'Brand guide', url: 'https://drive.google.com/file/d/fixture-brand-guide', kind: 'pdf', addedAt: daysFrom(-7) }, { id: 'd2', label: 'Content sheet', url: 'https://docs.google.com/spreadsheets/d/fixture-content', kind: 'sheet', addedAt: daysFrom(-6) }], hours: '', pushDevices: 1, pushAt: daysFrom(-2), activity: [{ t: 'view', at: daysFrom(-1) }, { t: 'view', at: daysFrom(-3) }, { t: 'tap', card: 'pay', at: daysFrom(-1) }, { t: 'tap', card: 'pay', at: daysFrom(-3) }, { t: 'tap', card: 'files', at: daysFrom(-2) }, { t: 'view', at: daysFrom(-20) }], approvals: [{ id: 'ap0', label: 'Business card', url: '/showcase/fixtures/square.svg', back: '/showcase/fixtures/logo.svg', status: 'pending', note: '', requestedAt: new Date(Date.now() - 2 * 864e5).toISOString(), respondedAt: '' }, { id: 'ap1', label: 'Homepage hero, round two', url: 'https://drive.google.com/file/d/fixture-hero', back: '', status: 'pending', note: '', requestedAt: daysFrom(-1), respondedAt: '' }, { id: 'ap2', label: 'Business card back', url: '', status: 'changes', note: 'The red is too bright', requestedAt: daysFrom(-3), respondedAt: daysFrom(-2) }] },
        reviews: {
          /* Review links: the Visualize review link with views and three submissions (pending with consent, pending without, approved and featured). */
          visualize: { token: 'rvwTESTtoken0123456789abcd', createdAt: daysFrom(-10), regeneratedAt: '', views: 7, lastViewedAt: new Date(Date.now() - 2 * 3600e3).toISOString(), sentAt: daysFrom(-9) },
          nfcCard: true, nfcGivenAt: daysFrom(-20), googleLink: 'https://g.page/r/' + UNBROKEN, baseline: { count: 12, rating: 4.3, at: daysFrom(-30) }, latest: { count: 19, rating: 4.6, at: daysFrom(-2) }, asks: [{ at: new Date(Date.now() - 5 * 864e5).toISOString(), channel: 'nfc', result: 'asked', note: 'Handed the card ' + UNBROKEN.slice(0, 30) }, { at: NOW_ISO, channel: 'text', result: 'left', note: '' }],
          // Site Prompt 2/3 fixture: 2 published testimonials (one also featured) and 1 draft, split across two clients.
          testimonials: [
            { id: 'ts1', quote: 'Rob turned our whole brand around in three weeks.', author: 'Dana K.', role: 'Owner', rating: 5, source: 'nfc', published: true, featured: true, order: 0, at: daysFrom(-10) },
            { id: 'ts2', quote: 'Draft quote waiting on approval.', author: '', role: '', rating: null, source: 'text', published: false, featured: false, order: 1, at: daysFrom(-2) },
            { id: 'rs1', name: 'Priya N.', role: 'Owner', business: 'Lead Business 12', rating: 5, text: 'Rob made the whole thing easy. The site went live in two weeks and the first week of bookings paid for it. ' + UNBROKEN.slice(0, 40), consent: true, status: 'pending', featured: false, pullQuote: '', createdAt: daysFrom(-1), approvedAt: '', source: 'website', published: false, quote: '', author: 'Priya N.', order: 2, at: daysFrom(-1) },
            { id: 'rs2', name: 'Sam O.', role: '', business: 'Lead Business 12', rating: 4, text: 'Good work, quick turnaround, would hire again for the next round of prints.', consent: false, status: 'pending', featured: false, pullQuote: '', createdAt: daysFrom(-3), approvedAt: '', source: 'website', published: false, quote: '', author: 'Sam O.', order: 3, at: daysFrom(-3) },
            { id: 'rs3', name: 'Theo R.', role: 'Owner', business: 'Lead Business 12', rating: 5, text: 'Three weeks from the first call to a brand I am proud to put on the van. Rob listened, pushed back where it mattered, and delivered on the day he said.', consent: true, status: 'approved', featured: true, pullQuote: 'A brand I am proud to put on the van.', createdAt: daysFrom(-14), approvedAt: daysFrom(-12), source: 'website', published: false, quote: '', author: 'Theo R.', order: 4, at: daysFrom(-14) },
          ] },
        retainer: { projectId: 'P12', planId: 'content-kit', amount: 250, status: 'active', startedAt: monthsAgo(2, 12), billDay: 12, nextBillAt: daysFrom(3), cancelAt: '' },
        purchases: [{ id: 'lg12a', label: 'Content Kit retainer: Month 1', amount: 250, at: monthsAgo(2, 12), notes: '', projectId: 'P12' }, { id: 'lg12b', label: 'Content Kit retainer: Month 2', amount: 250, at: monthsAgo(1, 12), notes: '', projectId: 'P12' }],
        // Site Prompt 2/3 fixture: the "brand only" published showcase client, every other section off/empty.
        showcase: {
          published: true, slug: 'brand-only-co', displayName: 'Lead Business 12', type: '', blurb: 'Only the brand section is set up so far.', cover: '', year: '',
          brand: { enabled: true, logo: { light: '', dark: '/showcase/fixtures/logo.svg' }, images: [], notes: '' },
          website: { enabled: false, url: '', screenshots: [], notes: '' },
          cards: { enabled: false, front: '', back: '', notes: '' },
          print: { enabled: false, items: [], notes: '' },
          featured: { landing: false, logoStrip: true, work: false, order: 1 },
          updatedAt: NOW_ISO,
        } },
  13: { stage: 'client', callStatus: 'booked', clientSince: '2026-11-01T10:00:00Z', clientStatus: 'delivered',
        // Planner prompt 2: the client whose planner is switched OFF. The
        // token survives being turned off, which is the point of it.
        planner: { enabled: false, token: 'plnrOFFtoken0123456789abcdEFG', tokenCreatedAt: daysFrom(-60), lastViewedAt: '', postsPerMonth: 8, welcome: '' },
        purchases: [{ id: 'lg13', label: 'Brand Starter: Full payment', amount: 350, at: '2026-11-02', notes: '', projectId: 'P13' }],
        reviews: {
          // The second published testimonial (not featured), on a third client.
          testimonials: [{ id: 'ts3', quote: 'Quick, professional, exactly what we asked for.', author: 'Marco T.', role: 'Manager', rating: 4, source: 'email', published: true, featured: false, order: 0, at: daysFrom(-30) }],
        },
        // Site Prompt 2/3 fixture: the draft (never published) showcase client.
        showcase: {
          published: false, slug: '', displayName: 'Lead Business 13', type: 'Auto Detailing', blurb: 'Not ready to go live yet.', cover: '', year: '',
          brand: { enabled: true, logo: { light: '', dark: '' }, images: [], notes: '' },
          website: { enabled: false, url: '', screenshots: [], notes: '' },
          cards: { enabled: false, front: '', back: '', notes: '' },
          print: { enabled: false, items: [], notes: '' },
          featured: { landing: false, logoStrip: false, work: false, order: 0 },
          updatedAt: NOW_ISO,
        } },
  // Site Prompt 7 fixtures: two more published clients so the hero deck has a
  // real stack to flip through, and so cover cropping is exercised by a
  // portrait and a panoramic image, not only by the 16:9 one.
  14: { stage: 'client', callStatus: 'booked', clientSince: '2026-10-01T10:00:00Z', clientStatus: 'active',
        showcase: {
          published: true, slug: 'portrait-co', displayName: 'Portrait Cover Co', type: 'Beauty and Barbers',
          blurb: 'A tall cover, to prove the box crops instead of the page stretching.',
          cover: '/showcase/fixtures/portrait.svg', year: '2026',
          brand: { enabled: true, logo: { light: '', dark: '/showcase/fixtures/logo.svg' }, images: [{ link: '/showcase/fixtures/square.svg', caption: 'Square' }], notes: '' },
          website: { enabled: true, url: 'https://example.com/portrait', screenshots: [{ link: '/showcase/fixtures/pano.svg', caption: 'Panoramic shot' }], notes: '' },
          cards: { enabled: false, front: '', back: '', notes: '' },
          print: { enabled: true, items: [{ label: 'Sticker', image: '/showcase/fixtures/portrait.svg', caption: 'Tall' }], notes: '' },
          instagram: { enabled: true, handle: 'portraitco', url: 'https://www.instagram.com/portraitco/', profileImage: '/showcase/fixtures/square.svg',
            posts: [
              { link: 'https://www.instagram.com/p/aaa/', caption: 'Fresh fade' },
              { link: 'https://www.instagram.com/p/bbb/', caption: '' },
              { link: 'https://www.instagram.com/p/ccc/', caption: 'Shop front' },
              { link: 'https://www.instagram.com/p/ddd/', caption: '' },
            ].map((x, i) => ({ ...x, image: i % 2 ? '/showcase/fixtures/portrait.svg' : '/showcase/fixtures/pano.svg' })),
            /* Story highlights: enough of them to run past a 320px screen,
               a mix of linked and unlinked (an unlinked one must not be
               focusable), a label at the 40 character cap, and covers in
               all three fixture shapes so the circular crop is exercised. */
            highlights: [
              { id: 'h1', label: 'Fades', image: '/showcase/fixtures/square.svg', link: 'https://www.instagram.com/stories/highlights/1/' },
              { id: 'h2', label: 'Before and after, every single week', image: '/showcase/fixtures/portrait.svg', link: '' },
              { id: 'h3', label: 'Shop', image: '/showcase/fixtures/pano.svg', link: 'https://www.instagram.com/stories/highlights/3/' },
              { id: 'h4', label: 'Reviews', image: '/showcase/fixtures/square.svg', link: '' },
              { id: 'h5', label: 'Hours', image: '/showcase/fixtures/portrait.svg', link: 'https://www.instagram.com/stories/highlights/5/' },
              { id: 'h6', label: '', image: '/showcase/fixtures/square.svg', link: '' },
            ],
            notes: '' },
          featured: { landing: true, logoStrip: true, work: true, order: 2 },
          updatedAt: NOW_ISO,
        } },
  15: { stage: 'client', callStatus: 'booked', clientSince: '2026-09-01T10:00:00Z', clientStatus: 'active',
        showcase: {
          published: true, slug: 'pano-co', displayName: 'Panorama Print Co', type: 'Shops and Products',
          blurb: 'A very wide cover in the same box as everyone else.',
          cover: '/showcase/fixtures/pano.svg', year: '2025',
          brand: { enabled: true, logo: { light: '/showcase/fixtures/logo.svg', dark: '' }, images: [], notes: '' },
          website: { enabled: false, url: '', screenshots: [], notes: '' },
          cards: { enabled: true, front: '/showcase/fixtures/square.svg', back: '/showcase/fixtures/portrait.svg', notes: '' },
          print: { enabled: false, items: [], notes: '' },
          featured: { landing: true, logoStrip: false, work: true, order: 3 },
          updatedAt: NOW_ISO,
        } },
};
/* Content Planner posts (planner prompt 1): enough to exercise the two
   notification sources (one approval and one change request inside the 48
   hour window, one approval outside it) and the Planner badge, which counts
   posts still sitting with clients. */
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const THIS_MONTH = monthKey(new Date());
export const posts = [
  { _id: 'PO1', leadId: 'L11', month: THIS_MONTH, date: daysFrom(2), time: '09:00', platform: 'instagram', imageUrl: '/showcase/fixtures/square.svg', caption: 'Peach dumplings, back on the menu this Friday', status: 'review', note: 'Happy with this one?', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO2', leadId: 'L11', month: THIS_MONTH, date: daysFrom(4), time: '17:30', platform: 'tiktok', imageUrl: '/showcase/fixtures/portrait.svg', caption: 'Behind the counter on a Saturday', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: new Date(Date.now() - 3 * 3600e3).toISOString(), postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO3', leadId: 'L11', month: THIS_MONTH, date: daysFrom(6), time: '', platform: 'instagram', imageUrl: '', caption: '', status: 'making', note: '', clientNote: 'Can we use the other photo of the storefront?', clientNoteAt: new Date(Date.now() - 5 * 3600e3).toISOString(), approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO6', leadId: 'L11', month: THIS_MONTH, date: daysFrom(9), time: '08:00', platform: 'instagram', imageUrl: '/showcase/fixtures/wide.svg', caption: 'The new window vinyl went up this week and it looks unreal in the afternoon light', status: 'review', note: 'This one needs your yes before Friday.', clientNote: 'Can the caption say Tuesday instead of Friday? We are shut Friday.', clientNoteAt: new Date(Date.now() - 26 * 3600e3).toISOString(), approvedAt: '', postedAt: '', order: 1, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO,
    /* Planner v2: the first draft, kept when Rob answered the change request; the post page offers First draft / New version. */
    changeReason: 'words', reviewAt: new Date(Date.now() - 20 * 3600e3).toISOString(), versions: [{ imageUrl: '/showcase/fixtures/square.svg', caption: 'The new window vinyl goes up Friday', note: 'Can the caption say Tuesday instead of Friday? We are shut Friday.', at: new Date(Date.now() - 22 * 3600e3).toISOString() }] },
  /* Planner v2: Post today, an approved post dated today, so Home shows the block and the post page offers Post it in 4 taps. */
  { _id: 'PO25', leadId: 'L11', month: THIS_MONTH, date: daysFrom(0), time: '12:00', kind: 'post', platforms: ['instagram'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/feed.svg', caption: 'Lunch rush special, today only', hashtags: '#lunch #today', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: true, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* Carousel posts (carousel job): seven slides in order (the cover is imageUrl, as the server keeps it), one of them square so the editor's ratio line shows; PO31 waits on the client so their planner shows a carousel in Review. */
  { _id: 'PO30', leadId: 'L11', month: THIS_MONTH, date: daysFrom(5), time: '10:00', kind: 'post', platforms: ['instagram'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/portrait.svg?s=1', slides: [1, 2, 3, 4, 5, 6, 7].map(n => ({ url: n === 3 ? '/showcase/fixtures/square.svg?s=3' : `/showcase/fixtures/portrait.svg?s=${n}`, alt: n === 1 ? 'The deck before the job' : '' })), caption: 'Before and after, the whole deck', hashtags: '#deck #handyman', status: 'making', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, allowDownload: true, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO31', leadId: 'L11', month: THIS_MONTH, date: daysFrom(8), time: '09:30', kind: 'post', platforms: ['instagram'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/feed.svg?c=1', slides: [1, 2, 3, 4].map(n => ({ url: `/showcase/fixtures/feed.svg?c=${n}`, alt: '' })), caption: 'Four kitchens this month', hashtags: '#kitchens', status: 'review', note: 'Swipe through all four.', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, allowDownload: true, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* PO32: an approved carousel dated yesterday (Post it is open from its date on), so Post it reads Save 5 to photos; yesterday
     keeps PO25 the board's one Goes up today. */
  { _id: 'PO32', leadId: 'L11', month: THIS_MONTH, date: daysFrom(-1), time: '17:00', kind: 'post', platforms: ['instagram'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/portrait.svg?d=1', slides: [1, 2, 3, 4, 5].map(n => ({ url: `/showcase/fixtures/portrait.svg?d=${n}`, alt: '' })), caption: 'Five porches, one week', hashtags: '#porch', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: true, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO7', leadId: 'L11', month: THIS_MONTH, date: daysFrom(12), time: '19:00', platform: 'facebook', imageUrl: '', caption: 'Weekend hours', status: 'posted', note: '', clientNote: '', clientNoteAt: '', approvedAt: new Date(Date.now() - 9 * 864e5).toISOString(), postedAt: new Date(Date.now() - 8 * 864e5).toISOString(), order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO8', leadId: 'L11', month: THIS_MONTH, date: daysFrom(14), time: '', platform: 'other', imageUrl: '/showcase/fixtures/portrait.svg', caption: UNBROKEN, status: 'making', note: UNBROKEN.slice(0, 60), clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* The two cases the client page has to survive: a post put up for approval
     before its image exists, and a link that will never load. */
  { _id: 'PO12', leadId: 'L11', month: THIS_MONTH, date: daysFrom(16), time: '10:00', platform: 'instagram', imageUrl: '', caption: 'Waiting on the photo from the shoot', status: 'review', note: 'Image lands tomorrow, the words are the ask here.', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO13', leadId: 'L11', month: THIS_MONTH, date: daysFrom(18), time: '', platform: 'tiktok', imageUrl: '/showcase/fixtures/does-not-exist.svg', caption: 'A broken link, on purpose', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* The three shapes the planner has to read: a portrait post on three
     platforms with hashtags, a story with no caption, and a legacy record
     with a single `platform` string and no format at all. */
  { _id: 'PO14', leadId: 'L11', month: THIS_MONTH, date: daysFrom(20), time: '11:00', platforms: ['instagram', 'facebook', 'tiktok'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/feed.svg', caption: 'Three places at once, one post', hashtags: '#phillydetailing #ceramiccoating #mobiledetailing', status: 'review', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO15', leadId: 'L11', month: THIS_MONTH, date: daysFrom(21), time: '', platforms: ['instagram'], platform: 'instagram', format: 'story', imageUrl: '/showcase/fixtures/story.svg', caption: '', hashtags: '', status: 'approved', note: 'Goes up first thing.', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO16', leadId: 'L11', month: THIS_MONTH, date: daysFrom(22), time: '13:00', platform: 'facebook', imageUrl: '/showcase/fixtures/square.svg', caption: 'Written before platforms were a list', status: 'posted', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: NOW_ISO, order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* A story carrying a 1:1 image: the shape does not match the format, which
     is a note for Rob and nothing at all for the client. */
  { _id: 'PO17', leadId: 'L11', month: THIS_MONTH, date: daysFrom(23), time: '', platforms: ['instagram'], platform: 'instagram', format: 'story', imageUrl: '/showcase/fixtures/square.svg', caption: '', hashtags: '', status: 'review', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  /* Planner dashboard (milestone 3): the four shapes the client's Ads and
     Posts tabs have to hold. A live image ad with results and a hidden
     budget; a planned video ad up for approval with its budget shown and no
     file yet; a finished ad; a video post with a file; and a post whose
     download is switched off. */
  { _id: 'PO20', leadId: 'L11', month: THIS_MONTH, date: daysFrom(3), time: '', kind: 'ad', platforms: ['instagram', 'facebook'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/feed.svg', caption: 'Book a detail this month and the interior is on us.', hashtags: '', status: 'live', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: true,
    ad: { name: 'October interior offer', goal: 'calls', audience: 'Car owners within 15 miles of the shop, 25 to 55', placements: ['feed', 'stories'], buttonText: 'Call now', link: 'https://example.com/book', startDate: daysFrom(3), endDate: daysFrom(17), budget: 300, showBudget: false, results: { reach: 1240, clicks: 38, messages: 4, spend: 96 } }, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO21', leadId: 'L11', month: THIS_MONTH, date: daysFrom(10), time: '', kind: 'ad', platforms: ['instagram'], platform: 'instagram', format: 'video', imageUrl: '', caption: 'Fifteen seconds of a ceramic coat going on, start to finish.', hashtags: '', status: 'review', note: 'This is the one I would run first.', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, allowDownload: true, concept: 'A fast cut of the coating going on, the beads of water at the end, your logo last.',
    video: { url: '', durationSec: 15, poster: '' },
    ad: { name: 'Ceramic coat reel', goal: 'messages', audience: 'People who watched the last two reels', placements: ['reels'], buttonText: 'Send message', link: '', startDate: daysFrom(10), endDate: daysFrom(24), budget: 150, showBudget: true, results: { reach: '', clicks: '', messages: '', spend: '' } }, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO22', leadId: 'L11', month: THIS_MONTH, date: daysFrom(-9), time: '', kind: 'ad', platforms: ['facebook'], platform: 'facebook', format: 'portrait', imageUrl: '/showcase/fixtures/square.svg', caption: 'September special, now over.', hashtags: '', status: 'finished', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: true,
    ad: { name: 'September special', goal: 'visits', audience: 'Everyone nearby', placements: ['feed'], buttonText: 'Get directions', link: '', startDate: daysFrom(-23), endDate: daysFrom(-9), budget: 200, showBudget: false, results: { reach: 3310, clicks: 120, messages: 0, spend: 200 } }, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO23', leadId: 'L11', month: THIS_MONTH, date: daysFrom(5), time: '12:00', kind: 'post', platforms: ['instagram', 'tiktok'], platform: 'instagram', format: 'video', imageUrl: '', caption: 'The before and after on the black truck', hashtags: '#detailing #beforeandafter', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: true, concept: '',
    video: { url: '/showcase/fixtures/clip.mp4', durationSec: 22, poster: '/showcase/fixtures/story.svg' }, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO24', leadId: 'L11', month: THIS_MONTH, date: daysFrom(7), time: '09:30', kind: 'post', platforms: ['instagram'], platform: 'instagram', format: 'portrait', imageUrl: '/showcase/fixtures/portrait.svg', caption: 'A picture you can look at here but not save', hashtags: '', status: 'approved', note: '', clientNote: '', clientNoteAt: '', approvedAt: NOW_ISO, postedAt: '', order: 0, archived: false, allowDownload: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO4', leadId: 'L13', month: THIS_MONTH, date: daysFrom(1), time: '12:00', platform: 'facebook', imageUrl: '', caption: 'Grand reopening', status: 'review', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
  { _id: 'PO5', leadId: 'L13', month: THIS_MONTH, date: daysFrom(-6), time: '', platform: 'instagram', imageUrl: '', caption: 'Last week', status: 'posted', note: '', clientNote: '', clientNoteAt: '', approvedAt: new Date(Date.now() - 8 * 864e5).toISOString(), postedAt: new Date(Date.now() - 6 * 864e5).toISOString(), order: 0, archived: false, createdAt: NOW_ISO, updatedAt: NOW_ISO },
];

/* The client's ideas (planner dashboard, milestone 3): one just sent, one
   Rob put in the plan, one declined with his note. */
export const suggestions = [
  { _id: 'SG1', leadId: 'L11', kind: 'post', subject: 'Our new Friday special', goal: 'offer', details: 'Half price interiors every Friday in October.', preferredDate: daysFrom(9), link: '', photos: [], status: 'new', postId: '', note: '', seenAt: '', createdAt: new Date(Date.now() - 2 * 3600e3).toISOString(), updatedAt: NOW_ISO },
  { _id: 'SG2', leadId: 'L11', kind: 'video', subject: 'The headlight restoration', goal: 'work', details: '', preferredDate: '', link: '', photos: [], status: 'planned', postId: 'PO23', note: '', seenAt: NOW_ISO, createdAt: new Date(Date.now() - 6 * 864e5).toISOString(), updatedAt: NOW_ISO },
  { _id: 'SG3', leadId: 'L11', kind: 'ad', subject: 'A giveaway for a free wash', goal: 'calls', details: '', preferredDate: '', link: '', photos: [], status: 'declined', postId: '', note: 'Giveaways bring the wrong crowd for you. Let me do the Friday offer first.', seenAt: NOW_ISO, createdAt: new Date(Date.now() - 12 * 864e5).toISOString(), updatedAt: NOW_ISO },
];

/* What api/planner.js sends the client about one post (publicPost there),
   mirrored for the two mocks so they answer the same shape. */
const plannerAd = (a) => {
  if (!a || typeof a !== 'object') return null;
  const r = a.results && typeof a.results === 'object' ? a.results : {};
  const hasResults = ['reach', 'clicks', 'messages', 'spend'].some(k => r[k] !== '' && r[k] != null && Number(r[k]) > 0);
  return {
    name: a.name || '', goal: a.goal || 'awareness', audience: a.audience || '', placements: Array.isArray(a.placements) ? a.placements : [],
    buttonText: a.buttonText || '', link: a.link || '', startDate: a.startDate || '', endDate: a.endDate || '',
    ...(a.showBudget && a.budget !== '' && a.budget != null ? { budget: Number(a.budget) || 0 } : {}),
    ...(hasResults ? { results: { reach: Number(r.reach) || 0, clicks: Number(r.clicks) || 0, messages: Number(r.messages) || 0, spend: Number(r.spend) || 0 } } : {}),
  };
};
export const plannerPublic = (p) => ({
  id: String(p._id), kind: p.kind === 'ad' ? 'ad' : 'post', date: p.date || '', time: p.time || '',
  platforms: (Array.isArray(p.platforms) && p.platforms.length) ? p.platforms : [p.platform || 'instagram'],
  format: p.format === 'story' ? 'story' : p.format === 'video' ? 'video' : 'portrait',
  hashtags: p.hashtags || '', imageUrl: p.imageUrl || '', slides: slidesOf(p).map(x => ({ url: x.url, alt: x.alt || '' })), caption: p.caption || '', status: p.status || 'making',
  note: p.note || '', clientNote: p.clientNote || '', allowDownload: p.allowDownload !== false,
  video: p.format === 'video' ? { url: p.video?.url || '', durationSec: Number(p.video?.durationSec) || 0, poster: p.video?.poster || '', concept: p.concept || '' } : null,
  ad: p.kind === 'ad' ? plannerAd(p.ad) : null,
  /* Planner v2: exactly the four new fields the real door adds. */
  postedAt: p.postedAt || '', postedBy: p.postedBy === 'client' || p.postedBy === 'rob' ? p.postedBy : '',
  changeReason: ['photo', 'words', 'date', 'other'].includes(p.changeReason) ? p.changeReason : '',
  previous: Array.isArray(p.versions) && p.versions.length ? { imageUrl: p.versions.at(-1).imageUrl || '', slides: slidesOf(p.versions.at(-1)).map(x => ({ url: x.url, alt: x.alt || '' })), caption: p.versions.at(-1).caption || '', note: p.versions.at(-1).note || '' } : null,
});
const MADE = ['approved', 'posted', 'live', 'finished'];
export const plannerPublicSuggestion = (s, allPosts = posts) => ({ id: String(s._id), kind: s.kind || 'post', subject: s.subject || '', goal: s.goal || 'other', status: s.status || 'new', note: s.status === 'declined' ? (s.note || '') : '', createdAt: s.createdAt || '',
  seen: !!s.seenAt, made: !!(s.postId && MADE.includes(allPosts.find(p => String(p._id) === String(s.postId) && String(p.leadId) === String(s.leadId))?.status)) });
/** The whole GET answer for one lead and month, shared by the fixture route and the mock server. */
export const plannerPayload = (lead, month, allPosts = posts, allSuggestions = suggestions) => ({
  client: { displayName: lead.showcase?.displayName || lead.business, welcome: lead.planner.welcome, postsPerMonth: lead.planner.postsPerMonth,
    logoUrl: lead.showcase?.brand?.logo?.dark || lead.showcase?.brand?.logo?.light || lead.showcase?.logoUrl || '', firstName: String(lead.askFor || '').split(/[\s,]+/)[0] || '',
    alerts: { review: lead.planner.alerts?.review !== false, today: lead.planner.alerts?.today !== false, ideas: lead.planner.alerts?.ideas !== false } },
  month,
  posts: allPosts.filter(p => String(p.leadId) === String(lead._id) && p.month === month && !p.deleted && !p.archived).map(plannerPublic),
  suggestions: allSuggestions.filter(x => String(x.leadId) === String(lead._id) && !x.deleted).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(x => plannerPublicSuggestion(x, allPosts)),
  back: lead.portal?.token ? `/c/${lead.portal.token}` : '', /* the way back to their portal, as the real door answers it (prompt 3 fix) */
});
/** The business a planner read is for: the account's home lead, or a shown one linked to it. Anything else is null, the one 404. */
export const plannerLeadFor = (home, biz, all = leads) => {
  const lead = !home || !biz || String(biz) === String(home._id) ? home : all.find(l => String(l._id) === String(biz) && l.portal?.homeId === home._id && l.portal?.shown === true);
  return lead?.planner?.enabled && lead.portal?.modules?.planner !== 'off' ? lead : null;
};
/** The door's whole answer (api/planner.js plannerRead): the month asked for, else the month ?post= is in, else today's; and the two
 *  lists that pass its edge, waiting (every post in review, soonest first) and near (this week, and 45 days on). */
export const plannerAnswer = (lead, q, allPosts = posts, allSuggestions = suggestions, now = Date.now()) => {
  const today = newYorkDay(now); const noon = Date.parse(`${today}T17:00:00Z`);
  const mine = allPosts.filter(p => String(p.leadId) === String(lead._id) && !p.deleted && !p.archived);
  const month = q.get('month') || mine.find(p => String(p._id) === q.get('post'))?.month || today.slice(0, 7);
  const from = weekOf(newYorkDay(noon - 864e5)).fromKey; const to = newYorkDay(noon + 45 * 864e5);
  const all = mine.map(plannerPublic);
  return { ...plannerPayload(lead, month, allPosts, allSuggestions), waiting: reviewQueue(all), near: all.filter(p => whenOf(p) >= from && whenOf(p) <= to).sort((a, b) => whenOf(a).localeCompare(whenOf(b))) };
};

export const projects = [
  { _id: 'P10', leadId: 'L10', name: 'Web Essentials', kind: 'web', packageId: 'web-essentials', stage: 'design', stages: ['kickoff', 'design', 'revisions', 'build', 'delivery', 'delivered'], total: 500,
    invoices: [{ id: 's1', amount: 500, dueAt: daysFrom(-10), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Full payment' }], revisions: { max: 2, used: 1, log: [{ at: NOW_ISO, note: 'Tightened the hero ' + UNBROKEN.slice(0, 40), extra: false }] }, plan: null,
    links: { drive: '' }, deliverables: [{ id: 'd1', group: '02', label: 'Access and credentials', done: false, link: '' }, { id: 'd2', group: '02', label: 'Walkthrough video', done: false, link: '' }, { id: 'd3', group: '04', label: 'Source files', done: false, link: '' }],
    delivery: { driveShared: false, emailSent: false, pitchSent: false, followUpLeadCallbackAt: '' }, monthly: [], createdAt: daysFrom(-12), archived: false },
  { _id: 'P11', leadId: 'L11', name: 'Launch Plan', kind: 'combined', packageId: 'launch-plan', stage: 'revisions', checklists: [{ id: 'ckP11', name: 'Website project', templateId: 'website', items: [{ id: 'tkP11a', text: 'Collect content', done: true, doneAt: daysFrom(-10), due: daysFrom(-10), note: '', order: 0, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' }, { id: 'tkP11b', text: 'Design pages', done: false, doneAt: '', due: daysFrom(4), note: '', order: 1, pinned: false, remindAt: '', notifiedAt: '', source: 'template', suggestionId: '' }] }], stages: ['kickoff', 'design', 'revisions', 'build', 'delivery', 'delivered'], total: 1275,
    invoices: [
      { id: 'm1', amount: 200, dueAt: monthsAgo(4, 5), status: 'paid', ledgerId: 'lg1', label: 'Month 1 of 6', paidAt: NOW_ISO },
      { id: 'm2', amount: 200, dueAt: monthsAgo(3, 5), status: 'paid', ledgerId: 'lg2', label: 'Month 2 of 6' },
      { id: 'm3', amount: 200, dueAt: monthsAgo(2, 5), status: 'paid', ledgerId: 'lg3', label: 'Month 3 of 6' },
      { id: 'm4', amount: 200, dueAt: monthsAgo(1, 5), status: 'paid', ledgerId: 'lg4', label: 'Month 4 of 6' },
      { id: 'm5', amount: 200, dueAt: daysFrom(2), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Month 5 of 6', number: 'INV-0012', kind: 'plan', items: [{ label: 'Launch Plan', amount: 1200 }, { label: 'Brand Starter', amount: 'Included' }, { label: 'Web Essentials', amount: 'Included' }, { label: 'NFC card', amount: 'Included' }] },
      { id: 'm6', amount: 200, dueAt: daysFrom(32), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Month 6 of 6' },
      { id: 'x1', amount: 75, dueAt: daysFrom(-3), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Extra revision round 1', extra: true },
    ],
    revisions: { max: 2, used: 2, log: [{ at: NOW_ISO, note: 'Round one', extra: false }, { at: NOW_ISO, note: 'Round two ' + UNBROKEN.slice(0, 30), extra: false }, { at: NOW_ISO, note: 'They want the mark reworked after approving it ' + UNBROKEN.slice(0, 30), extra: true }] },
    plan: { months: 6, monthly: 200, stripeCancelled: false }, links: { drive: 'https://drive.google.com/drive/folders/' + UNBROKEN },
    deliverables: [{ id: 'a1', group: '01', label: 'Logo PNG', done: true, link: 'https://drive.google.com/file/' + UNBROKEN }, { id: 'a2', group: '01', label: 'Logo SVG', done: false, link: '' }, { id: 'a3', group: '02', label: 'Access and credentials', done: false, link: '' }, { id: 'a4', group: '04', label: 'Source files', done: false, link: '' }],
    delivery: { driveShared: false, emailSent: false, pitchSent: false, followUpLeadCallbackAt: '' }, monthly: [], createdAt: monthsAgo(4, 5), archived: false },
  { _id: 'P12', leadId: 'L12', name: 'Content Kit retainer', kind: 'retainer', packageId: 'content-kit', stage: 'kickoff', stages: ['kickoff', 'delivered'], total: 0,
    invoices: [{ id: 'r1', amount: 250, dueAt: monthsAgo(2, 12), status: 'paid', ledgerId: 'lg12a', label: 'Month 1' }, { id: 'r2', amount: 250, dueAt: monthsAgo(1, 12), status: 'paid', ledgerId: 'lg12b', label: 'Month 2' }, { id: 'r3', amount: 250, dueAt: daysFrom(3), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Month 3' }, { id: 'r4', amount: 250, dueAt: daysFrom(33), status: 'sent', ledgerId: '', sentAt: NOW_ISO, note: '', label: 'Month 4' }],
    revisions: { max: 2, used: 0, log: [] }, plan: null, links: { drive: '' }, deliverables: [], delivery: { driveShared: false, emailSent: false, pitchSent: false, followUpLeadCallbackAt: '' },
    monthly: [{ month: dayKey(Date.now()).slice(0, 7), included: 8, delivered: 3, log: [{ at: NOW_ISO, count: 3, note: 'Three story graphics ' + UNBROKEN.slice(0, 30) }] }, { month: monthsAgo(1).slice(0, 7), included: 8, delivered: 8, log: [{ at: NOW_ISO, count: 8, note: 'Full month' }] }],
    retainer: { planId: 'content-kit', billDay: 12, startedAt: monthsAgo(2, 12) }, createdAt: monthsAgo(2, 12), archived: false },
  { _id: 'P13', leadId: 'L13', name: 'Brand Starter', kind: 'brand', packageId: 'brand-starter', stage: 'delivered', stages: ['kickoff', 'design', 'revisions', 'delivery', 'delivered'], total: 350,
    invoices: [{ id: 'f1', amount: 350, dueAt: '2026-11-02', status: 'paid', ledgerId: 'lg13', label: 'Full payment' }], revisions: { max: 2, used: 2, log: [] }, plan: null, links: { drive: 'https://drive.google.com/drive/folders/abc' },
    deliverables: [{ id: 'b1', group: '01', label: 'Logo PNG', done: true, link: '' }, { id: 'b2', group: '01', label: 'Logo SVG', done: true, link: '' }, { id: 'b3', group: '04', label: 'Source files', done: true, link: '' }],
    delivery: { driveShared: true, emailSent: true, pitchSent: false, followUpLeadCallbackAt: '' }, releasedAt: new Date(Date.now() - 6 * 864e5).toISOString(), monthly: [], createdAt: '2026-11-01', archived: false },
];
// Studio fixtures (Prompt 11): two shop orders (one rush), one client order, two packs, one review submission.
// Prompt 12 fixtures: two Stripe events (one unmatched), a health document with a stale scraper.
export const stripeEvents = [
  { id: 'evt_matched', type: 'charge.succeeded', amount: 200, currency: 'usd', customerEmail: 'p4@x.com', customerName: 'Lead Business 11', description: 'Launch Plan month 5', subscriptionId: 'sub_1', at: daysFrom(-1), matchedLeadId: 'L11', ledgerId: 'lg4', receivedAt: daysFrom(-1) },
  { id: 'evt_unmatched', type: 'invoice.paid', amount: 250, currency: 'usd', customerEmail: 'unknown.person@' + UNBROKEN.slice(0, 20).toLowerCase() + '.com', customerName: 'Unknown Person ' + UNBROKEN.slice(0, 20), description: 'Content Kit ' + UNBROKEN.slice(0, 20), subscriptionId: 'sub_2', at: NOW_ISO, matchedLeadId: '', ledgerId: '', receivedAt: NOW_ISO },
];
export const health = { enrichment: { lastScanAt: new Date(Date.now() - 6 * 3600e3).toISOString(), leadsScannedLast24h: 41, fieldsFilledLast24h: 97 }, scraper: { lastInsertAt: new Date(Date.now() - 50 * 3600e3).toISOString(), insertedLast24h: 0, insertedLast7d: 63 }, crons: { reminders: { lastRunAt: new Date(Date.now() - 9 * 60e3).toISOString(), checked: 3, sent: 1 }, daily: { lastRunAt: new Date(Date.now() - 5 * 3600e3).toISOString(), rolled: 1, cancelled: 0, extended: 1 } }, stripe: { lastWebhookAt: NOW_ISO, unmatched: 1 }, lastBackupAt: daysFrom(-3) };
export const orders = [
  { _id: 'O1', source: 'shop', status: 'new', submissionId: 'id0', leadId: '', customer: { name: 'Person 0 ' + UNBROKEN.slice(0, 20), email: 'a.very.long.email.address.that.goes.on@extremelylongdomainnamefortesting.com', phone: '(302) 555-0100' },
    items: [{ id: 'i1', productId: '', name: 'Logo Die-Cut Sticker', label: 'Qty 100, 3 in', qty: 100, options: {}, artworkLink: '', priceTotal: 100, quote: false }, { id: 'i2', productId: '', name: 'Custom Text Vinyl ' + UNBROKEN.slice(0, 30), label: '6 x 24', qty: 1, options: { color: 'White' }, artworkLink: 'https://example.com/' + UNBROKEN, priceTotal: null, quote: true }],
    subtotal: 100, rush: true, dueAt: daysFrom(2), notes: UNBROKEN, paid: null, createdAt: daysFrom(-1), archived: false },
  { _id: 'O2', source: 'shop', status: 'cut', submissionId: 'id4', leadId: '', customer: { name: 'Person 4', email: 'p4@x.com', phone: '' },
    items: [{ id: 'i3', productId: 'nfc-card', name: 'NFC card', label: '', qty: 2, options: {}, artworkLink: '', priceTotal: 50, quote: false }], subtotal: 50, rush: false, dueAt: daysFrom(5), notes: '', paid: { at: daysFrom(-2), ledgerId: '', amount: 50 }, createdAt: daysFrom(-3), archived: false },
  { _id: 'O3', source: 'client', status: 'delivered', leadId: 'L11', projectId: 'P11', customer: { name: 'Lead Business 11', email: '', phone: '' },
    items: [{ id: 'i4', productId: 'stickers-50', name: 'Stickers, 50 pack', label: '', qty: 1, options: {}, artworkLink: '', priceTotal: 40, quote: false }, { id: 'i5', productId: 'cards-250', name: 'Business cards, 250', label: '', qty: 1, options: {}, artworkLink: '', priceTotal: 35, quote: false }],
    subtotal: 75, rush: false, dueAt: daysFrom(-8), notes: '', paid: { at: daysFrom(-9), ledgerId: 'lg4', amount: 75 }, packaging: { polyBag: true, headerCard: false, usageGuide: false }, createdAt: daysFrom(-15), archived: false },
];
export const packs = [];
/* Concept sets (Concepts rebuild): the presentation fixture the scene audit
 * walks (S8: three directions with 1, 4 and 8 images, portrait, landscape
 * and square, sent to the booked lead L8, one change note in), a draft on
 * the client L11, a changes-requested set on L0, an approved round 2 on L3,
 * and an archived round 1 on L3. The public token is the one the audits and
 * scripts/concepts-endpoint-test.mjs know. */
export const CONCEPT_TOKEN = 'cncpTESTtoken0123456789abcdEF';
const IMG = { p: '/showcase/fixtures/portrait.svg', l: '/showcase/fixtures/wide.svg', s: '/showcase/fixtures/square.svg', f: '/showcase/fixtures/feed.svg', g: '/showcase/fixtures/logo.svg' };
const item = (id, image, kind, caption = '', order = 0) => ({ id, kind, image, caption, order });
export const sets = [
  { _id: 'S8', leadId: 'L8', title: 'Three directions for the new look', round: 1, intro: 'Each one comes from what you told me on the call: clean, trustworthy, and easy to read on the side of a van. ' + UNBROKEN.slice(0, 24), status: 'viewed', archived: false,
    directions: [
      { id: 'dA', name: 'Warm and hand drawn', rationale: 'A friendlier mark for a business people invite onto their driveway. One image, so the beat is short.', order: 0, items: [item('iA1', IMG.p, 'logo', 'The primary mark', 0)] },
      { id: 'dB', name: 'Clean and geometric', rationale: 'Sharper and more modern. Reads at a distance and on a dark van, and it scales down to a favicon without losing its shape.', order: 1,
        items: [item('iB1', IMG.l, 'logo', 'Wordmark on dark', 0), item('iB2', IMG.s, 'board', 'Colours and type', 1), item('iB3', IMG.p, 'mockup', 'On the van', 2), item('iB4', IMG.f, 'social', 'Instagram grid ' + UNBROKEN.slice(0, 30), 3)] },
      { id: 'dC', name: 'Bold badge', rationale: 'A badge that works as a sticker, a stamp and a profile picture.', order: 2,
        items: [item('iC1', IMG.s, 'logo', 'The badge', 0), item('iC2', IMG.g, 'logo', 'One colour', 1), item('iC3', IMG.p, 'mockup', 'Shirt', 2), item('iC4', IMG.l, 'mockup', 'Van side', 3), item('iC5', IMG.f, 'social', 'Profile', 4), item('iC6', IMG.s, 'print', 'Business card', 5), item('iC7', IMG.p, 'web', 'Homepage', 6), item('iC8', IMG.l, 'other', '', 7)] },
    ],
    feedback: [{ at: new Date(Date.now() - 2 * 3600e3).toISOString(), directionId: 'dB', action: 'change', name: 'Sam', note: 'Love it, but can the blue be closer to the van wrap? ' + UNBROKEN.slice(0, 20) }],
    approvedDirectionId: '', approvedAt: '', projectId: '', token: CONCEPT_TOKEN, tokenCreatedAt: daysFrom(-3), sentAt: daysFrom(-3), lastViewedAt: new Date(Date.now() - 2 * 3600e3).toISOString(), createdAt: daysFrom(-4), updatedAt: daysFrom(-1) },
  { _id: 'S11', leadId: 'L11', title: '', round: 1, intro: '', status: 'draft', archived: false,
    directions: [{ id: 'dD', name: 'Menu board refresh', rationale: '', order: 0, items: [item('iD1', IMG.s, 'board', '', 0), item('iD2', '', 'other', 'A broken link', 1)] }],
    feedback: [], approvedDirectionId: '', approvedAt: '', projectId: 'P11', token: 'cncpDRAFTtoken0123456789abcd', tokenCreatedAt: daysFrom(-1), sentAt: '', lastViewedAt: '', createdAt: daysFrom(-1), updatedAt: daysFrom(-1) },
  { _id: 'S0', leadId: 'L0', title: 'Logo directions', round: 1, intro: 'Two ways to go.', status: 'changes', archived: false,
    directions: [{ id: 'dE', name: 'Serif', rationale: 'Classic.', order: 0, items: [item('iE1', IMG.g, 'logo', '', 0)] }, { id: 'dF', name: 'Sans', rationale: 'Modern.', order: 1, items: [item('iF1', IMG.g, 'logo', '', 0)] }],
    feedback: [{ at: daysFrom(-2), directionId: 'dE', action: 'change', name: 'Person 0', note: 'Serif but heavier.' }, { at: new Date(Date.now() - 26 * 3600e3).toISOString(), directionId: '', action: 'note', name: 'Person 0', note: 'Also the phone number on the card is old.' }],
    approvedDirectionId: '', approvedAt: '', projectId: '', token: 'cncpCHANGEtoken0123456789abc', tokenCreatedAt: daysFrom(-5), sentAt: daysFrom(-5), lastViewedAt: daysFrom(-2), createdAt: daysFrom(-6), updatedAt: daysFrom(-2) },
  { _id: 'S3b', leadId: 'L3', title: 'Round two', round: 2, intro: 'The serif, heavier, as asked.', status: 'approved', archived: false,
    directions: [{ id: 'dG', name: 'Serif, heavier', rationale: 'What you asked for.', order: 0, items: [item('iG1', IMG.g, 'logo', '', 0), item('iG2', IMG.s, 'mockup', '', 1)] }],
    feedback: [{ at: daysFrom(-1), directionId: 'dG', action: 'approve', name: 'Lead Business 3', note: 'Perfect.' }],
    approvedDirectionId: 'dG', approvedAt: daysFrom(-1), projectId: '', token: 'cncpAPPROVEDtoken0123456789a', tokenCreatedAt: daysFrom(-3), sentAt: daysFrom(-3), lastViewedAt: daysFrom(-1), createdAt: daysFrom(-3), updatedAt: daysFrom(-1) },
  { _id: 'S3a', leadId: 'L3', title: 'Logo directions', round: 1, intro: '', status: 'changes', archived: true,
    directions: [{ id: 'dH', name: 'Serif', rationale: '', order: 0, items: [item('iH1', IMG.g, 'logo', '', 0)] }],
    feedback: [{ at: daysFrom(-4), directionId: 'dH', action: 'change', name: 'Lead Business 3', note: 'Heavier.' }],
    approvedDirectionId: '', approvedAt: '', projectId: '', token: 'cncpARCHIVEDtoken0123456789a', tokenCreatedAt: daysFrom(-8), sentAt: daysFrom(-8), lastViewedAt: daysFrom(-4), createdAt: daysFrom(-9), updatedAt: daysFrom(-3) },
  /* Review each (Concepts review job): four items on one lead, three that need a decision and a mood board for reference. Four states of the same set on four leads: nothing answered
   * (L12, token cncpREVIEWtoken0123456789abc), partly answered (L13), all answered but not sent (L14), sent (L10, a client with a project, so Log as a round has somewhere to land). */
  ...[['L12', 'cncpREVIEWtoken0123456789abc', 'sent', 0], ['L13', 'cncpPARTLYtoken0123456789abcd', 'viewed', 2], ['L14', 'cncpALLINtoken01234567890abcde', 'viewed', 3], ['L10', 'cncpSUBMITTEDtoken0123456789ab', 'changes', 3]].map(([leadId, token, status, answered]) => {
    const need = [['rA', 'Logo', 'The primary mark', IMG.g, 'logo'], ['rB', 'Business card', 'Front and back', IMG.l, 'mockup'], ['rC', 'Homepage', 'The first screen', IMG.p, 'web']];
    const ans = [{ status: 'approved', note: '', decidedAt: daysFrom(-1) }, { status: 'changes', note: 'Can the phone number be bigger? ' + UNBROKEN.slice(0, 18), decidedAt: daysFrom(-1) }, { status: 'approved', note: '', decidedAt: daysFrom(-1) }];
    const directions = [
      ...need.map(([id, name, cap, img, kind], i) => ({ id, name, rationale: `${name} for the new look. ` + (i === 0 ? 'A friendlier mark for a business people invite onto their driveway.' : 'Built from the same colors so the three sit together.'), order: i, needsDecision: true,
        items: [item(id + '1', img, kind, cap, 0), ...(i === 1 ? [item(id + '2', IMG.s, 'mockup', 'The back', 1)] : [])], ...(i < answered ? { decision: ans[i] } : {}) })),
      { id: 'rD', name: 'Mood board', rationale: 'Where the colors and the feel came from. Nothing to decide here.', order: 3, needsDecision: false, items: [item('rD1', IMG.f, 'board', 'Reference', 0)] },
    ];
    const submitted = leadId === 'L10';
    return { _id: 'SR' + leadId, leadId, title: 'Your brand, three pieces', round: 1, intro: 'Take a look at each one.', status, archived: false, approvalMode: 'review', allowPass: leadId !== 'L12', directions,
      feedback: submitted ? [{ at: daysFrom(-1), directionId: '', action: 'submit', name: 'Sam', note: '' }] : [], submissions: submitted ? [{ id: 'sub1', at: daysFrom(-1), name: 'Sam', status: 'changes', answers: need.map(([id, name], i) => ({ directionId: id, name, ...ans[i] })) }] : [], submittedAt: submitted ? daysFrom(-1) : '',
      approvedDirectionId: '', approvedAt: '', projectId: '', token, tokenCreatedAt: daysFrom(-3), sentAt: daysFrom(-3), lastViewedAt: daysFrom(-1), createdAt: daysFrom(-4), updatedAt: daysFrom(-1) };
  }),
];
/* What /api/concepts?token= answers with for a set: the exact public shape. */
export const publicConceptSet = (s) => {
  const lead = leads.find(l => String(l._id) === String(s.leadId));
  const review = s.approvalMode === 'review';
  return {
    client: { displayName: lead?.showcase?.displayName || lead?.business || 'Client' },
    back: lead?.portal?.token ? `/c/${lead.portal.token}` : '',
    set: { title: s.title, round: s.round, intro: s.intro, status: s.status, approvedDirectionId: s.approvedDirectionId, approvalMode: review ? 'review' : 'pick', allowPass: review && s.allowPass === true, submittedAt: review ? (s.submittedAt || '') : '' },
    directions: s.directions.map(d => ({ id: d.id, name: d.name, rationale: d.rationale, needsDecision: !review || d.needsDecision !== false, decision: review && d.needsDecision !== false && d.decision ? { status: d.decision.status, note: d.decision.note || '', decidedAt: d.decision.decidedAt || '' } : null, items: d.items.map(it => ({ id: it.id, kind: it.kind, image: it.image, caption: it.caption })) })),
    feedback: s.feedback.map(f => ({ at: f.at, directionId: f.directionId, action: f.action, name: f.name })),
  };
};

export const leads = Array.from({ length: 19 }, (_, i) => ({
  ...(i === 8 || i === 9 ? BOOKED_EXTRA : {}),
  _id: 'L' + i,
  business: i === 0 ? LONG : i === 1 ? UNBROKEN : `Lead Business ${i}`,
  industry: 'Auto Detailing', area: 'Wilmington DE',
  descriptor: 'A local business with strong reviews.',
  phone: i % 3 === 2 ? '' : i === 5 ? '(302) 555-0114' : `(302) 555-01${10 + i}`, // i=5 duplicates i=4 (merge modal)
  enrichment: i % 2 ? { lastScanAt: new Date(Date.now() - (i > 6 ? 20 : 2) * 864e5).toISOString(), scanCount: i } : undefined,
  callbackAt: i === 1 ? new Date(Date.now() + 2 * 3600e3).toISOString() : i === 6 ? new Date(Date.now() - 26 * 3600e3).toISOString() : undefined,
  sourceId: i > 9 && i < 16 ? 'gm:' + i : undefined,
  listId: ({ L0: 'LS1', L3: 'LS1', L4: 'LS1', L10: 'LS1', L13: 'LS1', L15: 'LS1', L7: 'LS2', L1: 'LS2' })['L' + i] || '', // the dial list each lead is on
  phoneNote: '', askFor: 'Damian', bestWindow: 'Before 8am or after 5pm',
  email: i === 8 || i % 2 ? `owner${i}@example.com` : '', // CRM revamp, step 6: the send modal needs one; the even ones show the add-an-email path
  priority: ['hot', 'warm', 'cold'][i % 3], callStatus: ['not-called', 'callback', 'booked', 'no', 'no-answer'][i % 5],
  angle: 'Their reviews carry them but the site is a dead link, show them what they lose. '.repeat(3),
  notes: i === 1 ? 'WARNING do not mention the old owner ' + UNBROKEN : 'Friendly front desk.',
  socials: { instagram: 'https://instagram.com/x', website: 'https://example.com' },
  beforeYouDial: ['Open socials'], objections: [{ say: 'How much?', respond: 'Concepts first.' }],
  script: { confirm: 'Hey', intro: 'Hi', homework: 'Saw you', question: 'Who handles it?', likelyAnswers: [], hook: 'Free concepts', ask: '15 min?' },
  close: { lockIt: 'Lock', ifNo: 'Ok', noAnswer: 'Retry' },
  afterCall: {}, intel: { accomplishments: [], gaps: [], dropLines: [] },
  callLog: i === 9 || i === 8
    /* L8 (booked, the meeting ahead) and L9 (a deal by now) are the leads Billy booked (Billy's Call Room): his calls carry by: 'billy', the booking carries his notes. */
    ? [{ at: '2026-08-05T14:22:00Z', outcome: 'no-answer', note: 'Rang out ' + UNBROKEN.slice(0, 60), meeting: '', email: '' }, { at: new Date(Date.now() - 3 * 864e5).toISOString(), outcome: 'no-answer', note: 'Left a voicemail.', meeting: '', email: '', by: 'billy' }, { at: new Date(Date.now() - 864e5).toISOString(), outcome: 'booked', note: 'Wants a new sign before spring. Her brother decides with her. ' + UNBROKEN.slice(0, 40), meeting: '', email: '', by: 'billy' }]
    : [{ at: '2026-08-05T14:22:00Z', outcome: 'no-answer', note: 'Rang out ' + UNBROKEN.slice(0, 60), meeting: '', email: '' }],
  ...(i === 9 || i === 8 ? { bookedBy: { who: 'billy', at: new Date(Date.now() - 864e5).toISOString() } } : {}),
  createdAt: new Date(Date.now() - i * 864e5).toISOString(),
  ...(PIPE_EXTRA[i] || {}),
}));

/* Dial lists (CRM revamp, step 3): the system list from the callbacks due
 * (L6 overdue, L1 today), a morning list part filled, a full list, and one
 * done yesterday. The leads on a hand list carry its id. */
export const lists = [
  { _id: 'LS0', name: 'Callbacks due', target: 500, window: 'any', leadIds: ['L6', 'L1'], status: 'open', system: true, scheduledFor: '', createdAt: daysFrom(-30), updatedAt: NOW_ISO },
  { _id: 'LS1', name: 'Tuesday morning ' + UNBROKEN.slice(0, 12), target: 6, window: 'morning', leadIds: ['L0', 'L3', 'L4', 'L10', 'L13', 'L15'], status: 'open', system: false, scheduledFor: '', createdAt: daysFrom(-2), updatedAt: NOW_ISO },
  { _id: 'LS2', name: 'Detailers, hot', target: 2, window: 'any', leadIds: ['L7', 'L1'], status: 'open', system: false, scheduledFor: daysFrom(1).slice(0, 10), createdAt: daysFrom(-1), updatedAt: NOW_ISO },
  { _id: 'LS3', name: 'Last week', target: 10, window: 'evening', leadIds: ['L3'], status: 'done', system: false, scheduledFor: '', createdAt: daysFrom(-9), updatedAt: daysFrom(-1) },
];

export const items = Array.from({ length: 13 }, (_, i) => ({
  _id: 'id' + i,
  type: i === 12 ? 'review' : i === 2 ? 'contact' : i === 6 ? 'other' : i % 4 === 0 ? 'shop-order' : 'start',
  projectType: 'Brand', name: 'Person ' + i,
  business: i === 0 ? LONG : i === 1 ? UNBROKEN : 'Business ' + i,
  email: i === 2 ? 'a.very.long.email.address.that.goes.on@extremelylongdomainnamefortesting.com' : `p${i}@x.com`,
  linkedLeadId: i === 3 ? 'L0' : undefined,
  referredBy: i === 3 ? { code: 'business-13', leadId: 'L13', business: 'Business 13' } : i === 5 ? { code: 'nobody-here', leadId: '', business: '' } : undefined,
  phone: '(302) 555-0100', status: ['new', 'contacted', 'replied', 'landed', 'denied'][i % 5],
  read: i % 2 === 0, notes: '', socials: {},
  fields: i === 12 ? { rating: 5, text: 'Rob nailed the logo. ' + UNBROKEN } : i === 2 ? { Message: 'Can you do a quick logo? ' + UNBROKEN } : { 'Business Description': UNBROKEN, Budget: '$600', 'What do you sell': 'Mobile detailing for busy people.\nSecond line of the answer.', Timeline: 'Two weeks' },
  createdAt: new Date(Date.now() - i * 864e5).toISOString(),
}));

export const json = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });

const wait = (ms) => new Promise(r => setTimeout(r, ms));
export const CALENDLY_EVENTS = [
  { uri: 'https://api.calendly.com/scheduled_events/abc', at: new Date(Date.now() + 3 * 3600e3).toISOString(), end: new Date(Date.now() + 3.5 * 3600e3).toISOString(), name: 'Unmatched Person ' + UNBROKEN.slice(0, 30), email: 'nobody@example.com', phone: '', eventType: 'Intro call', join: 'https://example.com/join' },
  { uri: 'https://api.calendly.com/scheduled_events/def', at: new Date(Date.now() + 26 * 3600e3).toISOString(), end: new Date(Date.now() + 26.5 * 3600e3).toISOString(), name: 'Lead Business 3', email: '', phone: '(302) 555-0113', eventType: 'Intro call', join: '' },
];
// Site Prompt 3 (Part 7): the public /api/showcase mock, derived from the
// same `leads` fixtures the admin Showcase tab/Landing screen audits use, so
// one set of fixtures (2 published clients, 1 draft, 3 testimonials) covers
// both the admin and the public pages. Mirrors api/showcase.js's own shape,
// simplified (no live-vs-override stat branching needed for a UI walk).
function publicClientOf(lead) {
  const sh = lead.showcase || {};
  const paletteOf = (b) => [b?.primary && { name: 'Primary', hex: b.primary }, ...((b?.colors || []).map((hex, i) => hex && { name: `Accent ${i + 1}`, hex }))].filter(Boolean);
  const typographyOf = (b) => [b?.fontDisplay && { family: b.fontDisplay, role: 'Display' }, b?.fontBody && { family: b.fontBody, role: 'Body' }].filter(Boolean);
  return {
    slug: sh.slug || '', displayName: sh.displayName || lead.business, type: sh.type || lead.industry || '', blurb: sh.blurb || '', cover: sh.cover || '', year: sh.year || '',
    // Site Prompt 7: one logo string (dark, then light, then the single
    // field the editor writes), and the instagram block, both mirroring
    // api/showcase.js's own shape.
    brand: { enabled: sh.brand?.enabled !== false, logo: sh.brand?.logo?.dark || sh.brand?.logo?.light || sh.logoUrl || '', palette: paletteOf(lead.brand), typography: typographyOf(lead.brand), images: sh.brand?.images || [], notes: sh.brand?.notes || '' },
    website: { enabled: sh.website?.enabled !== false, url: sh.website?.url || lead.links?.website || '', screenshots: sh.website?.screenshots || [], notes: sh.website?.notes || '' },
    instagram: {
      enabled: !!sh.instagram?.enabled, handle: (sh.instagram?.handle || '').replace(/^@+/, ''),
      url: sh.instagram?.url || lead.socials?.instagram || '', profileImage: sh.instagram?.profileImage || '',
      posts: (sh.instagram?.posts || []).slice(0, 9),
      highlights: (sh.instagram?.highlights || []).slice(0, 10),
      notes: sh.instagram?.notes || '',
    },
    cards: { enabled: sh.cards?.enabled !== false, front: sh.cards?.front || '', back: sh.cards?.back || '', notes: sh.cards?.notes || '' },
    print: { enabled: sh.print?.enabled !== false, items: sh.print?.items || [], notes: sh.print?.notes || '' },
    featured: sh.featured || { landing: false, logoStrip: false, work: false, order: 0 },
    // Review links: approved and consented, or typed and published, newest first (src/lib/reviewPublic.js, the same rule api/showcase.js runs).
    testimonials: (lead.reviews?.testimonials || []).filter(isPublicTestimonial).sort(newestFirst).map(publicCard),
    socials: { instagram: lead.socials?.instagram || null, facebook: lead.socials?.facebook || null, website: lead.socials?.website || null },
    // The review prompt: /review/<slug> reads this to offer Google after a
    // four or five star review.
    googleReview: lead.reviews?.googleLink || '',
  };
}
export const SHOWCASE_PUBLISHED = leads.filter(l => l.showcase?.published);
export const SHOWCASE_CLIENTS = SHOWCASE_PUBLISHED.map(publicClientOf).sort((a, b) => (a.featured.order || 0) - (b.featured.order || 0));
/* Review links: the landing's cards come from every client with a featured, public testimonial, published showcase or not; the link only when published. */
const brandHexOf = (lead) => { const b = lead?.brand || {}; for (const c of [b.primary, ...(Array.isArray(b.colors) ? b.colors : [])]) { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c ?? '').trim()); if (m) return `#${(m[1].length === 3 ? m[1].split('').map(x => x + x).join('') : m[1]).toLowerCase()}`; } return ''; };
export const SHOWCASE_TESTIMONIALS = leads.flatMap(l => (l.reviews?.testimonials || []).filter(isFeaturedTestimonial).map(t => ({ ...publicCard(t), business: l.showcase?.displayName || l.business, slug: l.showcase?.published && l.showcase?.slug ? l.showcase.slug : '', logo: l.showcase?.brand?.logo?.dark || l.showcase?.brand?.logo?.light || l.showcase?.logoUrl || '', brandHex: brandHexOf(l) }))).sort(newestFirst);
export const SHOWCASE_AVERAGE = averageRatingStat(leads.flatMap(l => l.reviews?.testimonials || []), 5);
export const SHOWCASE_PAYLOAD = {
  clients: SHOWCASE_CLIENTS,
  landing: {
    logoStrip: SHOWCASE_CLIENTS.filter(c => c.featured.logoStrip).map(c => ({ slug: c.slug, displayName: c.displayName, logo: c.brand.logo || '' })),
    work: SHOWCASE_CLIENTS.filter(c => c.featured.work).map(c => ({ slug: c.slug, displayName: c.displayName, type: c.type, blurb: c.blurb, cover: c.cover })),
    testimonials: SHOWCASE_TESTIMONIALS.filter((t, i) => i < 6),
    // Review links: the average follows the rule over the fixture testimonials (three public ratings here), the rest stay typed.
    stats: { clientsServed: 4, projectsDelivered: 3, averageRating: SHOWCASE_AVERAGE.value ?? 5, years: 3 },
  },
};

// Site Prompt 2 (Part 3): the landing settings document, same shape api/_routes/settings.js's landingShape() returns.
export const LANDING_DOC = { stats: { toggles: { clientsServed: true, projectsDelivered: true, averageRating: true, years: true }, overrides: { years: 3 } } };
/* Quotes (the Quotes page): four quotes across the statuses (none for L8 or L3, whose old builder path must open a new one), and one saved item. */
const qLine = (kind, id, label, listUnit, extra = {}) => ({ kind, id, label, qty: 1, unit: listUnit, listUnit, free: false, ...extra });
export const QUOTES = [
  { _id: 'QT1', number: 'Q-0004', leadId: 'L11', business: 'Lead Business 11', person: 'Sam', status: 'sent', lines: [qLine('item', 'logo', 'Logo (primary and mark)', 250, { unit: 200 }), qLine('print', 'cards-250', 'Business cards, 250', 35, { qty: 2, unit: 0, free: true }), { kind: 'custom', id: 'c1', label: 'Yard signs', qty: 10, unit: 12.5, free: false, cost: 4.25, supplierUrl: 'https://signs.example/order', note: 'Two sided' }], retainerPitch: true, note: 'Signs ship in a week.', privateNote: 'Margin is fine at ten.', validDays: 30, emailLogId: '', by: { who: 'rob', at: NOW_ISO }, sentAt: NOW_ISO, decidedAt: '', deleted: false, createdAt: daysFrom(-2), updatedAt: daysFrom(-1) },
  { _id: 'QT2', number: 'Q-0003', leadId: 'L5', business: 'Lead Business 5', person: 'Sam', status: 'draft', lines: [qLine('package', 'brand-starter', 'Brand Starter', 350)], retainerPitch: true, note: '', privateNote: '', validDays: 30, emailLogId: '', by: { who: 'rob', at: NOW_ISO }, sentAt: '', decidedAt: '', deleted: false, createdAt: daysFrom(-4), updatedAt: daysFrom(-4) },
  { _id: 'QT3', number: 'Q-0002', leadId: 'L12', business: 'Lead Business 12', person: 'Sam', status: 'accepted', lines: [qLine('item', 'one-page-site', 'One page site', 400), qLine('item', 'google-business', 'Google Business setup', 75)], retainerPitch: false, note: '', privateNote: '', validDays: 14, emailLogId: '', by: { who: 'rob', at: NOW_ISO }, sentAt: daysFrom(-9), decidedAt: daysFrom(-7), deleted: false, createdAt: daysFrom(-10), updatedAt: daysFrom(-7) },
  { _id: 'QT4', number: 'Q-0001', leadId: 'L2', business: 'Lead Business 2', person: 'Sam', status: 'declined', lines: [qLine('item', 'logo', 'Logo (primary and mark)', 250)], retainerPitch: true, note: '', privateNote: '', validDays: 30, emailLogId: '', by: { who: 'rob', at: NOW_ISO }, sentAt: daysFrom(-20), decidedAt: daysFrom(-15), deleted: false, createdAt: daysFrom(-21), updatedAt: daysFrom(-15) },
];
export const QUOTE_ITEMS = [{ id: 's1', label: 'Yard signs, 18 x 24', unit: 12.5, cost: 4.25, supplierUrl: 'https://signs.example/order' }];
export const SETTINGS_DOC = { quoteItems: QUOTE_ITEMS, prefs: { pushEnabled: true, emailEnabled: true }, dashboard: { dailyCallTarget: 25 }, notifications: { readIds: [], lastSeenAt: null, snoozedUntil: {}, reminders: { meetings: true, callbacks: true, bills: true, reviews: true } }, profile: { name: 'Rob', businessHours: { start: '09:00', end: '17:00' } }, health, emails: { intro: true, onboarding: true, invoice: true, delivery: false }, stripe: { configured: true, webhookConfigured: false, lastWebhookAt: NOW_ISO, unmatched: 1 }, cron: { configured: true }, calendly: { configured: true }, reminders: { configured: true, push: true }, landing: LANDING_DOC };

/* Client docs (docs job): a few docs on L11 (one pinned, one with a long title that wraps to two lines, one holding every block type), one on L12,
 * none on the others (L13 is the empty state), a saved template, and the same handler the real route has in miniature (list without blocks,
 * one with blocks, create, patch, delete and restore, purge, templates). A page gets its own copy (docsStore), so one audit's writes never reach another. */
const DOC_IMG = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
const tx = (t, extra = {}) => ({ t, ...extra });
const blk = (id, type, extra = {}) => ({ id, type, ...extra });
export const DOCS_ALL_BLOCKS = [
  blk('b1', 'h1', { runs: [tx('Project brief')] }), blk('b2', 'p', { runs: [tx('A new logo and a one page site for the cafe. '), tx('Bold bit', { b: 1 }), tx(' and '), tx('italic bit', { i: 1 }), tx(' and '), tx('a link', { a: 'https://example.com/menu' }), tx('.')] }),
  blk('b3', 'h2', { runs: [tx('What they need')] }), blk('b4', 'ul', { runs: [tx('Logo and a mark')] }), blk('b5', 'ul', { runs: [tx('A one page site')] }),
  blk('b6', 'ol', { runs: [tx('Concepts first')] }), blk('b7', 'ol', { runs: [tx('Then the site')] }),
  blk('b8', 'check', { runs: [tx('Deposit paid')], checked: true }), blk('b9', 'check', { runs: [tx('Menu photos sent')], checked: false }),
  blk('b10', 'quote', { runs: [tx('We want it to feel like the neighbourhood.')] }), blk('b11', 'divider'),
  blk('b14', 'ref', { ref: { kind: 'concept', id: 'S11' }, label: 'Concepts' }), blk('b15', 'ref', { ref: { kind: 'project', id: 'P11' }, label: 'Launch Plan' }),
  blk('b16', 'ref', { ref: { kind: 'task', id: 'tkL11a2' }, label: 'Make graphics' }), blk('b17', 'ref', { ref: { kind: 'invoice', id: 'm2' }, label: 'Month 2 of 6' }), blk('b18', 'ref', { ref: { kind: 'file', id: 'a1' }, label: 'Logo PNG' }),
  blk('b12', 'link', { url: 'https://example.com/inspiration', text: 'Inspiration board' }), blk('b13', 'image', { url: DOC_IMG, alt: 'Storefront' }),
];
const docAt = (id, leadId, type, title, over = {}) => ({ _id: id, leadId, template: false, projectId: '', type, title, pinned: false, blocks: [blk(`${id}p`, 'p', { runs: [tx(`Notes for ${title}.`)] })], deleted: false, createdAt: '2026-09-20T10:00:00.000Z', updatedAt: '2026-10-03T10:00:00.000Z', ...over });
export const DOCS = [
  docAt('DOC1', 'L11', 'brief', 'Project brief', { pinned: true, blocks: DOCS_ALL_BLOCKS, updatedAt: '2026-10-04T08:00:00.000Z' }),
  docAt('DOC2', 'L11', 'call-notes', 'Call notes with the owner about the new storefront signage and the opening weekend plan for next month', { updatedAt: '2026-10-04T06:00:00.000Z' }),
  docAt('DOC3', 'L11', 'contract', 'Contract', { updatedAt: '2026-10-02T10:00:00.000Z' }),
  docAt('DOC4', 'L11', 'delivery', 'Delivery notes', { updatedAt: '2026-09-30T10:00:00.000Z' }),
  docAt('DOC5', 'L11', 'brand-notes', 'Brand notes', { updatedAt: '2026-09-28T10:00:00.000Z' }),
  docAt('DOC6', 'L12', 'general', 'Meeting notes', { updatedAt: '2026-10-01T10:00:00.000Z' }),
  docAt('DOCE', 'L14', 'general', 'Untitled', { blocks: [], updatedAt: '2026-10-02T09:00:00.000Z' }),
  docAt('DOCT1', '', 'brief', 'My intake', { template: true, blocks: [blk('t1', 'h1', { runs: [tx('Intake for [client name]')] }), blk('t2', 'p', { runs: [tx('[what they need]')] })] }),
];
const metaOfDoc = (d) => { const { blocks, ...rest } = d; return { ...rest, text: (blocks || []).map(b => (b.runs || []).map(r => r.t).join('') || b.label || b.text || b.alt || '').join(' '), blockCount: (blocks || []).length }; };
export const docsStore = (seed = DOCS) => JSON.parse(JSON.stringify(seed));
/** The route in miniature: { status, body } for one request against one store. */
export function docsHandler(store, method, query, body) {
  const live = (d) => !d.deleted && !d.template;
  if (method === 'GET') {
    if (query.id) { const d = store.find(x => x._id === query.id); return d ? { status: 200, body: { item: d } } : { status: 404, body: { error: 'not found' } }; }
    if (query.templates) return { status: 200, body: { items: store.filter(d => d.template && !d.deleted), prefs: { hidden: [], order: [] } } };
    if (query.deleted) return { status: 200, body: { items: store.filter(d => d.deleted && !d.template).map(metaOfDoc) } };
    return { status: 200, body: { items: store.filter(d => live(d) && (!query.leadId || d.leadId === query.leadId)).map(metaOfDoc).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) } };
  }
  const now = new Date().toISOString();
  if (method === 'POST') {
    const item = { _id: `DOCN${store.length + 1}`, leadId: body.template ? '' : String(body.leadId || ''), template: body.template === true, projectId: body.projectId || '', type: body.type || 'general', title: String(body.title || 'Untitled').slice(0, 160), pinned: false, blocks: Array.isArray(body.blocks) ? body.blocks : [], deleted: false, createdAt: now, updatedAt: now };
    store.push(item);
    return { status: 200, body: { ok: true, item } };
  }
  if (method === 'PATCH') {
    if (body.prefs) return { status: 200, body: { ok: true } };
    const d = store.find(x => x._id === body.id);
    if (!d) return { status: 404, body: { error: 'not found' } };
    if (body.restore) { d.deleted = false; return { status: 200, body: { ok: true } }; }
    for (const k of ['title', 'type', 'projectId', 'pinned', 'blocks']) if (k in (body.set || {})) d[k] = body.set[k];
    if (['blocks', 'title', 'type'].some(k => k in (body.set || {}))) d.updatedAt = now;
    return { status: 200, body: { ok: true, updatedAt: d.updatedAt } };
  }
  if (method === 'DELETE') {
    const i = store.findIndex(x => x._id === body.id);
    if (i < 0) return { status: 404, body: { error: 'not found' } };
    if (body.purge || store[i].template) store.splice(i, 1); else store[i].deleted = true;
    return { status: 200, body: { ok: true } };
  }
  return { status: 405, body: { error: 'method not allowed' } };
}
/* Sticky notes (stickies job): Rob's private notes over the route in miniature (api/_routes/stickies.js), one store per page.
 * The seed: one note on L8's meeting today (BOOKED_EXTRA's 16:30, the instant the route and src/lib/stickies.js compute in New
 * York), two loose notes, and one done note (in the Stickies page's Filter sheet). Pinned 0, Attached 1, Loose 2. A pinned note is on
 * the screen of every page (desktop job, part 6), so none is in the seed every audit reads: STICKIES_ON is the seed with two there, one
 * open and one folded, and a state or a test that wants them asks for it (opts.stickies). */
const NY_PARTS = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** A lead's meeting start as the ISO instant a sticky on it carries (its date and time in New York, 09:00 with no time), '' without a date. */
export function stickyMeetingAt(meeting) {
  const date = String(meeting?.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const time = /^\d{2}:\d{2}$/.test(String(meeting?.time || '')) ? meeting.time : '09:00';
  const [y, m, d] = date.split('-').map(Number); const [h, min] = time.split(':').map(Number);
  const want = Date.UTC(y, m - 1, d, h, min, 0);
  let guess = want;
  for (let i = 0; i < 3; i++) {
    const o = {}; for (const p of NY_PARTS.formatToParts(new Date(guess))) if (p.type !== 'literal') o[p.type] = Number(p.value);
    const diff = want - Date.UTC(o.year, o.month - 1, o.day, o.hour === 24 ? 0 : o.hour, o.minute, o.second);
    if (!diff) break;
    guess += diff;
  }
  return new Date(guess).toISOString();
}
export const STICKY_LEAD = 'L8';
export const STICKIES = () => {
  const at = (minsAgo) => new Date(Date.now() - minsAgo * 60e3).toISOString();
  const note = (_id, text, over) => ({ _id, text, color: 'yellow', leadId: null, meetingAt: null, pinned: false, doneAt: null, deletedAt: null, createdAt: at(300), updatedAt: at(60), ...over });
  return [
    note('5f00000000000000000057a1', 'Ask about the Staples ZIP before the call', { leadId: STICKY_LEAD, meetingAt: stickyMeetingAt(leads[8].meeting), updatedAt: at(20) }),
    note('5f00000000000000000057a2', 'Printer callback (302) 555-0199', { color: 'blue', updatedAt: at(40) }),
    note('5f00000000000000000057a3', 'Order more business cards', { color: 'pink', updatedAt: at(90) }),
    note('5f00000000000000000057a4', 'Old thought, done with', { color: 'gray', doneAt: at(120), updatedAt: at(120) }),
  ];
};
export const STICKIES_ON = () => STICKIES().map((s, i) => (i === 1 ? { ...s, pinned: true, place: { x: 0.86, y: 0.35, folded: true } } : i === 2 ? { ...s, pinned: true, place: { x: 1, y: 1, folded: false } } : s));
export const stickiesStore = (seed = STICKIES()) => JSON.parse(JSON.stringify(seed));
/** The route's rule for a place: x and y from 0 to 1, else the corner; folded only when it is true. */
export const stickyPlace = (v) => { const ok = (n) => typeof n === 'number' && n >= 0 && n <= 1; const r = (n) => Math.round(n * 1e4) / 1e4; return { ...(v && ok(v.x) && ok(v.y) ? { x: r(v.x), y: r(v.y) } : { x: 1, y: 1 }), folded: v?.folded === true }; };
const STICKY_COLOR_IDS = ['yellow', 'pink', 'blue', 'green', 'gray'];
/** The route in miniature: { status, body } for one request against one store (views, lead and meeting filters, POST, PATCH,
 *  PATCH ?a=restore, the soft DELETE). */
export function stickiesHandler(store, method, query = {}, body = {}) {
  const now = new Date().toISOString();
  const clean = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 2000);
  const pick = (b = {}) => {
    const out = {};
    if ('text' in b) out.text = clean(b.text);
    if ('color' in b) out.color = STICKY_COLOR_IDS.includes(b.color) ? b.color : 'yellow';
    if ('pinned' in b) out.pinned = b.pinned === true;
    if ('place' in b) out.place = stickyPlace(b.place);
    if ('done' in b) out.doneAt = b.done === true ? now : null;
    if (b.done === true) out.pinned = false;
    if ('leadId' in b) out.leadId = b.leadId ? String(b.leadId) : null;
    if ('meetingAt' in b) out.meetingAt = b.meetingAt ? new Date(b.meetingAt).toISOString() : null;
    if ('leadId' in out && !('meetingAt' in out)) out.meetingAt = null;
    return out;
  };
  if (method === 'GET') {
    const view = query.view || 'all';
    let items = view === 'deleted' ? store.filter(s => s.deletedAt && s.text) : store.filter(s => !s.deletedAt);
    if (view === 'attached') items = items.filter(s => s.leadId && !s.doneAt);
    if (view === 'loose') items = items.filter(s => !s.leadId && !s.doneAt);
    if (view === 'done') items = items.filter(s => s.doneAt);
    if (query.lead) items = items.filter(s => s.leadId === query.lead);
    if (query.meeting) items = items.filter(s => s.meetingAt && Date.parse(s.meetingAt) === Date.parse(query.meeting));
    return { status: 200, body: { items: [...items].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) } };
  }
  const full = (but) => store.filter(s => s.pinned && !s.doneAt && !s.deletedAt && s._id !== but).length >= 5;
  if (method === 'POST') {
    const out = pick(body);
    if (out.pinned && full()) return { status: 409, body: { error: 'five is the most on screen' } };
    const item = { _id: `5f0000000000000000005${String(store.length + 100).padStart(3, '0')}`, text: out.text || '', color: out.color || 'yellow', leadId: out.leadId || null, meetingAt: out.meetingAt || null, pinned: !!out.pinned, ...(out.place ? { place: out.place } : {}), doneAt: out.doneAt || null, deletedAt: null, createdAt: now, updatedAt: now };
    store.push(item);
    return { status: 200, body: { ok: true, item } };
  }
  const s = store.find(x => x._id === body.id);
  if (method === 'PATCH') {
    if (query.a === 'restore') { if (!s || !s.deletedAt) return { status: 404, body: { error: 'not found' } }; if (body.set?.place) s.place = stickyPlace(body.set.place); if (body.set?.pinned === true && !full(s._id)) s.pinned = true; s.deletedAt = null; s.updatedAt = now; return { status: 200, body: { ok: true } }; }
    if (!s || s.deletedAt) return { status: 404, body: { error: 'not found' } };
    const set = pick(body.set || {});
    if (!Object.keys(set).length) return { status: 400, body: { error: 'nothing to update' } };
    if (set.pinned && !s.pinned && full(s._id)) return { status: 409, body: { error: 'five is the most on screen' } };
    Object.assign(s, set, { updatedAt: now });
    return { status: 200, body: { ok: true, set: { ...set, updatedAt: now } } };
  }
  if (method === 'DELETE') {
    if (!s || s.deletedAt) return { status: 404, body: { error: 'not found' } };
    s.deletedAt = now; s.pinned = false; s.updatedAt = now;
    return { status: 200, body: { ok: true } };
  }
  return { status: 405, body: { error: 'method not allowed' } };
}
/** Every mocked admin GET payload by resource name (the mock HTTP server serves these too). */
/* Billy on Rob's side (Settings > Team > Billy, his day, the home card): what GET /api/admin/team answers, never a hash, a salt or a version. */
export const TEAM_BILLY = () => ({ id: 'billy', exists: true, name: 'Billy', email: 'billy@example.com', hasPasscode: true, canSignIn: true, moveOffRobLists: true, openTimes: { source: 'hours', eventType: '', eventTypeName: '', hours: { days: [1, 2, 3, 4, 5], start: '10:00', end: '16:00' } }, prefs: { booked: true, session: false }, lastSeenAt: new Date(Date.now() - 7 * 60e3).toISOString(), passcodeSetAt: new Date(Date.now() - 5 * 864e5).toISOString(), pausedAt: '' });
const tRow = (i, minsAgo, kind, business, detail = {}, leadIds = ['L3']) => ({ id: `TA${i}`, at: new Date(Date.now() - minsAgo * 60e3).toISOString(), who: 'billy', kind, leadIds, business, detail, undone: [] });
export const TEAM_DAY = () => ({
  range: 'today',
  rows: [
    tRow(1, 12, 'booked', 'Lead Business 9', { outcome: 'booked', at: new Date(Date.now() + 2 * 864e5).toISOString(), note: 'Wants a new sign before spring.' }, ['L9']),
    tRow(2, 25, 'call', 'Lead Business 4', { outcome: 'callback', note: 'Call after lunch', callbackAt: new Date(Date.now() + 864e5).toISOString() }, ['L4']),
    tRow(3, 40, 'call', LONG, { outcome: 'no-answer', note: 'Left a voicemail.', voicemail: true }, ['L0']),
    tRow(4, 55, 'sort', '3 leads', { op: 'decline', reason: 'has-site', note: 'All three have new sites', before: [{ id: 'L11', business: 'Lead Business 11', stage: 'lead' }, { id: 'L12', business: UNBROKEN, stage: 'triage' }, { id: 'L14', business: 'Lead Business 14', stage: 'lead' }] }, ['L11', 'L12', 'L14']),
    tRow(5, 70, 'sort', 'Lead Business 13', { op: 'accept', list: 'Dover shops' }, ['L13']),
    tRow(6, 90, 'sort', 'Dover shops', { op: 'new-list', list: 'Dover shops', added: 12, calls: 'billy' }, []),
    tRow(7, 110, 'contact', 'Lead Business 7', { fields: ['phone'] }, ['L7']),
    tRow(8, 130, 'session', 'Dover shops', { list: 'Dover shops', calls: 14, talked: 6, booked: 1, callbacks: 2, noAnswer: 7, notInterested: 1 }, []),
  ],
  stats: { calls: 14, talked: 6, booked: 1, callbacks: 2 },
  billy: { exists: true, name: 'Billy' },
});

export const PAYLOADS = {
  submissions: () => ({ items, unread: 3, total: items.length, counts: {}, typeCounts: {}, series: [{ total: 2, landed: 1 }, { total: 5, landed: 0 }] }),
  /* A healthy install on every request: the reminders job ran seconds ago (so the red cron alarm stays away), one device is subscribed. */
  settings: () => ({ ...SETTINGS_DOC, health: { ...SETTINGS_DOC.health, crons: { ...SETTINGS_DOC.health.crons, reminders: { ...SETTINGS_DOC.health.crons.reminders, lastRunAt: new Date(Date.now() - 40e3).toISOString(), runs: [40, 100, 160, 220, 280, 340].map(s2 => new Date(Date.now() - s2 * 1e3).toISOString()), devices: 1, failed: 0 } } }, push: { devices: 1, needsResubscribe: false } }),
  stripe: () => ({ configured: true, items: stripeEvents.filter(e => !e.matchedLeadId), events: stripeEvents, ok: true }),
  calendly: () => ({ configured: true, events: CALENDLY_EVENTS }),
  leads: () => ({ items: leads }),
  orders: () => ({ items: orders, unimported: 2 }),
  packs: () => ({ items: packs }),
  sets: () => ({ items: sets }),
  lists: () => ({ items: lists }),
  projects: () => ({ items: projects }),
  posts: () => ({ items: posts }),
  suggestions: () => ({ items: suggestions }),
  docs: () => ({ items: docsStore().filter(d => !d.deleted && !d.template).map(metaOfDoc) }),
};
export const EMPTY = { docs: { items: [] }, quotes: { items: [] }, settings: { prefs: { pushEnabled: true, emailEnabled: true }, dashboard: { dailyCallTarget: 25 }, notifications: { readIds: [], lastSeenAt: null, snoozedUntil: {}, reminders: {} }, profile: { name: 'Rob', businessHours: { start: '09:00', end: '17:00' }, theme: 'dark', reduceMotion: false }, health: null, stripe: { configured: false }, cron: { configured: false }, calendly: { configured: false }, reminders: { configured: false }, passwordOverridden: false }, leads: { items: [] }, submissions: { items: [], unread: 0, total: 0, counts: {}, typeCounts: {}, series: [] }, orders: { items: [], unimported: 0 }, packs: { items: [] }, sets: { items: [] }, lists: { items: [] }, projects: { items: [] }, posts: { items: [] }, calendly: { configured: true, events: [] }, stripe: { configured: true, items: [], events: [], ok: true } };
EMPTY.settings.emails = { intro: false, onboarding: false, invoice: false, delivery: false };
/* The email system's admin endpoints (/api/admin/email/<action>), one handler the Playwright mocks and the mock server share. Not
   connected (no key): every send is a test send that answers ok, nothing leaves. */
export const EMAIL_SENDER = { name: 'Rob at Visualize', address: 'contact@visualizeclients.com', replyTo: 'contact@visualizeclients.com' };
export const EMAIL_STATUS = { connected: false, sender: EMAIL_SENDER, from: 'Rob at Visualize <contact@visualizeclients.com>', sentLastHour: 0, limit: 30 };
export const EMAIL_SETTINGS = { settings: { sender: EMAIL_SENDER, signatureName: 'Rob', calendlyLink: '', invoiceTerms: { deposit: ['The deposit starts the project. The balance is due before delivery.', 'Your final files release once everything is paid.'] }, invoiceCounter: 12, automation: {}, templates: { intro_call: { subject: 'Hey {{firstName}}, me again', updatedAt: NOW_ISO } } }, templates: EMAIL_TEMPLATES, connected: false };
export const UNSUB_TOKEN = 'unsubTESTtoken0123456789';
/* The email log (milestone 4): a sent intro, a test to Rob, a queued onboarding for tomorrow, a failed custom one and a delivery in test mode on a project. */
const logHtml = (templateId, recordId, projectId = '') => { const r = emailPreviewPayload({ templateId, recordId, projectId }); return r.status === 200 ? { subject: r.body.subject, text: r.body.text, html: r.body.html } : { subject: 'Email', text: 'Email', html: '<p>Email</p>' }; };
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const tomorrowNine = () => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0); return t.toISOString(); };
const logEntry = (o) => ({ projectId: '', invoiceId: '', cc: [], sendAt: '', providerId: '', error: '', auto: false, toSelf: false, sentAt: '', approvedAt: '', approvedBy: '', override: null, reason: '', channel: 'email', phone: '', gmailDraftId: '', gmailMessageId: '', ...o });
export const emailLog = [
  logEntry({ _id: 'EL1', recordId: 'L8', templateId: 'intro_call', class: 'marketing', to: ['owner8@example.com'], ...logHtml('intro_call', 'L8'), status: 'sent', providerId: 'em_fixture_1', createdAt: hoursAgo(50), sentAt: hoursAgo(50) }),
  logEntry({ _id: 'EL2', recordId: 'L8', templateId: 'intro_call', class: 'marketing', to: ['contact@visualizeclients.com'], ...logHtml('intro_call', 'L8'), subject: '[Test] Hey Damian, me again', status: 'test', toSelf: true, createdAt: hoursAgo(51), sentAt: hoursAgo(51) }),
  logEntry({ _id: 'EL3', recordId: 'L9', templateId: 'onboarding', class: 'transactional', to: ['owner9@example.com'], ...logHtml('onboarding', 'L9'), status: 'queued', sendAt: tomorrowNine(), createdAt: hoursAgo(2) }),
  logEntry({ _id: 'EL4', recordId: 'L9', templateId: 'custom', class: 'transactional', to: ['owner9@example.com'], ...logHtml('custom', 'L9'), status: 'failed', error: 'Resend said: the address was refused.', createdAt: hoursAgo(5) }),
  logEntry({ _id: 'EL5', recordId: 'L11', projectId: 'P11', templateId: 'delivery', class: 'transactional', to: ['owner11@example.com'], ...logHtml('delivery', 'L11', 'P11'), status: 'test', createdAt: hoursAgo(100), sentAt: hoursAgo(100) }),
  /* Milestone 8: a draft the contract nudge rule wrote this morning (auto), the newest entry on L9, so its sheet shows Send now and Edit. */
  logEntry({ _id: 'EL6', recordId: 'L9', templateId: 'contract_nudge', class: 'transactional', to: ['owner9@example.com'], ...logHtml('contract_nudge', 'L9'), status: 'draft', auto: true, createdAt: hoursAgo(1) }),
  logEntry({ _id: 'EL7', recordId: 'L10', templateId: 'form_nudge', class: 'transactional', to: ['owner10@example.com'], ...logHtml('form_nudge', 'L10'), status: 'draft', auto: true, reason: 'Three days with no form', createdAt: hoursAgo(1) }),
  /* The Drafts rule (email safety): a queued email carries the stamp, a text draft waits for Text it. */
  logEntry({ _id: 'ET1', recordId: 'L8', templateId: 'custom', class: 'transactional', to: [], subject: 'Your concepts are ready', text: 'Hey Damian, your concepts are ready: https://visualizestudio.org/concepts/cncpTESTtoken0123456789abcdEF', html: '', status: 'draft', channel: 'text', phone: '3025550118', reason: 'Concepts sent', createdAt: hoursAgo(0.5) }),
];
emailLog.find(e => e._id === 'EL3').approvedAt = hoursAgo(2); emailLog.find(e => e._id === 'EL3').approvedBy = 'rob';
const logRow = ({ html, ...rest }) => rest;
export function emailPreviewPayload(body = {}) {
  const lead = leads.find(l => String(l._id) === String(body.recordId)) || null;
  if (!lead) return { status: 404, body: { error: 'not found' } };
  const base = templateOf(body.templateId);
  if (!base) return { status: 400, body: { error: 'templateId must name a template' } };
  const project = body.projectId ? projects.find(p => String(p._id) === String(body.projectId) && String(p.leadId) === String(lead._id)) || null : null;
  if (body.projectId && !project) return { status: 404, body: { error: 'project not found' } };
  const invoice = body.invoiceId ? (project ? invoicesOf(project) : invoicesOf(dealOf(lead))).find(i => i.id === String(body.invoiceId)) || null : null;
  const ctx = { lead, project, invoice, projects: projects.filter(p => String(p.leadId) === String(lead._id) && !p.archived), sets: sets.filter(x => String(x.leadId) === String(lead._id)), settings: EMAIL_SETTINGS.settings, profile: SETTINGS_DOC.profile };
  const vars = resolveVars(ctx);
  const tpl = effectiveTemplate(base.id, EMAIL_SETTINGS.settings.templates, { service: vars.service || 'general' });
  const o = body.override && typeof body.override === 'object' ? body.override : {};
  const draft = { ...tpl, ...(typeof o.subject === 'string' ? { subject: o.subject } : {}), ...(typeof o.preheader === 'string' ? { preheader: o.preheader } : {}), ...(Array.isArray(o.blocks) ? { blocks: o.blocks } : {}) };
  const marketing = base.class === 'marketing';
  const rendered = renderEmail({ subject: draft.subject, preheader: draft.preheader, blocks: draft.blocks, vars, marketing, optOutUrl: marketing ? `https://visualizestudio.org/u/${UNSUB_TOKEN}` : '' });
  const lacking = lackingOf(base, draft, vars);
  const template = { id: base.id, name: base.name, group: base.group, class: base.class, when: base.when, service: tpl.service, edited: tpl.edited, subject: tpl.subject, preheader: tpl.preheader, blocks: tpl.blocks };
  return { status: 200, body: { subject: rendered.subject, preheader: rendered.preheader, html: rendered.html, text: rendered.text, missing: rendered.missing, warnings: rendered.warnings, bytes: rendered.bytes, to: lead.email ? [String(lead.email).trim().toLowerCase()] : [], vars: varRows(vars), available: !lacking.length, lacking, class: base.class, service: tpl.service, edited: tpl.edited, optedOut: marketing && !!lead.emailOptOut, connected: false, template, availability: availabilityFor(ctx, vars) } };
}
export const GCAL_LINES = { 'not-configured': 'Add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in Vercel, then tap Connect.', 'not-connected': 'Not connected. Tap Connect and sign in to the Google account your calendar is on.', connected: 'Connected as rob@visualize.example.', reconnect: 'Needs reconnect: Google no longer accepts the sign in. Tap Connect again.', 'api-off': 'Calendar API is not switched on. In Google Cloud: APIs and Services, Library, Google Calendar API, Enable. Then tap Check connection.', scope: 'Google refused the calendar scope. Add calendar.events on the OAuth consent screen (Data access), then Connect again. (insufficientPermissions)' };
export function gcalStatusOf(state = 'not-connected') {
  const connected = !['not-configured', 'not-connected'].includes(state);
  return { configured: state !== 'not-configured', connected, state, email: connected ? 'rob@visualize.example' : '', line: GCAL_LINES[state] || GCAL_LINES['not-connected'], testingNote: 'While the consent screen is in Testing mode, Google lets a sign in last seven days. Publish the app to keep it.', variables: ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET'] };
}
function gcalMock(method, body = {}) {
  const state = globalThis.__gcalMockState || 'not-connected';
  if (method !== 'POST') return { status: 200, body: gcalStatusOf(state) };
  if (body.action === 'connect') return { status: 200, body: { ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?mock=1' } };
  if (body.action === 'disconnect') { globalThis.__gcalMockState = 'not-connected'; return { status: 200, body: { ok: true, ...gcalStatusOf('not-connected') } }; }
  if (body.action === 'check') return { status: 200, body: state === 'connected' ? { ok: true, count: 4, ...gcalStatusOf(state) } : { ok: false, problem: state, ...gcalStatusOf(state) } };
  return { status: 400, body: { error: 'Unknown action' } };
}
export function emailHandler(method, action, query = {}, body = {}) {
  if (action === 'status') return { status: 200, body: EMAIL_STATUS };
  if (action === 'preview') return emailPreviewPayload(body);
  if (action === 'send') {
    if (!templateOf(body.templateId)) return { status: 400, body: { error: 'templateId must name a template' } };
    const message = "Test only, email isn't connected yet.";
    if (body.testToSelf) return { status: 200, body: { ok: true, test: true, sentAt: NOW_ISO, logId: 'EL1', toSelf: true, message } };
    /* The Drafts rule: without Rob's tap in the send sheet, a send writes a draft row and answers with its id. */
    const lead = leads.find(l => String(l._id) === String(body.recordId)) || null;
    const e = logEntry({ _id: `ED${emailLog.length + 1}`, recordId: body.recordId || '', projectId: body.projectId || '', templateId: body.templateId, class: templateOf(body.templateId).class || 'transactional', to: lead?.email ? [lead.email] : [], ...logHtml(body.templateId, body.recordId, body.projectId || ''), status: 'draft', override: body.override || null, reason: body.reason || '', createdAt: NOW_ISO });
    emailLog.push(e);
    return { status: 200, body: { ok: true, draft: true, needsApproval: true, logId: e._id, to: e.to, subject: e.subject, message: 'Saved to Drafts. Open it and tap Send now.' } };
  }
  /* The Drafts rule (email safety): the list, the approve door, the text draft, the Gmail status; send: true on the log is refused. */
  if (action === 'drafts') {
    if (method === 'POST') { const e = logEntry({ _id: `ET${emailLog.length + 1}`, recordId: body.recordId, templateId: 'custom', class: 'transactional', to: [], subject: body.subject || 'Text', text: body.body || '', html: '', status: 'draft', channel: 'text', phone: '3025550118', reason: body.reason || '', createdAt: NOW_ISO }); emailLog.push(e); return { status: 200, body: { ok: true, logId: e._id, item: logRow(e) } }; }
    const open = emailLog.filter(e => e.status === 'draft' || e.status === 'queued'); const done = emailLog.filter(e => ['sent', 'test', 'failed'].includes(e.status) && !e.toSelf);
    return { status: 200, body: { items: [...open, ...done].map(logRow) } };
  }
  if (action === 'approve') {
    const e = emailLog.find(x => String(x._id) === String(body.id)); if (!e) return { status: 404, body: { error: 'not found' } };
    if (!['draft', 'queued'].includes(e.status)) return { status: 409, body: { error: 'Only a draft or a queued email can be sent.' } };
    e.approvedAt = NOW_ISO; e.approvedBy = 'rob';
    if (body.sendAt) { e.status = 'queued'; e.sendAt = body.sendAt; return { status: 200, body: { ok: true, queued: true, sendAt: body.sendAt, logId: e._id } }; }
    const text = e.channel === 'text'; e.status = text ? 'sent' : 'test'; e.sentAt = NOW_ISO; e.sendAt = '';
    return { status: 200, body: { ok: true, test: !text, text, sentAt: NOW_ISO, logId: e._id, message: text ? 'Marked sent.' : "Test only, email isn't connected yet." } };
  }
  /* Google Calendar (the Google Calendar job): the panel's states, set by mockRoutes' opts.gcal (default not connected). */
  if (action === 'gcal') return gcalMock(method, body);
  if (action === 'gmail') return method === 'POST' ? { status: 200, body: { ok: true, enabled: body.enabled === true, connected: false } } : { status: 200, body: { connected: false, enabled: false, variables: ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN'] } };
  if (action === 'log') {
    if (method === 'POST' && body.send === true) return { status: 403, body: { error: 'Nothing sends without your tap: open it in Drafts and send it from there.', needsApproval: true } };
    if (method === 'POST' && body.edit && typeof body.edit === 'object') { const e = emailLog.find(x => String(x._id) === String(body.id)); if (!e) return { status: 404, body: { error: 'not found' } }; if (typeof body.edit.subject === 'string') e.subject = body.edit.subject; if (typeof body.edit.text === 'string') e.text = body.edit.text; if (Array.isArray(body.edit.blocks)) e.override = { subject: body.edit.subject, preheader: body.edit.preheader, blocks: body.edit.blocks }; if (Array.isArray(body.to) && body.to.length) e.to = body.to; e.status = 'draft'; e.sendAt = ''; e.approvedAt = ''; e.approvedBy = ''; return { status: 200, body: { ok: true, item: e } }; }
    if (method === 'POST' && body.send === true) { const e = emailLog.find(x => String(x._id) === String(body.id)); if (!e) return { status: 404, body: { error: 'not found' } }; if (!['draft', 'queued'].includes(e.status)) return { status: 409, body: { error: 'Only a draft or a queued email can be sent now.' } }; e.status = 'test'; e.sentAt = NOW_ISO; e.sendAt = ''; return { status: 200, body: { ok: true, test: true, sentAt: NOW_ISO, logId: String(e._id), taskDone: true, message: "Test only, email isn't connected yet." } }; }
    if (method === 'POST') { const e = emailLog.find(x => String(x._id) === String(body.id)); if (!e) return { status: 404, body: { error: 'not found' } }; if (e.status !== 'queued') return { status: 409, body: { error: 'Only a queued email can be cancelled.' } }; e.status = 'draft'; e.sendAt = ''; return { status: 200, body: { ok: true } }; }
    if (query.id) { const e = emailLog.find(x => String(x._id) === String(query.id)); return e ? { status: 200, body: { item: e } } : { status: 404, body: { error: 'not found' } }; }
    if (query.recent === '1') return { status: 200, body: { items: [...emailLog.filter(e => e.status === 'failed'), ...emailLog.filter(e => e.status !== 'failed')].map(logRow) } };
    const mine = emailLog.filter(e => (query.projectId ? e.projectId === query.projectId : e.recordId === query.recordId)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return { status: 200, body: { items: mine.map(logRow) } };
  }
  if (action === 'settings') return method === 'GET' ? { status: 200, body: EMAIL_SETTINGS } : { status: 200, body: { ok: true, settings: EMAIL_SETTINGS.settings } };
  return { status: 404, body: { error: 'not found' } };
}
/** The public opt out door (/api/unsubscribe): the one fixture token, the same 404 for anything else. */
export function unsubscribeHandler(method, query = {}, body = {}) {
  if ((query.token || '') !== UNSUB_TOKEN) return { status: 404, body: { error: 'not found' } };
  if (method === 'GET') return { status: 200, body: { business: leads[8].business, firstName: 'Owner', optedOut: false } };
  return { status: 200, body: { ok: true, optedOut: body.action !== 'undo' } };
}
const fail = () => ({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'audit: forced failure' }) });

/** Register every admin API mock on a Playwright page. */
export const REVIEW_TOKEN = 'rvwTESTtoken0123456789abcd';
/* Client portal: the public /api/portal door's answer for the fixture token on Lead Business 12: every prompt 1 card with data, all Auto, no PIN. PORTAL_PIN_RESOLVE is the same portal behind a PIN before the device unlocked it. */
export const PORTAL_TOKEN = 'prtlTESTtoken0123456789abcd';
/* The client app (client app job): the fixture's setup links, the right code and the identifier the audits sign in with. */
export const APP_PLANNER_TOKEN = 'plnrTESTtoken0123456789abcdEF';
export const APP_CLEAR_TOKEN = 'plnrCLEARtoken0123456789abcd';
/* Carousel job: L11's month with only the carousel waiting (every other post in review read as approved), so Review opens on it. */
export const APP_CAROUSEL_TOKEN = 'plnrCAROtoken0123456789abcdef';
export const APP_SET_TOKEN = 'appSETtoken0123456789abcdef';
export const APP_LOCK_TOKEN = 'appLOCKtoken0123456789abcde';
/* The portal builder: Sharon's account, a Main portal over two businesses (L40 Legacy Therapy, default tabs; L41 Thomas Trucking, a portal Rob built). */
export const PORTAL_ACCT_TOKEN = 'prtlACCTtoken0123456789abcd';
/* A form shared by link (portal fixes, M4): /app/f/SHARE_TOKEN asks for SHARE_PIN; SHARE_OPEN_TOKEN asks for no PIN; any other
   token is the one "This link isn't open". Five wrong PINs on a page lock it (423, 15 minutes). */
export const SHARE_TOKEN = 'shrTESTlegacyTestimon1';
export const SHARE_OPEN_TOKEN = 'shrTESTnoPinRequired01';
export const SHARE_PIN = '4817';
export const SHARE_TEAM_PIN = '5290'; // what New PIN answers on Sharon's team card
/* The approved design's two clients, and one with everything on Home at once: appSignIn(page, SAMPLE.damian). Their data is
   scripts/portal-accounts.mjs, answered by the real handlers (scripts/sample-answers.mjs), writes included, fresh for each page;
   a page signed in as one of them, or Rob's preview of one, reads their own day, Mon, Dec 28, 2026. */
export { SAMPLE };
export const APP_TOKENS = [PORTAL_TOKEN, APP_PLANNER_TOKEN, APP_CLEAR_TOKEN, APP_CAROUSEL_TOKEN, PORTAL_ACCT_TOKEN, ...Object.values(SAMPLE)];
export const APP_CODE = '4831';
export const APP_IDENTIFIER = 'damian@leadbusiness12.example';
/** What /api/app/me says for a signed in fixture client (leadId is the audit's own, never sent by the real door). */
export const appMe = (t) => (SAMPLE_TOKENS[t] ? { leadId: t, portal: true, planner: t !== SAMPLE.sharon, home: 'portal', firstName: t === SAMPLE.sharon ? 'Sharon' : 'Damian' } : t === PORTAL_ACCT_TOKEN ? { leadId: 'L40', portal: true, planner: false, home: 'portal', firstName: 'Sharon' } : t === PORTAL_TOKEN ? { leadId: 'L12', portal: true, planner: false, home: 'portal', firstName: 'Damian' } : { leadId: 'L11', portal: false, planner: true, home: 'planner', firstName: 'Damian' });
/** The fixture session: the vz_client cookie the audits set (appSignIn), naming a fixture link; '' when signed out. */
export async function appSession(r) {
  let raw = ''; try { raw = (await r.request().headerValue('cookie')) || ''; } catch { raw = ''; }
  const m = /(?:^|;\s*)vz_client=([^;]+)/.exec(raw);
  return m && APP_TOKENS.includes(m[1]) ? m[1] : '';
}
export const signInFirst = () => ({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'sign in' }) });
/** Sign a page's context in as a fixture client (or out, with ''), before it opens a client app screen. */
export async function appSignIn(page, token, origin = process.env.AUDIT_BASE || 'http://127.0.0.1:4330') {
  if (SAMPLE_TOKENS[token]) await sampleReset(); // a sample client signs in to their account as it started, never to what another state did there
  await page.context().clearCookies({ name: 'vz_client' }).catch(() => {});
  if (token) await page.context().addCookies([{ name: 'vz_client', value: token, url: origin }]);
  /* A fresh device for this page: no phone or email kept and the Home Screen card not yet seen (once per tab, so a state that sets them and reloads keeps them). */
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('vz_audit_fresh')) { sessionStorage.setItem('vz_audit_fresh', '1'); localStorage.removeItem('vz_app_id'); localStorage.removeItem('vz_app_a2hs'); } } catch { /* storage off */ } }).catch(() => {});
}
/** The open start times the portal's Book a call sheet reads (portal revamp, `?view=times`): the next six weekdays at 10 AM and 2 PM, start times only. */
export const PORTAL_TIMES = () => { const out = []; const d = new Date(); d.setHours(0, 0, 0, 0); while (out.length < 8) { d.setDate(d.getDate() + 1); if (d.getDay() === 0 || d.getDay() === 6) continue; for (const h of [10, 14]) { const x = new Date(d); x.setHours(h, 0, 0, 0); out.push(x.toISOString()); } } return out; };
export const PORTAL_RESOLVE = {
  client: { firstName: 'Damian', business: 'Lead Business 12', logoUrl: '/showcase/fixtures/logo.svg', brandHex: '#1d4ed8' },
  cards: [
    /* In the home order the registry sorts by (docs/PORTAL-DESIGN.md), so the audits see what the client sees. */
    { id: 'home', title: 'Home', sensitive: false, status: 'Website: Design', delivered: false, feed: [{ id: 'ask-ap1', at: new Date(Date.now() - 864e5).toISOString(), text: 'I sent Homepage hero, round two for your OK.' }, { id: 'ok-ap2', at: new Date(Date.now() - 2 * 864e5).toISOString(), text: 'You approved Business card back.' }, { id: 'rev-P1-1', at: new Date(Date.now() - 4 * 864e5).toISOString(), text: 'Round 1 of changes is in.' }, { id: 'paid-P1-i1', at: new Date(Date.now() - 9 * 864e5).toISOString(), text: 'Payment received: $200.' }, { id: 'start-P1', at: new Date(Date.now() - 30 * 864e5).toISOString(), text: 'I started Website.' }] },
    { id: 'needs_you', title: 'Needs you', sensitive: false, items: [{ id: 'n1', text: 'Fill in the content sheet', url: 'https://docs.google.com/spreadsheets/d/fixture-content', owner: 'Website' }, { id: 'n2', text: 'Send me the photos from the shoot', url: '', owner: '' }] },
    { id: 'pay', title: 'Pay', sensitive: true, label: 'Payment 3 of 6', amountText: '$200', amount: 200, due: '2026-10-15', pastDue: false, plan: true, methods: [
      { id: 'card', name: 'Card or Apple Pay', line: 'Pay securely through Stripe', url: 'https://buy.stripe.com/fixture' },
      { id: 'cashapp', name: 'Cash App', line: '$visualize, the amount filled in', url: 'https://cash.app/$visualize/200' },
      { id: 'venmo', name: 'Venmo', line: '@visualize, the amount filled in', url: 'https://venmo.com/u/visualize?txn=pay&amount=200&note=Payment%203%20of%206' },
      { id: 'zelle', name: 'Zelle', line: "Send it here and I'll confirm", copy: 'contact@visualizeclients.com', kind: 'email' },
    ], hint: "Sent one of these? It'll show as paid once I see it, usually the same day." },
    { id: 'invoices', title: 'Invoices', sensitive: true, paid: 400, total: 1200, paidText: '$400', totalText: '$1,200', pct: 33, line: '$800 left, due before launch.', rows: [
      { id: 'r1', label: 'Payment 1 of 6', amountText: '$200', amount: 200, status: 'paid', due: '2026-08-15', methods: [] },
      { id: 'r2', label: 'Payment 2 of 6', amountText: '$200', amount: 200, status: 'paid', due: '2026-09-15', methods: [] },
      { id: 'r3', label: 'Payment 3 of 6', amountText: '$200', amount: 200, status: 'due', due: '2026-10-15', methods: [{ id: 'card', name: 'Card or Apple Pay', line: 'Through Stripe, the amount filled in', url: 'https://buy.stripe.com/fixture' }, { id: 'zelle', name: 'Zelle', line: "Send it here and I'll confirm", copy: 'contact@visualizeclients.com', kind: 'email' }] },
    ] },
    { id: 'plan', title: 'Payment plan', sensitive: true, n: 3, of: 6, nextAmountText: '$200', nextDue: '2026-10-15', dots: ['paid', 'paid', 'open', 'open', 'open', 'open'], line: 'Your files unlock after the last payment.' },
    { id: 'approvals', title: 'Approvals', sensitive: false, items: [{ id: 'ap0', label: 'Business card', url: '/showcase/fixtures/square.svg', back: '/showcase/fixtures/logo.svg', status: 'pending', note: '', requestedAt: new Date(Date.now() - 2 * 864e5).toISOString(), respondedAt: '' }, { id: 'ap1', label: 'Homepage hero, round two', url: 'https://drive.google.com/file/d/fixture-hero', back: '', status: 'pending', note: '', requestedAt: new Date(Date.now() - 864e5).toISOString(), respondedAt: '' }, { id: 'ap2', label: 'Business card back', url: '', back: '', status: 'approved', note: '', requestedAt: new Date(Date.now() - 3 * 864e5).toISOString(), respondedAt: new Date(Date.now() - 2 * 864e5).toISOString() }] },
    { id: 'concepts', title: 'Concepts', sensitive: false, url: '/concepts/cncpTESTtoken0123456789abcdEF?from=portal', name: 'Brand directions', state: 'waiting', stateLabel: 'Waiting on you', cover: '/showcase/fixtures/square.svg' },
    { id: 'planner', title: 'Content planner', sensitive: false, url: '/planner/plnrTESTtoken0123456789abcdEF?from=portal', posts: 3, needYou: 1, adsLive: 2, line: 'This week: 3 posts, 1 needs you. 2 ads live' },
    { id: 'progress', title: 'Your project', sensitive: false, name: 'Website', pkg: 'web complete', stages: [{ id: 'kickoff', label: 'Kickoff' }, { id: 'design', label: 'Design' }, { id: 'revisions', label: 'Revisions' }, { id: 'build', label: 'Build' }, { id: 'delivery', label: 'Delivery' }, { id: 'delivered', label: 'Delivered' }], stage: 'revisions', line: 'Round 1 of 2', included: [{ label: 'Logo, full colour', done: true }, { label: 'Logo, one colour', done: true }, { label: 'Homepage', done: true }, { label: 'Services page', done: false }, { label: 'Contact page', done: false }, { label: 'Launch', done: false }], site: { url: 'https://leadbusiness12.example' } },
    { id: 'revisions', title: 'Revisions', sensitive: false, used: 1, max: 2, last: true, line: 'This is your last included round. Extra rounds are $50 for design and $75 for web.' },
    { id: 'site_changes', title: 'Need a change on your site?', sensitive: false, max: 600, recent: [{ id: 'sc1', text: 'Swap the hero photo for the new van', at: new Date(Date.now() - 864e5).toISOString(), image: true, done: false }, { id: 'sc2', text: 'Update the opening hours on the contact page', at: new Date(Date.now() - 6 * 864e5).toISOString(), image: false, done: true }], line: 'Tell me what to change. A picture helps.' },
    { id: 'meetings', title: 'Your next call', sensitive: false, at: new Date(Date.now() + 3 * 864e5).toISOString(), end: new Date(Date.now() + 3 * 864e5 + 30 * 60e3).toISOString(), name: 'Studio meeting', join: 'https://zoom.us/j/fixture' },
    { id: 'files', title: 'Your files', sensitive: true, unlocked: false, line: 'Unlocks when the project is paid in full.', drive: '', groups: [{ group: 'logo', items: [{ label: 'Logo, full colour' }, { label: 'Logo, one colour' }] }, { group: 'web', items: [{ label: 'Site source' }] }] },
    { id: 'reorder', title: 'Need more printed?', sensitive: false, picks: [{ id: 'stickers-50', label: 'Stickers, 50 pack', price: 40, priceText: '$40' }, { id: 'cards-250', label: 'Business cards, 250', price: 35, priceText: '$35' }, { id: 'cards-500', label: 'Business cards, 500', price: 50, priceText: '$50' }, { id: 'nfc-card', label: 'NFC card', price: 25, priceText: '$25' }, { id: 'vinyl', label: 'Custom vinyl', price: 15, priceText: '$15' }], maxQty: 500, line: "Pick what you need and I'll send you a payment link." },
    { id: 'brand_kit', title: 'Brand kit', sensitive: false, logoUrl: '/showcase/fixtures/logo.svg', colors: [{ hex: '#1d4ed8', name: 'Blue' }, { hex: '#111111', name: '' }], fonts: ['Inter', 'Georgia'] },
    { id: 'review', title: 'How did I do?', sensitive: false, url: '/r/rvwTESTtoken0123456789abcd?from=portal', line: 'A minute of your time, and it helps more than you know.', google: 'https://g.page/r/visualize-studio/review', delivered: true, site: true },
    { id: 'referral', title: 'Know someone who needs this?', sensitive: false, url: 'https://visualizestudio.org/?ref=sharpless-detailing', code: 'sharpless-detailing', message: 'Rob at Visualize did the look for Sharpless Detailing. If you need a site or a brand, start here: https://visualizestudio.org/?ref=sharpless-detailing' },
    { id: 'their_reviews', title: 'Your reviews', sensitive: false, googleLink: 'https://g.page/r/fixture-business/review', count: 19, diff: 7, line: '19 reviews, up 7 since we started', nfcCard: true },
    { id: 'showcase', title: 'Your showcase', sensitive: false, url: 'https://visualizestudio.org/projects/lead-business-12', slug: 'lead-business-12', message: 'New look for Lead Business 12, made with Visualize: https://visualizestudio.org/projects/lead-business-12' },
    { id: 'retainer', title: 'Retainer', sensitive: true, mode: 'active', name: 'Site Care', priceText: '$100 a month', renews: 'Renews on the 15th each month', notice: '30 day cancel notice', sms: 'sms:5550100', mailto: 'mailto:contact@visualizeclients.com' },
    { id: 'documents', title: 'Your documents', sensitive: false, items: [{ id: 'd1', label: 'Brand guide', url: 'https://drive.google.com/file/d/fixture-brand-guide', kind: 'pdf' }, { id: 'd2', label: 'Content sheet', url: 'https://docs.google.com/spreadsheets/d/fixture-content', kind: 'sheet' }, { id: 'd3', label: 'Shared folder', url: 'https://drive.google.com/drive/folders/fixture', kind: 'drive' }] },
    { id: 'notifications', title: 'Notifications', sensitive: false, line: 'Get a ping when I need something from you or your files are ready.', devices: 0 },
    { id: 'book', title: 'Book a call', sensitive: false, url: 'https://calendly.com/contactvisualize/studio-meeting', live: true, request: '' },
    { id: 'contact', title: 'Message Rob', sensitive: false, sms: 'sms:5550100', mailto: 'mailto:contact@visualizeclients.com', instagram: 'visualizetm', hours: 'Weekdays 9 to 5' },
  ],
  pinned: false, unlocked: true, paid: false,
};
/* What waits on them, as the door sends it beside the cards (ownNeeds, api/_lib/portalAccount.js): the payment, the two approvals and their own task. */
{
  const card = (id) => PORTAL_RESOLVE.cards.find(c => c.id === id); const pay = card('pay');
  PORTAL_RESOLVE.needs = [
    { id: 'pay', kind: 'pay', title: 'Pay $200', verb: `Pay ${pay.amountText}`, label: pay.label, due: pay.due, pastDue: false, sentAt: '', amountText: pay.amountText, n: 3, of: 6, methods: pay.methods },
    { id: 't-tp1', kind: 'task', title: 'Send me your opening hours', verb: 'Done', label: 'Send me your opening hours', due: '2026-12-22', pastDue: false, sentAt: '', owner: '', listId: 'tlp', itemId: 'tp1', project: 'Website' },
    ...card('approvals').items.filter(a => a.status === 'pending').map(a => ({ id: `ap-${a.id}`, kind: 'approval', title: `Approve: ${a.label}`, verb: 'Review', label: a.label, due: '', pastDue: false, sentAt: a.requestedAt, ref: a.id, url: a.url, back: a.back })),
  ];
}
/* The same portal paid in full (the audit's ?paid=1): every file link, the Drive folder first, no pay or plan card. */
export const PORTAL_PAID_RESOLVE = { ...PORTAL_RESOLVE, needs: PORTAL_RESOLVE.needs.filter(n => n.kind !== 'pay'), cards: PORTAL_RESOLVE.cards.filter(c => c.id !== 'pay' && c.id !== 'plan').map(c => (c.id === 'invoices' ? { ...c, paid: 1200, paidText: '$1,200', pct: 100, line: 'Paid in full. Thank you!', rows: c.rows.map(r => ({ ...r, status: 'paid', methods: [] })) } : c.id === 'files' ? { ...c, unlocked: true, line: 'Everything is yours. Keep a copy somewhere safe.', drive: 'https://drive.google.com/drive/folders/fixture', groups: [{ group: 'logo', items: [{ label: 'Logo, full colour', url: 'https://drive.google.com/file/d/fixture-logo' }, { label: 'Logo, one colour', url: 'https://drive.google.com/file/d/fixture-logo-1c' }] }, { group: 'web', items: [{ label: 'Site source', url: 'https://github.com/fixture/site' }] }] } : c)), paid: true };
/* The empty home (prompt 4, the audit's ?empty=1): nothing but the always offered cards, so the page shows one card. */
export const PORTAL_EMPTY_RESOLVE = { ...PORTAL_RESOLVE, needs: [], cards: PORTAL_RESOLVE.cards.filter(c => ['home', 'contact', 'book', 'notifications'].includes(c.id)) };
export const PORTAL_PIN_RESOLVE = { ...PORTAL_RESOLVE, needs: PORTAL_RESOLVE.needs.filter(n => n.kind !== 'pay'), cards: [...PORTAL_RESOLVE.cards.map(c => (c.sensitive ? { id: c.id, title: c.title, sensitive: true, locked: true } : c)), { id: 'secret', title: 'Secret', sensitive: true, locked: true }], pinned: true, unlocked: false };
export const PORTAL_PIN = '1234';
export const ACCT_LOOKS = { L40: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site: Build' }, L41: { short: 'Thomas Trucking', initials: 'TT', color: '#047857', status: 'Getting started' } };
const fromNow = (days) => new Date(Date.now() + days * 864e5).toISOString();
/* The portal builder, Rob's side: Sharon's two records as the CRM holds them. Served only on her record and builder paths
 * (/clients/L40, /clients/L41 and their /portal), so every other audit reads the same nineteen leads it always has. Each test
 * gets a fresh copy (acctLeads()), and the builder's ops write into it the way call-leads' portalBuilder does. */
const ACCT_CHECK = { url: (v) => (/^https:\/\//i.test(v) ? v : ''), file: (v) => (/^https:\/\/res\.cloudinary\.com\//i.test(v) ? v : '') };
export const acctLeads = () => [
  { _id: 'L40', business: 'Legacy Therapy & Supervision', askFor: 'Sharon Thomas-Parker', stage: 'client', clientSince: '2026-09-01T12:00:00.000Z', callStatus: 'booked', email: 'sharon@example.com', phone: '(302) 555-0140', industry: 'Therapy', createdAt: '2026-08-20T12:00:00.000Z',
    brand: { primary: '#6d28d9' },
    portal: { token: 'prtlL40setuptoken0123456789', sentAt: '2026-09-02T12:00:00.000Z', views: 12, code: { set: true, setAt: '2026-09-03T12:00:00.000Z', locked: false, lockedUntil: '', fails: 0 }, businesses: ['L40', 'L41'], look: ACCT_LOOKS.L40, main: { greet: 'Hi Sharon', intro: 'Everything across your two businesses, in one place.' },
      approvals: [{ id: 'ap0', label: 'Homepage', url: '/showcase/fixtures/square.svg', back: '', status: 'pending', note: '', requestedAt: fromNow(-2), respondedAt: '' }, { id: 'ap1', label: 'Logo', url: '/showcase/fixtures/logo.svg', back: '', status: 'pending', note: '', requestedAt: fromNow(-1), respondedAt: '' }] },
    checklists: [{ id: 'cl40', name: 'Tasks', templateId: '', items: [
      { id: 'c40a', text: 'Send the supervision hours', done: false, client: true, order: 0, due: fromNow(3) },
      { id: 'c40b', text: 'Build the booking page', done: false, share: true, pinned: true, order: 1 },
    ] }] },
  { _id: 'L41', business: 'Thomas Trucking', askFor: 'Sharon Thomas-Parker', stage: 'client', clientSince: '2026-11-20T12:00:00.000Z', callStatus: 'booked', email: '', phone: '', industry: 'Trucking', createdAt: '2026-11-18T12:00:00.000Z',
    portal: { homeId: 'L40', shown: true, look: ACCT_LOOKS.L41, layout: null },
    checklists: [{ id: 'tl1', name: 'Tasks', templateId: '', items: [
      { id: 'ti1', text: 'Send me your DOT number', done: false, client: true, order: 0, due: fromNow(4) },
      { id: 'ti2', text: 'Order the trailer wrap', done: false, share: true, pinned: true, order: 1 },
    ] }, { id: 'tl2', name: 'Setup', templateId: '', items: [
      { id: 'ti4', text: 'Pick a trailer wrap colour', done: true, doneAt: fromNow(-3), client: true, order: 0 },
      { id: 'ti5', text: 'Set up the logbook site', done: false, share: true, order: 1 },
      { id: 'ti6', text: 'Logo cleanup', done: true, doneAt: fromNow(-6), share: true, order: 2 },
    ] }] },
  { _id: 'L42', business: 'Harbor Bakery', askFor: 'Dana', stage: 'client', clientSince: '2026-10-01T12:00:00.000Z', callStatus: 'booked', email: '', phone: '', createdAt: '2026-09-20T12:00:00.000Z', portal: {} },
];
let ACCT_DB = null;
let ACCT_TEMPLATES = [];
export const resetAcct = () => { ACCT_DB = acctLeads(); ACCT_DB[1].portal.layout = JSON.parse(JSON.stringify(ACCT_LAYOUT)); ACCT_TEMPLATES = []; ACCT_FORMS = acctFormsStore(); };
export const acctDb = () => { if (!ACCT_DB) resetAcct(); return ACCT_DB; };
export const acctPath = (url) => /\/clients\/L4[012](?:\/portal)?(?:[/?#]|$)/.test(String(url || ''));
/** call-leads' action: 'portal' as the server answers it, on the fixture copy. */
export function acctOp(b) {
  const db = acctDb();
  const find = (id) => db.find(l => l._id === String(id || ''));
  if (b.op === 'templates') { ACCT_TEMPLATES = sanitizeTemplates(b.templates, { check: ACCT_CHECK }); return { status: 200, body: { ok: true, templates: ACCT_TEMPLATES } }; }
  const lead = find(b.id);
  if (!lead) return { status: 404, body: { error: 'not found' } };
  lead.portal = lead.portal || {};
  if (b.op === 'save') {
    const out = { ok: true };
    if (b.layout !== undefined) { const l = sanitizeLayout(b.layout, { kind: 'business', check: ACCT_CHECK }); if (!l) return { status: 400, body: { error: 'a portal needs at least one tab' } }; lead.portal.layout = l; out.layout = l; }
    if (b.look !== undefined) { lead.portal.look = sanitizeLook(b.look); out.look = lead.portal.look; }
    if (b.main !== undefined) { lead.portal.main = sanitizeMain(b.main, { check: ACCT_CHECK }); out.main = lead.portal.main; }
    return { status: 200, body: out };
  }
  if (b.op === 'reset') { if (b.which === 'main') { if (lead.portal.main) delete lead.portal.main.layout; } else lead.portal.layout = null; return { status: 200, body: { ok: true, layout: b.which === 'main' ? defaultMain().layout : { tabs: [{ id: 'home', name: 'Home', icon: 'home', blocks: [] }, { id: 'project', name: 'Project', icon: 'project', blocks: [] }, { id: 'money', name: 'Money', icon: 'money', blocks: [] }, { id: 'files', name: 'Files', icon: 'files', blocks: [] }] } } }; }
  const ids = lead.portal.businesses?.length ? lead.portal.businesses : [lead._id];
  if (b.op === 'link') {
    let target;
    if (b.create) { target = { _id: `L4${db.length}`, business: String(b.create.business || ''), askFor: String(b.create.name || ''), stage: 'lead', callStatus: 'new', createdAt: NOW_ISO, portal: { homeId: lead._id, shown: true }, checklists: [] }; db.push(target); }
    else { target = find(b.leadId); if (!target) return { status: 404, body: { error: 'not found' } }; target.portal = { ...(target.portal || {}), homeId: lead._id, shown: true }; }
    lead.portal.businesses = [...new Set([...ids, target._id])];
    return { status: 200, body: { ok: true, businesses: lead.portal.businesses, leadId: target._id, created: !!b.create } };
  }
  const target = find(b.leadId);
  if (!target || target.portal?.homeId !== lead._id) return { status: 404, body: { error: 'not found' } };
  if (b.op === 'shown') { target.portal.shown = b.shown === true; return { status: 200, body: { ok: true, shown: target.portal.shown } }; }
  if (b.op === 'unlink') { target.portal.homeId = ''; target.portal.shown = false; lead.portal.businesses = ids.filter(x => x !== target._id); return { status: 200, body: { ok: true, businesses: lead.portal.businesses } }; }
  return { status: 400, body: { error: 'unknown op' } };
}
/** Thomas Trucking (L41) as Rob built it. Legacy Therapy (L40) has no layout, so it keeps the pages every client has. */
const ACCT_LAYOUT = { tabs: [
  { id: 'home', name: 'Home', icon: 'home', blocks: [
    { id: 'b0', type: 'steps', title: 'Your trucking setup', text: '', label: '', action: '', url: '', ref: '', steps: ['Paperwork', 'Insurance', 'Trucks on the road'], current: 1 }, // portal fixes, M2
    { id: 'b1', type: 'text', title: '', text: 'Here is where the trucking side stands. Tick things off as you go.', label: '', action: '', url: '', ref: '' },
    { id: 'b2', type: 'tasks', title: '', text: '', label: '', action: '', url: '', ref: '' },
    { id: 'b3', type: 'form', title: 'Tell me about the trucks', text: '', label: '', action: '', url: '', ref: 'FM41' },
    { id: 'b4', type: 'button', title: '', text: '', label: 'Pay the setup fee', action: 'pay', url: '', ref: '' },
    { id: 'b5', type: 'card', title: 'Our next call', text: 'Bring the trailer sizes.', label: '', action: '', url: '', ref: 'meetings' },
    { id: 'b6', type: 'projects', title: '', text: '', label: '', action: '', url: '', ref: '' },
    { id: 'b11', type: 'form', title: 'What drivers say', text: '', label: '', action: '', url: '', ref: 'FM41t' }, // portal fixes, M4: Collected and the team link
  ] },
  { id: 'money', name: 'Money', icon: 'money', blocks: [
    { id: 'b7', type: 'card', title: '', text: '', label: '', action: '', url: '', ref: 'invoices' },
    { id: 'b8', type: 'divider', title: '', text: '', label: '', action: '', url: '', ref: '' },
    { id: 'b9', type: 'button', title: '', text: '', label: 'Message Rob', action: 'message', url: '', ref: '' },
    { id: 'b10', type: 'button', title: '', text: '', label: 'Leave a review', action: 'review', url: '', ref: '' }, // portal fixes, M2: no review link yet, so it draws nothing on her side
  ] },
] };
/* What the door reads beside the two records, so what she sees is made by the door's own functions (portalCards, needsOf, tasksOf,
 * accountRead) and never typed here: her two projects with the invoice I sent for each, the next call each has, and my own details. */
const ACCT_ME = { profile: { phone: '5550100', email: 'contact@visualizeclients.com', hours: 'Weekdays 9 to 5', calendlyLink: 'https://calendly.com/contactvisualize/studio-meeting', payMethods: { cashapp: 'visualize', venmo: 'visualize', zelle: 'contact@visualizeclients.com', zelleKind: 'email' } } };
const acctInvoice = (id, label, amount, due, over = {}) => ({ id, label, amount, kind: 'custom', dueAt: due, sentAt: fromNow(-6), paidAt: '', status: 'sent', payUrl: `https://buy.stripe.com/fixture-${id}`, ...over });
export const acctProjects = () => [
  { _id: 'PR40', leadId: 'L40', name: 'Supervision site', kind: 'web', stage: 'build', createdAt: fromNow(-40), revisions: { max: 2, used: 1, log: [{ at: fromNow(-8), note: '', extra: false }] }, invoices: [acctInvoice('legacy', 'Deposit for the supervision site', 150, fromNow(2), { kind: 'deposit' })],
    deliverables: [{ label: 'Home page design', done: true, group: '02' }, { label: 'Five pages', done: false, group: '02' }, { label: 'Launch', done: false, group: '02' }] },
  { _id: 'PR41', leadId: 'L41', name: 'Trailer wrap', kind: 'print', stage: 'design', createdAt: fromNow(-20), invoices: [acctInvoice('trucking', 'Setup fee', 300, fromNow(10))] },
];
const ACCT_CALLS = { L40: { at: fromNow(5), end: fromNow(5 + 1 / 48), title: 'Studio meeting', join: 'https://zoom.us/j/fixture' }, L41: { at: fromNow(3), end: fromNow(3 + 1 / 48), title: 'Studio meeting', join: 'https://zoom.us/j/fixture' } };
/* Portal fixes, M4: what a testimonials form has Collected, and the link Rob lets Sharon manage (the PIN only through share_view_pin). */
const ACCT_COLLECTED = { FM41t: { count: 3, team: 2, rows: [{ id: 'FR41b', name: 'Dana', quote: 'Thomas Trucking got my load there a day early.', from: 'Dana', at: '2026-12-16T15:00:00.000Z' }, { id: 'FR41c', name: 'M.K.', quote: 'Always on time, always easy to reach.', from: 'Marcus', at: '2026-12-15T15:00:00.000Z' }, { id: 'FR41a', name: 'Sharon', quote: 'We run on time because the paperwork is done.', from: '', at: '2026-12-14T15:00:00.000Z' }] } };
export const ACCT_SHARE = { FM41t: { on: true, link: `https://app.visualizeclients.com/f/${'shrTESTlegacyTestimon1'}`, pinRequired: true, shareable: true } };
let ACCT_FORMS = acctFormsStore(); // inline forms job: the forms her door answers (FM41, FM41t on L41), fresh with resetAcct
/** Her forms as blockData sends them: where each stands, how far she is, and for a collect form what it Collected. */
const acctFormRows = (id) => ACCT_FORMS.forms.filter(x => x.leadId === id && ['sent', 'answered'].includes(x.status)).map(x => {
  const d = ACCT_FORMS.responses.find(r => r.formId === x.id && r.draft); const answered = x.status === 'answered'; const state = answered ? 'sent' : d ? 'progress' : 'new';
  return { id: x.id, title: x.title, state, pct: { sent: 100, progress: 50, new: 0 }[state], repeat: !!(answered && x.allowRepeat), due: answered || !x.dueAt ? '' : newYorkDay(Date.parse(x.dueAt)), ...(answered ? {} : answeredCount(x, d?.answers || [])), estimateMin: Number(x.estimateMin) || 0,
    ...(x.mode === 'collect' ? { collect: true, collected: ACCT_COLLECTED[x.id] || { count: 0, team: 0, rows: [] }, ...(ACCT_SHARE[x.id] ? { share: ACCT_SHARE[x.id] } : {}) } : {}) };
});
/* Portal asks: her tasks read (?view=tasks) on the single business fixture: one of hers open, one done, one Rob shared, one he added for her. */
export const PORTAL_TASKS = { mine: [{ listId: 'tlp', itemId: 'tp1', project: 'Website', text: 'Send me your opening hours', done: false, due: '2026-12-22', owner: '', addedBy: '' }, { listId: 'fromclient', itemId: 'ctp2', project: '', text: 'Find the old logo files', done: true, due: '', owner: '', addedBy: 'client' }], rob: [{ id: 'tp3', text: 'Build the menu page', state: 'progress', addedBy: '' }, { id: 'ctp4', text: 'Call the printer about the cards', state: 'next', addedBy: 'client' }], showRob: true };
/** Sharon's door over the fixture copy, the way portalAnswer reads it: Main only while two or more businesses are shown, a business
 * that is hidden or not hers is null (the one 404), and each business carries what Rob saved (look, layout) and the ticks she made.
 * Every card, everything that waits on her and every count comes from the door's own functions over the two records. */
const acctFacts = (id) => { const lead = acctDb().find(l => l._id === id); const projects = acctProjects().filter(p => p.leadId === id); return { lead, projects, needs: needsOf(lead, { projects, settings: ACCT_ME, forms: ACCT_FORMS.forms.filter(x => x.leadId === id), drafts: ACCT_FORMS.responses.filter(r => r.leadId === id && r.draft) }) }; };
const acctCards = ({ lead, projects }, meeting) => portalCards(lead, projects, ACCT_ME, { unlocked: true, ctx: { posts: [], sets: [], orders: [], todayKey: newYorkDay(Date.now()), meeting, devices: 0, bookLive: true } });
const acctShown = () => (acctDb()[0].portal.businesses || ['L40']).filter(id => id === 'L40' || acctDb().some(l => l._id === id && l.portal?.homeId === 'L40' && l.portal?.shown === true));
const acctLive = (id) => {
  const x = acctFacts(id); const { lead, projects } = x; const lay = layoutOf(lead, { check: ACCT_CHECK });
  return { client: portalClient(lead), cards: acctCards(x, ACCT_CALLS[id] || null), pinned: false, unlocked: true, paid: false, needs: ownNeeds(x.needs), ...(lay.custom ? { layout: { tabs: lay.tabs }, forms: acctFormRows(id), tasks: tasksOf(lead, projects), projects: projectsOf(lead, projects) } : {}), look: lookOf(lead) };
};
export async function acctRead(biz) {
  const shown = acctShown();
  if (biz) return shown.includes(String(biz)) ? acctLive(String(biz)) : null;
  if (shown.length < 2) return acctLive('L40');
  const per = shown.map(acctFacts); const home = per[0].lead;
  const next = shown.filter(id => ACCT_CALLS[id]).sort((a, b) => ACCT_CALLS[a].at.localeCompare(ACCT_CALLS[b].at))[0];
  const look = next && lookOf(per[shown.indexOf(next)].lead); const cards = acctCards(per[0], next ? { ...ACCT_CALLS[next], biz: next, short: look.short, initials: look.initials, color: look.color } : null);
  return { ...(await accountRead(null, home, per.map(x => x.lead), per.map(x => ({ needs: x.needs, project: projectNow(x.lead, x.projects) })))), client: portalClient(home), cards: cards.filter(c => ['contact', 'book', 'pay', 'meetings', 'notifications'].includes(c.id)), paid: false };
}
/** Her tasks read (?view=tasks) for one business, Your tasks and mine: { tasks }, or null for a business that is not open to her. */
export const acctTasks = (biz) => { const id = String(biz || 'L40'); if (!acctShown().includes(id)) return null; const { lead, projects } = acctFacts(id); return { tasks: tasksOf(lead, projects) }; };
/** task_done on the fixture copy: only a client item on a business she can open, done and doneAt and nothing else. */
export function acctTick(b) {
  const biz = String(b.biz || 'L40');
  if (!acctShown().includes(biz)) return { status: 404, body: { error: 'not found' } };
  const lead = acctDb().find(l => l._id === biz);
  const item = (lead?.checklists || []).find(c => c.id === String(b.listId || ''))?.items?.find(i => i.id === String(b.itemId || ''));
  if (!item || item.client !== true) return { status: 404, body: { error: 'not found' } };
  item.done = b.done === true; item.doneAt = item.done ? new Date().toISOString() : '';
  return { status: 200, body: { ok: true, done: item.done, doneAt: item.doneAt } };
}
export const REVIEW_RESOLVE = { business: 'Lead Business 12', firstName: 'Damian', logoUrl: '/showcase/fixtures/logo.svg', brandHex: '#1d4ed8', googleReviewUrl: 'https://g.page/r/visualize-studio/review', back: '/c/prtlTESTtoken0123456789abcd' };

/* ── Billy's Call Room (part 1): the caller endpoints over a small pile of leads of their own ─────────────────────────
   Raw call_leads documents, shaped by api/_lib/callerView.js on the way out. callerHandler mirrors what
   api/_routes/caller.js does to them closely enough for the screens (the walls themselves are scripts/caller-test.mjs). */
export const CALLER_EMAIL = 'billy@example.com';
export const CALLER_PASSCODE = 'ROOM-TEST';
const cIso = (ms) => new Date(Date.now() + ms).toISOString();
const cLead = (i, business, over = {}) => ({ _id: `C${i}`, business, industry: ['Barber', 'Cafe', 'Detailer', 'Bakery'][i % 4], area: ['Dover', 'Smyrna', 'Middletown'][i % 3], phone: `(302) 555-01${String(i).padStart(2, '0')}`, askFor: i % 2 ? 'Dana' : '', bestWindow: 'Tue to Sat, 9 to 5', stage: 'lead', callStatus: 'not-called', callLog: [], score: 40 + (i * 7) % 55, socials: i % 2 ? { website: 'https://example.com', instagram: 'https://instagram.com/example' } : {}, intel: { gaps: i % 2 ? ['The site does not load on a phone'] : ['No website'], accomplishments: ['4.7 stars on 88 reviews'], dropLines: [] }, reviews: { latest: { count: 88 + i, rating: 4.7 } }, angle: 'The reviews are strong and the brand online does not match them yet.', beforeYouDial: ['Ask for the owner by name'], script: { likelyAnswers: [{ say: 'My nephew does it', respond: 'Makes sense. Is it bringing anyone in?' }, { say: 'Nobody', respond: 'That is what I figured. Here is the thing.' }] }, objections: [], sourceId: i % 2 ? `gmaps:c${i}` : '', createdAt: new Date(Date.now() - (i + 1) * 864e5), listId: '', ...over });
export const callerStore = () => ({
  signedIn: true,
  me: { name: 'Billy', moveOffRobLists: true },
  leads: [
    cLead(1, 'Kims Cafe', { listId: 'CL1' }), cLead(2, 'Sharp Line Barbers', { listId: 'CL1' }), cLead(3, LONG, { listId: 'CL1' }),
    cLead(4, 'Dover Detail Co', { listId: 'CL2' }), cLead(5, 'Free Range Bakery'),
    cLead(6, 'Callback Due Co', { callStatus: 'callback', callbackAt: cIso(-20 * 60e3), callLog: [{ at: cIso(-864e5), outcome: 'callback', note: 'Call after lunch', by: 'billy' }] }),
    cLead(7, 'Callback Tomorrow Co', { callStatus: 'callback', callbackAt: cIso(26 * 3600e3), callLog: [{ at: cIso(-3600e3), outcome: 'callback', note: 'Tomorrow morning', by: 'billy' }] }),
    cLead(8, 'Rang Out Co', { callStatus: 'no-answer', callLog: [{ at: cIso(-2 * 3600e3), outcome: 'no-answer', note: '', by: 'billy' }] }),
    cLead(9, 'Triage Top', { stage: 'triage', score: 90 }), cLead(10, 'Triage Second', { stage: 'triage', score: 70 }), cLead(11, UNBROKEN, { stage: 'triage', score: 55 }),
    cLead(12, 'Parked Co', { stage: 'nurture' }),
    cLead(13, 'Booked By Billy', { stage: 'booked', bookedBy: { who: 'billy', at: cIso(-2 * 864e5) } }), cLead(14, 'Quoted By Billy', { stage: 'deal', bookedBy: { who: 'billy', at: cIso(-9 * 864e5) }, deal: { invoices: [{ id: 'i', status: 'sent' }] } }),
  ],
  lists: [
    { _id: 'CL1', name: 'Dover shops', target: 5, leadIds: ['C1', 'C2', 'C3'], status: 'open', system: false, createdBy: 'billy', callerId: 'billy', createdAt: new Date(Date.now() - 864e5) },
    { _id: 'CL2', name: 'Rob Tuesday', target: 25, leadIds: ['C4'], status: 'open', system: false, createdAt: new Date(Date.now() - 3 * 864e5) },
    { _id: 'CL3', name: 'Callbacks due', target: 500, leadIds: ['C6'], status: 'open', system: true, createdAt: new Date(Date.now() - 30 * 864e5) },
  ],
  today: { calls: 14, talked: 6, booked: 1 },
  posts: [],
});
const cOk = (body) => ({ status: 200, body });
const c404 = () => ({ status: 404, body: { error: 'not found' } });
export function callerHandler(store, method, action, b = {}, { empty = false } = {}) {
  if (action === 'login') { if (String(b.email || '').toLowerCase() === CALLER_EMAIL && String(b.passcode || '').replace(/[\s-]/g, '').toUpperCase() === CALLER_PASSCODE.replace('-', '')) { store.signedIn = true; return cOk({ ok: true, name: store.me.name }); } return { status: 401, body: { error: 'That email or passcode is not right.' } }; }
  if (action === 'logout') { store.signedIn = false; return cOk({ ok: true }); }
  if (!store.signedIn) return { status: 401, body: { error: 'unauthorized' } };
  store.posts.push({ method, action, body: b });
  const mine = () => store.leads.filter(callerMay);
  const view = (l) => callerList(l, new Set(mine().map(x => String(x._id))));
  const leadOf = (id) => mine().find(l => String(l._id) === String(id)) || null;
  const listOf = (id) => store.lists.find(l => String(l._id) === String(id) && !l.system && l.status === 'open') || null;
  const put = (leads, list) => { const ids = leads.map(l => String(l._id)); for (const l of store.lists) if (!l.system && l !== list) l.leadIds = l.leadIds.filter(x => !ids.includes(x)); list.leadIds = [...new Set([...list.leadIds, ...ids])]; for (const l of leads) { l.listId = String(list._id); if (l.stage !== 'lead') l.stage = 'lead'; } if (list.createdBy === 'billy') list.target = Math.max(list.target, list.leadIds.length); };
  const offRob = (leads, target) => leads.filter(l => l.listId && l.listId !== target && store.lists.some(x => String(x._id) === l.listId && !x.system && x.callerId !== 'billy' && x.createdBy !== 'billy'));
  const robGate = (leads, target = '') => { const off = offRob(leads, target); if (!off.length) return null; if (!store.me.moveOffRobLists) return { status: 403, body: { error: 'Rob has locked his lists. Ask him to move it.' } }; if (b.confirm !== true) return { status: 409, body: { error: 'That one is on a list Rob calls.', confirm: true, onRobLists: off.map(l => ({ id: String(l._id), business: l.business, list: store.lists.find(x => String(x._id) === l.listId).name })) } }; return null; };
  const newList = (name, callerId) => { const l = { _id: `CLN${store.lists.length + 1}`, name: String(name || '').trim().slice(0, 80), target: 25, leadIds: [], status: 'open', system: false, createdBy: 'billy', callerId: callerId === 'rob' ? 'rob' : 'billy', createdAt: new Date() }; store.lists.unshift(l); return l; };
  const decline = (l, reason, note) => { l.stage = 'declined'; l.declined = { reason, note: note || '', at: new Date().toISOString(), by: 'billy' }; l.listId = ''; for (const x of store.lists) if (!x.system) x.leadIds = x.leadIds.filter(i => i !== String(l._id)); };
  if (method === 'GET') {
    if (action === 'session') return cOk({ ok: true, name: store.me.name });
    if (action === 'home') return cOk(empty ? { me: store.me, leads: [], lists: [view(store.lists.find(l => l.system))].map(l => ({ ...l, leadIds: [] })), booked: [], today: { calls: 0, talked: 0, booked: 0 } } : { me: store.me, leads: mine().map(callerLead), lists: store.lists.filter(l => l.status === 'open').map(view), booked: store.leads.filter(l => l.bookedBy?.who === 'billy').map(callerBooked), today: store.today });
    if (action === 'open-times') { if (store.failSlots) return { status: 500, body: { error: 'server error' } }; const base = new Date(); base.setUTCMinutes(0, 0, 0); const slots = empty || store.noSlots ? [] : [26, 27, 28, 50, 51, 74, 98, 99, 100].map(h => new Date(base.getTime() + h * 3600e3).toISOString()).filter(x => x !== store.taken && !(store.bookedSlots || []).includes(x)); return cOk({ source: 'hours', slots }); }
    return c404();
  }
  if (action === 'triage') {
    const l = leadOf(b.leadId); if (!l) return c404();
    if (l.stage !== 'triage') return { status: 409, body: { error: 'That one is already sorted.' } };
    if (b.decision === 'snooze') { l.triageSnoozedAt = new Date().toISOString(); return cOk({ ok: true, lead: callerLead(l) }); }
    if (b.decision === 'decline') { decline(l, b.reason, b.note); return cOk({ ok: true, lead: null }); }
    let list = b.listId ? listOf(b.listId) : b.newList !== undefined ? newList(b.newList, 'billy') : null;
    l.stage = 'lead'; if (list) put([l], list);
    return cOk({ ok: true, lead: callerLead(l), list: list ? view(list) : null });
  }
  if (action === 'batch') {
    const leads = (b.leadIds || []).map(leadOf); if (!leads.length || leads.some(x => !x)) return c404();
    const gate = robGate(leads, b.op === 'list' ? String(b.listId || '') : ''); if (gate) return gate;
    if (b.op === 'decline') { leads.forEach(l => decline(l, b.reason, b.note)); return cOk({ ok: true, declined: leads.length }); }
    const list = b.listId ? listOf(b.listId) : newList(b.newList, 'billy'); if (!list) return { status: 400, body: { error: 'That list is closed. Pick another.' } };
    put(leads, list); return cOk({ ok: true, added: leads.length, list: view(list) });
  }
  if (action === 'list') {
    if (b.op === 'create') {
      if (!String(b.name || '').trim()) return { status: 400, body: { error: 'Give the list a name.' } };
      const fill = b.fill || {}; let picked = [];
      if (fill.mode === 'hand') { picked = (fill.leadIds || []).map(leadOf); if (picked.some(x => !x)) return c404(); const gate = robGate(picked); if (gate) return gate; }
      if (fill.mode === 'filter') { const on = new Set(store.lists.filter(l => !l.system).flatMap(l => l.leadIds)); const t = (fill.types || []).map(x => String(x).toLowerCase()); const c = (fill.cities || []).map(x => String(x).toLowerCase()); picked = mine().filter(l => l.stage === 'lead' && (!t.length || t.includes(String(l.industry).toLowerCase())) && (!c.length || c.includes(String(l.area).toLowerCase())) && !on.has(String(l._id))); }
      const list = newList(b.name, b.callerId); if (picked.length) { put(picked, list); list.target = picked.length; }
      return cOk({ ok: true, added: picked.length, list: view(list) });
    }
    const list = listOf(b.id || b.listId); if (!list) return c404();
    if (b.op === 'rename') { if (list.createdBy !== 'billy') return { status: 403, body: { error: 'Rob made that list. Ask him to rename it.' } }; list.name = String(b.name || '').trim() || list.name; return cOk({ ok: true, list: view(list) }); }
    if (b.op === 'skip') { const id = String(b.leadId); if (list.leadIds.includes(id)) list.leadIds = [...list.leadIds.filter(x => x !== id), id]; return cOk({ ok: true, list: view(list) }); }
    return { status: 400, body: { error: 'unknown op' } };
  }
  if (action === 'contact') { const l = leadOf(b.leadId); if (!l) return c404(); if (typeof b.phone === 'string') l.phone = b.phone; if (typeof b.owner === 'string') l.askFor = b.owner; return cOk({ ok: true, lead: callerLead(l) }); }
  if (action === 'outcome') {
    const l = leadOf(b.leadId); if (!l) return c404();
    if (offRob([l], '').length) return { status: 403, body: { error: 'That one is on a list Rob calls. Move it to one of yours first.' } };
    if (b.outcome === 'callback' && b.callbackAt && new Date(b.callbackAt).getTime() <= Date.now()) return { status: 400, body: { error: 'Pick a time that has not passed.' } };
    l.callStatus = b.outcome; l.callLog = [...l.callLog, { at: new Date().toISOString(), outcome: b.outcome, note: b.voicemail ? `Left a voicemail.${b.note ? ` ${b.note}` : ''}` : (b.note || ''), by: 'billy' }];
    if (b.outcome === 'callback') l.callbackAt = b.callbackAt || cIso(20 * 3600e3);
    if (b.outcome === 'no') decline(l, b.reason, b.note);
    else { const list = store.lists.find(x => String(x._id) === l.listId && !x.system); if (list) { list.leadIds = list.leadIds.filter(x => x !== String(l._id)); if (b.outcome === 'no-answer') list.leadIds.push(String(l._id)); else l.listId = ''; } }
    store.today.calls += 1; if (!['no-answer', 'wrong-number'].includes(b.outcome)) store.today.talked += 1;
    return cOk({ ok: true, lead: callerMay(l) ? callerLead(l) : null });
  }
  if (action === 'book') {
    const l = leadOf(b.leadId); if (!l) return c404();
    if (offRob([l], '').length) return { status: 403, body: { error: 'That one is on a list Rob calls. Move it to one of yours first.' } };
    if (!b.at || new Date(b.at).getTime() <= Date.now()) return { status: 400, body: { error: 'Pick a time that has not passed.' } };
    if (store.taken === b.at || (store.bookedSlots || []).includes(b.at)) return { status: 409, body: { error: 'That time was just taken. Pick another.', taken: true } };
    store.bookedSlots = [...(store.bookedSlots || []), b.at];
    l.stage = 'booked'; l.callStatus = 'booked'; l.bookedBy = l.bookedBy || { who: 'billy', at: new Date().toISOString() }; l.listId = ''; for (const x of store.lists) if (!x.system) x.leadIds = x.leadIds.filter(i => i !== String(l._id));
    l.callLog = [...l.callLog, { at: new Date().toISOString(), outcome: 'booked', note: b.notes || '', by: 'billy' }];
    store.today.calls += 1; store.today.talked += 1; store.today.booked += 1;
    return cOk({ ok: true, booked: { business: l.business, word: 'Booked', at: b.at }, rob: { push: true, notes: !!b.notes, draft: true } });
  }
  if (action === 'session') return cOk({ ok: true });
  return c404();
}

/** The open slots the mocks offer (Billy's booking and Rob's New meeting): every weekday 10:00 and 14:00 New York for 14 days. */
export function openSlotsMock(now = Date.now()) {
  const out = [];
  for (let i = 1; i <= 14; i++) {
    const d = new Date(now + i * 864e5);
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    const wd = new Date(`${key}T12:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    for (const h of [10, 14]) { const guess = Date.parse(`${key}T${String(h).padStart(2, '0')}:00:00-05:00`); const off = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(guess)); out.push(new Date(guess + (h - Number(off)) * 3600e3).toISOString()); }
  }
  return out;
}
/** Rob's other Google events the Calendar shows (the Google Calendar job): a dentist late today and an all day trip in three days. */
export function googleEventsMock(now = Date.now()) {
  const day = (n) => new Date(now + n * 864e5);
  const at = (n, h) => { const d = day(n); d.setHours(h, 0, 0, 0); return d; };
  const key = (n) => { const d = day(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  return [
    { id: 'gDentist', title: 'Dentist', start: at(0, 23).toISOString(), end: new Date(at(0, 23).getTime() + 30 * 6e4).toISOString(), allDay: false, link: 'https://www.google.com/calendar/event?eid=gDentist' },
    { id: 'gTrip', title: 'Trip to Baltimore', start: new Date(`${key(3)}T05:00:00Z`).toISOString(), end: new Date(`${key(4)}T05:00:00Z`).toISOString(), allDay: true, link: 'https://www.google.com/calendar/event?eid=gTrip' },
  ];
}
export async function mockRoutes(page, opts = {}) {
  resetAcct(); // the portal builder's fixture account, fresh for each page
  await sampleReset(); await page.addInitScript(samplePageClock); // and the design's sample clients, on their own day
  globalThis.__gcalMockState = opts.gcal || 'not-connected';
  const empty = new Set(opts.empty || []);
  const failing = new Set(opts.fail || []);
  const shareState = {}; // the share door's PIN tries per token, per page
  const shareTeam = { on: true, pin: SHARE_PIN, writes: [] }; // Sharon's team card writes, read back by form-share-ui-test
  page.__shareTeam = shareTeam;
  const delay = opts.delay || 0;
  const session = opts.session === undefined ? true : opts.session;
  const formStore = formsStore(); // custom forms: one store per page (scripts/audit-forms-fixtures.mjs)
  const acctFormStore = ACCT_FORMS; // inline forms job: Sharon's account door answers its own forms (FM41, FM41t on L41)
  // respond(name, data): the resource's failure or empty override wins, then the optional delay.
  const respond = async (r, name, data) => {
    if (failing.has(name)) return r.fulfill(fail());
    if (delay && r.request().method() === 'GET') await wait(delay);
    return r.fulfill(json(empty.has(name) && EMPTY[name] ? EMPTY[name] : data));
  };
  await page.route('**/api/admin/session', r => (session === 'hang' ? new Promise(() => {}) : r.fulfill(json({ authed: !!session }))));
  await page.route('**/api/admin/submissions**', r => respond(r, 'submissions', PAYLOADS.submissions()));
  await page.route('**/api/admin/settings**', r => { if (r.request().method() === 'GET') return respond(r, 'settings', PAYLOADS.settings()); let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ } return r.fulfill(json({ ok: true, ...(Array.isArray(b?.set?.quoteItems) ? { quoteItems: b.set.quoteItems } : {}) })); });
  await page.route('**/api/admin/stripe/**', r => respond(r, 'stripe', PAYLOADS.stripe()));
  /* The Google Calendar job: ?google=1 is Rob's other Google events (two this week when opts.gcal is connected). */
  await page.route('**/api/admin/calendly/events**', r => (new URL(r.request().url()).searchParams.get('google') === '1'
    ? r.fulfill(json(opts.gcal === 'connected' ? { connected: true, events: googleEventsMock() } : { connected: false, events: [] }))
    : respond(r, 'calendly', PAYLOADS.calendly())));
  /* Team (Billy on Rob's side). opts.team: { billy, day, posts } lets a test read what was written and change what is answered. */
  const tm = opts.team || {};
  if (!tm.billy) tm.billy = TEAM_BILLY();
  if (!tm.day) tm.day = TEAM_DAY();
  if (!tm.posts) tm.posts = [];
  await page.route('**/api/admin/team**', (r) => {
    if (failing.has('team')) return r.fulfill(fail());
    const u = new URL(r.request().url()); const method = r.request().method();
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; }
    if (method === 'GET') {
      if (u.searchParams.get('view') === 'day') { const range = u.searchParams.get('range') || 'today'; const none = empty.has('team') || range === 'yesterday'; return r.fulfill(json({ ...tm.day, range, rows: none ? [] : tm.day.rows, stats: none ? { calls: 0, talked: 0, booked: 0, callbacks: 0 } : tm.day.stats, billy: { exists: tm.billy.exists, name: tm.billy.name } })); }
      /* Rob's open times (the Google Calendar job): the slots Billy books from, and whether Google was checked (opts.gcal connected says it was). */
      if (u.searchParams.get('view') === 'open-times') return r.fulfill(json({ source: 'hours', slots: openSlotsMock(), google: opts.gcal === 'connected' ? 'checked' : 'not-checked' }));
      if (u.searchParams.get('view') === 'event-types') return r.fulfill(json({ configured: true, items: [{ uri: 'https://api.calendly.com/event_types/INTRO30', name: 'Intro call', duration: 30 }, { uri: 'https://api.calendly.com/event_types/BRAND60', name: 'Brand session ' + UNBROKEN.slice(0, 20), duration: 60 }] }));
      return r.fulfill(json({ billy: tm.billy }));
    }
    tm.posts.push({ method, body: b });
    if (method === 'PATCH') { Object.assign(tm.billy, b.set || {}, { exists: true }); if (b.set && b.set.canSignIn === true) tm.billy.pausedAt = ''; return r.fulfill(json({ ok: true, billy: tm.billy })); }
    if (b.action === 'reset-passcode') { tm.billy.hasPasscode = true; tm.billy.passcodeSetAt = new Date().toISOString(); return r.fulfill(json({ ok: true, passcode: 'KXMT-7R4Q', billy: tm.billy })); }
    if (b.action === 'pause') { tm.billy.canSignIn = false; tm.billy.pausedAt = new Date().toISOString(); return r.fulfill(json({ ok: true, billy: tm.billy })); }
    if (b.action === 'undo-decline') { const row = tm.day.rows.find(x => x.id === b.rowId); if (!row) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); row.undone = [...new Set([...(row.undone || []), b.leadId])]; return r.fulfill(json({ ok: true, stage: 'lead' })); }
    return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'unknown action' }) });
  });
  await page.route('**/api/admin/log', r => r.fulfill(json({ ok: true, items: [] })));
  // CRM revamp, step 6: every send answers ok; the record's stamps come from the server in production.
  await page.route('**/api/admin/send-email', r => r.fulfill(json({ ok: true, sentAt: NOW_ISO })));
  /* The email system (milestone 3): every admin email action, rendered over the fixtures; failing 'email' breaks the preview. */
  await page.route('**/api/admin/email/**', (r) => {
    if (failing.has('email')) return r.fulfill(fail());
    const u = new URL(r.request().url()); const action = u.pathname.split('/').pop();
    if (empty.has('email') && (action === 'log' || action === 'drafts') && r.request().method() === 'GET') return r.fulfill(json({ items: [] }));
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    const out = emailHandler(r.request().method(), action, Object.fromEntries(u.searchParams.entries()), b);
    return r.fulfill({ status: out.status, contentType: 'application/json', body: JSON.stringify(out.body) });
  });
  await page.route('**/api/unsubscribe**', (r) => {
    const u = new URL(r.request().url());
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    const out = unsubscribeHandler(r.request().method(), Object.fromEntries(u.searchParams.entries()), b);
    return r.fulfill({ status: out.status, contentType: 'application/json', body: JSON.stringify(out.body) });
  });
  await page.route('**/api/admin/call-leads**', (r) => {
    if (r.request().method() === 'GET') {
      if (/[?&]portalTemplates=1/.test(r.request().url())) return r.fulfill(json({ templates: ACCT_TEMPLATES }));
      return respond(r, 'leads', acctPath(page.url()) ? { items: [...leads, ...acctDb()] } : PAYLOADS.leads());
    }
    /* The Google Calendar job: Invite and Retry answer as the server does; nothing here reaches Google. */
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { b = {}; }
    /* The portal builder's ops on Sharon's fixture account. */
    if (b.action === 'portal') { const out = acctOp(b); return r.fulfill({ ...json(out.body), status: out.status }); }
    if (b.action === 'gcal-invite') { const l = leads.find(x => x._id === b.id); return r.fulfill(json(l?.email ? { ok: true, invitedAt: NOW_ISO, to: l.email } : { error: 'No email on file.' }, l?.email ? 200 : 400)); }
    /* Task to Google (Calendar job): the task row's Retry answers with the lists, the event now on Google. */
    if (b.action === 'gcal-task-retry') { const l = leads.find(x => x._id === b.id); const lists = (l?.checklists || []).map(c => ({ ...c, items: (c.items || []).map(i => (i.gcalPending ? { ...i, gcalPending: '', gcalEventId: 'evtTASKRETRY' } : i)) })); return r.fulfill(json({ ok: true, checklists: lists })); }
    if (b.action === 'gcal-retry') { const l = leads.find(x => x._id === b.id); const m = { ...(l?.meeting || {}), gcal: { eventId: 'evtRETRY', htmlLink: 'https://www.google.com/calendar/event?eid=evtRETRY', meetUrl: 'https://meet.google.com/abc-defg-hij', invitedAt: '' } }; delete m.gcalPending; return r.fulfill(json({ ok: true, gcal: 'created', meeting: m })); }
    return r.fulfill(json({ ok: true, item: { ...leads[0], _id: 'LNEW' } }));
  });
  await page.route('**/api/admin/orders**', r => (r.request().method() === 'GET' ? respond(r, 'orders', PAYLOADS.orders()) : r.fulfill(json({ ok: true, created: 2, item: { ...orders[0], _id: 'ONEW' } }))));
  await page.route('**/api/admin/concept-packs**', r => respond(r, 'packs', PAYLOADS.packs()));
  await page.route('**/api/admin/concept-sets**', (r) => {
    const m = r.request().method();
    if (m === 'GET') return respond(r, 'sets', PAYLOADS.sets());
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    if (m === 'POST') return r.fulfill(json({ ok: true, item: { ...sets[1], ...body, _id: 'SNEW', status: 'draft', token: 'cncpNEWtoken0123456789abcdef', feedback: [], createdAt: NOW_ISO, updatedAt: NOW_ISO } }));
    const cur = sets.find(x => String(x._id) === String(body.id)) || sets[0];
    const { regenerate, ...set } = body.set || {};
    return r.fulfill(json({ ok: true, item: { ...cur, ...set, ...(regenerate ? { token: 'cncpREGENtoken0123456789abcde' } : {}), ...(set.status === 'sent' && cur.status !== 'sent' ? { sentAt: NOW_ISO } : {}), updatedAt: NOW_ISO } }));
  });
  /* The public concepts endpoint (Concepts rebuild, Part 5): the fixture set
     by its token, byte-identical 404s for anything else, and the client's
     three actions against the in-memory copy. */
  await page.route('**/api/concepts**', (r) => {
    const url = new URL(r.request().url());
    const token = url.searchParams.get('token') || '';
    const s = sets.find(x => x.token === token && !x.archived && x.status !== 'draft');
    const dead = () => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
    if (!s) return dead();
    if (r.request().method() === 'POST') {
      let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
      const d = s.directions.find(x => x.id === body.directionId);
      const reply = (status, payload) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) });
      if (body.action === 'decide') {
        if (s.approvalMode !== 'review') return reply(409, { error: 'This set is a pick one.' });
        if (s.submittedAt) return reply(409, { error: 'Your answers are already sent.' });
        if (!d) return dead();
        if (d.needsDecision === false) return reply(400, { error: 'That one is for reference, nothing to decide.' });
        if (!['approved', 'changes', 'pass'].includes(body.status) || (body.status === 'pass' && !s.allowPass)) return reply(400, { error: 'unknown answer' });
        if (body.status === 'changes' && !String(body.note || '').trim()) return reply(400, { error: 'Say what should change first.' });
        d.decision = { status: body.status, note: String(body.note || '').slice(0, 1000), decidedAt: new Date().toISOString() };
        return reply(200, { ok: true, decision: d.decision });
      }
      if (body.action === 'submit') {
        if (s.approvalMode !== 'review') return reply(409, { error: 'This set is a pick one.' });
        if (s.submittedAt) return reply(409, { error: 'Your answers are already sent.' });
        const need = s.directions.filter(x => x.needsDecision !== false);
        const open = need.filter(x => !x.decision);
        if (open.length) return reply(400, { error: 'Answer every one first.', remaining: open.map(x => x.id) });
        const at = new Date().toISOString();
        const answers = need.map(x => ({ directionId: x.id, name: x.name, ...x.decision }));
        s.status = answers.some(a => a.status === 'changes') || answers.every(a => a.status === 'pass') ? 'changes' : 'approved';
        s.submittedAt = at; s.submissions = [...(s.submissions || []), { id: 'subN', at, name: String(body.name || ''), status: s.status, answers }];
        s.feedback.push({ at, directionId: '', action: 'submit', name: String(body.name || '').slice(0, 80), note: '' });
        return reply(200, { ok: true, status: s.status });
      }
      if (s.approvalMode === 'review' && (body.action === 'approve' || body.action === 'change')) return reply(409, { error: 'This set is answered one by one.' });
      if (body.action !== 'note' && !d) return dead();
      if (s.status === 'approved') return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'This set is already decided.' }) });
      if (body.action === 'change' && !String(body.note || '').trim()) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'note required' }) });
      const at = new Date().toISOString();
      s.feedback.push({ at, directionId: d ? d.id : '', action: body.action, name: String(body.name || '').slice(0, 80), note: String(body.note || '').slice(0, 1000) });
      if (body.action === 'approve') { s.status = 'approved'; s.approvedDirectionId = d.id; s.approvedAt = at; }
      if (body.action === 'change') s.status = 'changes';
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: s.status }) });
    }
    if (s.status === 'sent') s.status = 'viewed';
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(publicConceptSet(s)) });
  });
  /* Analytics (the nav revamp, milestone 6): the same rules the route runs, over the fixture records, for the range asked. */
  /* Review links: the public /api/review door, by the fixture token on Lead Business 12; anything else is the 404 the real route sends. A POST answers ok. */
  /* Rob's read only preview (client app job): /api/admin/client-app?view=portal|planner&id=, the client door's own answer. */
  await page.route('**/api/admin/client-app**', async (r) => {
    const u = new URL(r.request().url());
    if (r.request().method() === 'POST') return r.fulfill(json({ ok: true, code: { set: false, setAt: '', locked: false, lockedUntil: '', fails: 0 } }));
    const view = u.searchParams.get('view'); const id = u.searchParams.get('id');
    /* Inline forms job: Rob's preview reads a form block's form through the door's own read (part=form), stamping nothing. */
    const part = u.searchParams.get('part');
    if (view === 'portal' && (part === 'form' || part === 'forms') && (id === 'L12' || id === 'L40')) {
      const out = id === 'L40' ? formsDoorHandler(acctFormStore, { action: 'form_get', ...(part === 'form' ? { id: u.searchParams.get('form') } : {}) }, { leadId: u.searchParams.get('biz') || 'L40' }) : formsDoorHandler(formStore, { action: 'form_get', ...(part === 'form' ? { id: u.searchParams.get('form') } : {}) });
      return r.fulfill({ ...json(out.body), status: out.status });
    }
    /* The other parts of her app a preview reads: the open times, and her tasks and mine (view=tasks). */
    if (view === 'portal' && part === 'times' && (id === 'L12' || id === 'L40')) return r.fulfill(json({ slots: PORTAL_TIMES() }));
    if (view === 'tasks' && (id === 'L12' || id === 'L40')) { const t = id === 'L12' ? { tasks: PORTAL_TASKS } : acctTasks(u.searchParams.get('biz')); if (t) return r.fulfill(json(t)); }
    if (view === 'portal' && id === 'L12') return r.fulfill(json(PORTAL_RESOLVE));
    if (view === 'portal' && id === 'L40') { const out = await acctRead(u.searchParams.get('biz') || ''); if (out) return r.fulfill(json(out)); } // the portal builder: Sharon's account
    const pl = plannerLeadFor(leads.find(l => l._id === id), u.searchParams.get('biz') || '');
    if (view === 'planner' && pl) return r.fulfill(json(plannerAnswer(pl, u.searchParams)));
    return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
  });
  /* The client app (client app job): the code door, /api/app/:action. The session is the vz_client cookie, which in the audits
     names the fixture client's link (appSignIn sets it; the real cookie is signed and HttpOnly). APP_TOKENS: PORTAL_TOKEN is
     Lead Business 12's portal with a code set (sign in, or straight in when this device is it), plnrTEST and plnrCLEAR are
     L11's planner (a planner only client), APP_SET_TOKEN a client with no code yet, APP_LOCK_TOKEN a code locked for twelve
     minutes. The right code is APP_CODE; identifier APP_IDENTIFIER signs in as the portal client. */
  await page.route('**/api/app/**', async (r) => {
    const u = new URL(r.request().url());
    const a = u.pathname.split('/').pop();
    const m = r.request().method();
    const who = await appSession(r);
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { body = {}; }
    const cookieFor = async (t) => { await page.context().addCookies([{ name: 'vz_client', value: t, url: new URL(page.url()).origin }]).catch(() => {}); };
    const done = async (t) => { await cookieFor(t); return r.fulfill(json({ ok: true, ...appMe(t) })); };
    if (m === 'GET' && a === 'me') return r.fulfill(json(who ? { signedIn: true, ...appMe(who) } : { signedIn: false, textRob: '5550100100' }));
    if (m === 'GET' && a === 'token') {
      const t = u.searchParams.get('token') || '';
      if (t === APP_SET_TOKEN) return r.fulfill(json({ step: 'set', lock: null }));
      if (t === APP_LOCK_TOKEN) return r.fulfill(json({ step: 'signin', lock: { hard: false, minutes: 12 } }));
      if (!APP_TOKENS.includes(t)) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
      return r.fulfill(json({ step: who && appMe(who).leadId === appMe(t).leadId ? 'in' : 'signin', lock: null }));
    }
    if (m === 'POST' && a === 'signout') { await page.context().clearCookies({ name: 'vz_client' }).catch(() => {}); return r.fulfill(json({ ok: true })); }
    if (m === 'POST' && a === 'set') {
      if (body.token !== APP_SET_TOKEN) return r.fulfill({ status: body.token && APP_TOKENS.includes(body.token) ? 409 : 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
      const c = codeShape(body.code);
      if (!c) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'four digits' }) });
      if (String(body.again) !== c) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'mismatch' }) });
      if (isWeakCode(c)) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'weak' }) });
      return done(PORTAL_TOKEN);
    }
    if (m === 'POST' && a === 'signin') {
      if (body.token === APP_LOCK_TOKEN) return r.fulfill({ status: 423, contentType: 'application/json', body: JSON.stringify({ error: 'locked', hard: false, minutes: 12 }) });
      const t = body.token ? (APP_TOKENS.includes(body.token) ? body.token : '') : (String(body.identifier || '').trim().toLowerCase() === APP_IDENTIFIER ? PORTAL_TOKEN : '');
      if (!t || body.code !== APP_CODE) return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'did not match' }) });
      return done(t);
    }
    if (a === 'share_open' || a === 'share_pin' || a === 'share_submit') {
      const tk = m === 'GET' ? u.searchParams.get('token') || '' : String(body.token || '');
      const notOpen = { status: 404, contentType: 'application/json', body: JSON.stringify({ error: "This link isn't open" }) };
      if (![SHARE_TOKEN, SHARE_OPEN_TOKEN].includes(tk) || failing.has('share') && a === 'share_open') return r.fulfill(failing.has('share') && [SHARE_TOKEN, SHARE_OPEN_TOKEN].includes(tk) ? fail() : notOpen);
      const st = shareState[tk] || (shareState[tk] = { wrong: 0, unlocked: tk === SHARE_OPEN_TOKEN });
      const tmpl = formFromTemplate('testimonials');
      const form = { ...tmpl, title: 'Testimonials', allowRepeat: false, fields: tmpl.fields.filter(f => f.type !== 'file') };
      const view = () => ({ title: 'Testimonials', business: 'Thomas Trucking', look: ACCT_LOOKS.L41, sharedBy: 'Sharon', estimateMin: 5, pin: !st.unlocked, full: false, form: st.unlocked ? form : null });
      if (a === 'share_open') return r.fulfill(json(view()));
      if (a === 'share_pin') {
        if (st.wrong >= 5) return r.fulfill({ status: 423, contentType: 'application/json', body: JSON.stringify({ error: 'locked', minutes: 15 }) });
        if (String(body.pin || '') !== SHARE_PIN) { st.wrong++; return r.fulfill(st.wrong >= 5 ? { status: 423, contentType: 'application/json', body: JSON.stringify({ error: 'locked', minutes: 15 }) } : { status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'did not match', left: 5 - st.wrong }) }); }
        st.wrong = 0; st.unlocked = true; return r.fulfill(json(view()));
      }
      if (!st.unlocked) return r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'pin' }) });
      const ans = body.answers || {};
      const missing = [...(String(body.senderName || '').trim() ? [] : [{ group: 0, field: 'senderName', label: 'Your name' }]),
        ...form.fields.filter(f => f.required && (Array.isArray(ans[f.id]) ? !ans[f.id].length : !String(ans[f.id] || '').trim())).map(f => ({ group: 0, field: f.id, label: f.label }))];
      if (missing.length) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'answer the questions marked required', missing }) });
      return r.fulfill(json({ ok: true, line: 'Sent. Thank you.' }));
    }
    return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
  });
  /* Client portal: the public /api/portal door by the fixture token; the pin door answers the fixture PIN with an unlock and 401 otherwise. `?pin=1` on the page URL is the audit's way to the locked state. */
  await page.route('**/api/portal**', async (r) => { const u = new URL(r.request().url()); const token = await appSession(r); if (!token) return r.fulfill(signInFirst()); const acct = token === PORTAL_ACCT_TOKEN; if (token !== PORTAL_TOKEN && !acct) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); if (r.request().method() === 'POST') { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { body = {}; } if (body.action === 'task_done') { if (!acct) return r.fulfill(json({ ok: true, done: !!body.done, doneAt: body.done ? new Date().toISOString() : '' })); const out = acctTick({ ...body, biz: u.searchParams.has('biz') ? u.searchParams.get('biz') : body.biz }); return r.fulfill({ ...json(out.body), status: out.status }); } if (acct && String(body.action || '').startsWith('share_')) { const share = ACCT_SHARE[String(body.id || '')]; if (!share) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); if (body.action === 'share_view_pin') return r.fulfill(json({ ok: true, pin: shareTeam.pin })); if (body.action === 'share_pin_new') { shareTeam.pin = SHARE_TEAM_PIN; shareTeam.writes.push('pin_new'); return r.fulfill(json({ ok: true, pin: shareTeam.pin })); } if (body.action === 'share_toggle') { shareTeam.on = body.on === true; shareTeam.writes.push(shareTeam.on ? 'on' : 'off'); return r.fulfill(json({ ok: true, share: { on: shareTeam.on, link: share.link, pinRequired: true, shareable: true } })); } return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'bad action' }) }); } if (String(body.action || '').startsWith('form_')) { if (failing.has('forms')) return r.fulfill(fail()); const out = acct ? formsDoorHandler(acctFormStore, body, { leadId: u.searchParams.get('biz') || 'L40' }) : formsDoorHandler(formStore, body, { empty: empty.has('forms') || /[?&]empty=1/.test(page.url()) }); return r.fulfill({ ...json(out.body), status: out.status }); } if (body.action === 'approve') return r.fulfill(json({ ok: true, item: { id: body.id, status: body.decision, note: body.note || '' } })); if (body.action === 'push_on' || body.action === 'push_off') return r.fulfill(json({ ok: true, on: body.action === 'push_on', devices: body.action === 'push_on' ? 1 : 0 })); if (body.action === 'site_change') return r.fulfill(json({ ok: true, recent: [{ id: 'sc3', text: String(body.text || '').slice(0, 80), at: new Date().toISOString(), image: !!body.image, done: false }], line: "Got it. I'll take a look and let you know when it's live." })); if (body.action === 'reorder') return r.fulfill(json({ ok: true, summary: 'order', subtotalText: '$40', line: "Got it. I'll send you a payment link." })); if (body.action === 'task_add') { const title = String(body.title || '').trim(); if (!title) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Say what needs doing.' }) }); if (body.who !== 'me' && body.who !== 'rob') return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Pick who is doing it.' }) }); return r.fulfill(json({ ok: true, task: { listId: 'fromclient', itemId: `ct${Date.now().toString(36)}`, text: title.slice(0, 120), who: body.who, done: false }, line: body.who === 'me' ? 'Added. It is on your list.' : 'Added. I will see it on my list.' })); } if (body.action === 'tour') return r.fulfill(json({ ok: true, finished: true })); if (body.action === 'message') return r.fulfill(json({ ok: true })); if (body.action === 'review') return r.fulfill(json({ ok: true })); if (body.action === 'call_request') return PORTAL_TIMES().includes(body.start) ? r.fulfill(json({ ok: true, request: body.start })) : r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'that time is not open' }) }); const pin = String(body.pin || ''); return pin === PORTAL_PIN ? r.fulfill(json({ unlock: '9999999999999.fixtureunlock' })) : r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'That PIN is not it.' }) }); } if (u.searchParams.get('view') === 'times') return r.fulfill(json({ slots: PORTAL_TIMES() })); if (u.searchParams.get('view') === 'tasks') { const t = acct ? acctTasks(u.searchParams.get('biz')) : { tasks: PORTAL_TASKS }; return t ? r.fulfill(json(t)) : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); } if (acct) { const out = await acctRead(u.searchParams.get('biz') || ''); return out ? r.fulfill(json(out)) : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); } const locked = page.url().includes('pin=1') && !u.searchParams.get('unlock'); return r.fulfill(json(locked ? PORTAL_PIN_RESOLVE : page.url().includes('paid=1') ? PORTAL_PAID_RESOLVE : (/[?&]empty=1/.test(page.url()) ? PORTAL_EMPTY_RESOLVE : PORTAL_RESOLVE))); });
  await page.route('**/api/review**', (r) => { const u = new URL(r.request().url()); const token = u.searchParams.get('token') || ''; if (token !== REVIEW_TOKEN) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) }); if (r.request().method() === 'POST') return r.fulfill(json({ ok: true })); return r.fulfill(json(REVIEW_RESOLVE)); });
  await page.route('**/api/admin/analytics**', (r) => { if (failing.has('analytics')) return r.fulfill(fail()); const range = new URL(r.request().url()).searchParams.get('range') || 'month'; return r.fulfill(json(empty.has('analytics') ? computeAnalytics([], [], { range }) : computeAnalytics(leads, projects, { range }))); });
  await page.route('**/api/admin/lists**', (r) => {
    const m = r.request().method();
    if (m === 'GET') return respond(r, 'lists', PAYLOADS.lists());
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    if (m === 'POST') return r.fulfill(json({ ok: true, item: { _id: 'LSNEW', target: 25, window: 'any', leadIds: [], status: 'open', system: false, scheduledFor: '', ...body, createdAt: NOW_ISO, updatedAt: NOW_ISO } }));
    if (m === 'DELETE') return r.fulfill(json({ ok: true }));
    const cur = lists.find(x => String(x._id) === String(body.id)) || lists[1];
    return r.fulfill(json({ ok: true, item: { ...cur, ...(body.set || {}), updatedAt: NOW_ISO } }));
  });
  await page.route('**/api/admin/projects**', r => (r.request().method() === 'GET' ? respond(r, 'projects', PAYLOADS.projects()) : r.fulfill(json({ ok: true, item: { ...projects[0], _id: 'PNEW' } }))));
  /* Quotes: a small store over the fixture quotes. A POST makes one (or copies one, { from }), a PATCH merges its set and stamps a status the
     way the route does, a DELETE hides it. opts.quotes swaps the store, `fail: ['quotes']` breaks it, `empty: ['quotes']` empties the list. */
  const qs = (opts.quotes || QUOTES).map(x => ({ ...x }));
  const whoOf = (leadId) => { const l = leads.find(x => String(x._id) === String(leadId)); return { business: l?.business || '', person: l?.askFor || '' }; };
  await page.route('**/api/admin/quotes**', (r) => {
    if (failing.has('quotes')) return r.fulfill(fail());
    const m = r.request().method(); const u = new URL(r.request().url());
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    const now = new Date().toISOString();
    if (m === 'GET') {
      const id = u.searchParams.get('id');
      if (!id) return respond(r, 'quotes', { items: qs.filter(x => !x.deleted) });
      const it = empty.has('quotes') ? null : qs.find(x => String(x._id) === id && !x.deleted);
      return it ? r.fulfill(json({ item: it })) : r.fulfill({ ...json({ error: 'not found' }), status: 404 });
    }
    if (m === 'POST') {
      const from = body.from ? qs.find(x => String(x._id) === String(body.from)) : null;
      const src = from ? { leadId: from.leadId, lines: from.lines, retainerPitch: from.retainerPitch, note: from.note, privateNote: from.privateNote, validDays: from.validDays } : { leadId: body.leadId || '', lines: body.lines || [], retainerPitch: body.retainerPitch !== false, note: body.note || '', privateNote: body.privateNote || '', validDays: body.validDays || 30 };
      const item = { _id: `QN${qs.length + 1}`, number: `Q-${String(qs.length + 1).padStart(4, '0')}`, ...src, ...whoOf(src.leadId), status: 'draft', emailLogId: '', by: { who: 'rob', at: now }, sentAt: '', decidedAt: '', deleted: false, createdAt: now, updatedAt: now };
      qs.unshift(item);
      return r.fulfill(json({ ok: true, item }));
    }
    if (m === 'DELETE') { const it = qs.find(x => String(x._id) === u.searchParams.get('id')); if (it) it.deleted = true; return r.fulfill(json({ ok: true })); }
    const it = qs.find(x => String(x._id) === String(body.id) && !x.deleted);
    if (!it) return r.fulfill({ ...json({ error: 'not found' }), status: 404 });
    const set = body.set || {};
    if (set.status && set.status !== it.status) {
      if (set.status === 'sent' && !it.sentAt) set.sentAt = now;
      set.decidedAt = set.status === 'accepted' || set.status === 'declined' ? now : '';
      if (set.status === 'draft') set.sentAt = '';
    }
    Object.assign(it, set, set.leadId !== undefined ? whoOf(set.leadId) : {}, { updatedAt: now });
    return r.fulfill(json({ ok: true, item: it }));
  });
  const docStore = docsStore(opts.docs || DOCS);
  /* Custom forms (scripts/audit-forms-fixtures.mjs): the admin route; the door's form_* actions are in the portal route. */
  await page.route('**/api/admin/forms**', async (r) => {
    if (failing.has('forms')) return r.fulfill(fail());
    const u = new URL(r.request().url()); let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    if (delay && r.request().method() === 'GET') await wait(delay);
    const out = formsAdminHandler(formStore, r.request().method(), Object.fromEntries(u.searchParams.entries()), b, { empty: empty.has('forms') });
    return r.fulfill({ ...json(out.body), status: out.status });
  });
  await page.route('**/api/admin/docs**', async (r) => {
    const method = r.request().method();
    const u = new URL(r.request().url());
    const query = Object.fromEntries(u.searchParams.entries());
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    if (failing.has('docs')) return r.fulfill(fail());
    /* The audit's empty state for a doc: the doc is not there (its screen says so), the way an emptied list says it has none. */
    if (method === 'GET' && query.id && empty.has('docs')) return r.fulfill({ ...json({ error: 'not found' }), status: 404 });
    if (method === 'GET' && !query.id && !query.templates && !query.deleted && !query.leadId) return respond(r, 'docs', { items: docsHandler(docStore, 'GET', {}, {}).body.items });
    if (opts.docsSaveFails && method !== 'GET') return r.fulfill(fail());
    const out = docsHandler(docStore, method, query, body);
    return r.fulfill({ ...json(out.body), status: out.status });
  });
  /* Sticky notes (stickies job): opts.stickies seeds the store, page.__stickies is the store a test reads back; fail and empty
     name 'stickies' (an emptied list still takes writes, so the composer works on the first time state). */
  const stickyStore = stickiesStore(opts.stickies || STICKIES());
  page.__stickies = stickyStore;
  await page.route('**/api/admin/stickies**', async (r) => {
    const method = r.request().method();
    const query = Object.fromEntries(new URL(r.request().url()).searchParams.entries());
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    if (failing.has('stickies')) return r.fulfill(fail());
    if (method === 'GET' && empty.has('stickies')) return respond(r, 'stickies', { items: [] });
    if (delay && method === 'GET') await wait(delay);
    const out = stickiesHandler(stickyStore, method, query, body);
    return r.fulfill({ ...json(out.body), status: out.status });
  });
  await page.route('**/api/admin/suggestions**', r => (r.request().method() === 'GET' ? respond(r, 'suggestions', PAYLOADS.suggestions()) : r.fulfill(json({ ok: true }))));
  await page.route('**/api/admin/posts**', r => {
    if (r.request().method() === 'GET') return respond(r, 'posts', PAYLOADS.posts());
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    /* Planner v2: the batch send answers the ids that qualify (a post being made, a picture or a video file, a caption), as the route does. */
    if (r.request().method() === 'POST' && b.action === 'send-review') {
      const ids = (b.ids || []).map(String).filter(id => { const p = posts.find(x => String(x._id) === id && String(x.leadId) === String(b.leadId)); return p && (p.status || 'making') === 'making' && (p.kind || 'post') === 'post' && (p.imageUrl || p.video?.url) && String(p.caption || '').trim(); });
      return r.fulfill(json({ ok: true, ids }));
    }
    return r.fulfill(json({ ok: true, item: { ...posts[0], _id: 'PONEW' } }));
  });
  await page.route('**/api/push-key', r => r.fulfill(json({ key: null })));
  /* Billy's Call Room: every caller endpoint over its own small store. `fail: ['caller']` breaks the home read, `empty: ['caller']` empties it,
     opts.callerSignedOut starts at the sign in page, opts.caller is the store itself when a test wants to read what was posted. */
  const cs = opts.caller || callerStore();
  if (opts.callerSignedOut) cs.signedIn = false;
  await page.route('**/api/caller/**', async (r) => {
    const u = new URL(r.request().url()); const action = u.pathname.split('/').pop(); const method = r.request().method();
    if (failing.has('caller') && method === 'GET' && action !== 'session') return r.fulfill(fail());
    if (delay && method === 'GET' && action !== 'session') await wait(delay);
    let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch { /* empty */ }
    const out = callerHandler(cs, method, action, b, { empty: empty.has('caller') });
    return r.fulfill({ status: out.status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(out.body) });
  });
  // Site Prompt 3: the public showcase endpoint the marketing Clients page reads.
  /* The client facing planner (planner prompt 3): api/planner.js answers one
     client's month for a token, and answers 404 for anything it does not
     recognise, which is the page's dead end state. */
  await page.route('**/api/planner**', async (r) => {
    const url = new URL(r.request().url());
    const token = await appSession(r);
    if (!token) return r.fulfill(signInFirst());
    /* Planner v2: Home with nothing waiting. The clear token reads L11's month with every post in review shown as approved, so the
       audits see the caught up state without a second planner client (and without changing L11's posts for the screens after it). */
    const CLEAR = 'plnrCLEARtoken0123456789abcd';
    let sent = {}; try { sent = JSON.parse(r.request().postData() || '{}') || {}; } catch { sent = {}; }
    const home = leads.find(l => l.planner?.token === token || l.portal?.token === token || ((token === CLEAR || token === APP_CAROUSEL_TOKEN) && l._id === 'L11'));
    const lead = plannerLeadFor(home, url.searchParams.get('biz') || sent.biz || '');
    if (!lead) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
    if (token === CLEAR || token === APP_CAROUSEL_TOKEN) {
      if (r.request().method() !== 'GET') return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
      const body = plannerAnswer(lead, url.searchParams);
      const keep = (p) => token === APP_CAROUSEL_TOKEN && (p.slides || []).length > 1;
      const said = (list) => list.map(p => (p.status === 'review' && !keep(p) ? { ...p, status: 'approved' } : p));
      Object.assign(body, { posts: said(body.posts), near: said(body.near), waiting: body.waiting.filter(keep) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (r.request().method() === 'POST') {
      const body = sent;
      /* Planner v2, part 3: the alerts switches (booleans only) and this device, answered as the real door does. */
      if (body.action === 'alerts') {
        const a = body.alerts;
        if (!a || typeof a !== 'object' || Array.isArray(a) || !Object.keys(a).length || Object.keys(a).some(k => !['review', 'today', 'ideas'].includes(k) || typeof a[k] !== 'boolean')) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'alerts are on or off' }) });
        lead.planner.alerts = { ...(lead.planner.alerts || {}), ...a };
        const al = lead.planner.alerts;
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, alerts: { review: al.review !== false, today: al.today !== false, ideas: al.ideas !== false } }) });
      }
      if (body.action === 'push_on' || body.action === 'push_off') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, on: body.action === 'push_on', devices: body.action === 'push_on' ? 1 : 0 }) });
      /* The client's idea (milestone 3): stored on the fixture so the Ideas
         tab shows it straight after sending. */
      if (body.action === 'suggest') {
        if (!String(body.subject || '').trim()) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Say what it is about and I can make it.' }) });
        const doc = { _id: `SG${suggestions.length + 1}`, leadId: lead._id, kind: body.kind || 'post', subject: String(body.subject).slice(0, 120), goal: body.goal || 'other', details: String(body.details || '').slice(0, 1000), preferredDate: body.preferredDate || '', link: body.link || '', photos: Array.isArray(body.photos) ? body.photos.slice(0, 3) : [], status: 'new', postId: '', note: '', seenAt: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        suggestions.push(doc);
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, suggestion: plannerPublicSuggestion(doc) }) });
      }
      const p = posts.find(x => String(x._id) === String(body.postId) && String(x.leadId) === String(lead._id));
      if (!p) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
      /* Planner v2: I posted it, on an approved post of kind post only; anything else is the same 404. */
      if (body.action === 'posted') {
        if ((p.kind || 'post') !== 'post' || p.status !== 'approved') return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
        Object.assign(p, { status: 'posted', postedAt: new Date().toISOString(), postedBy: 'client', decidedAt: new Date().toISOString() });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'posted' }) });
      }
      if (p.status !== 'review') return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'That post is not waiting for approval any more.' }) });
      if (body.action === 'request-change' && !String(body.note || '').trim()) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'note required' }) });
      p.status = body.action === 'approve' ? 'approved' : 'making';
      if (body.action === 'request-change') { p.clientNote = String(body.note).slice(0, 500); p.clientNoteAt = new Date().toISOString(); p.changeReason = ['photo', 'words', 'date', 'other'].includes(body.reason) ? body.reason : ''; }
      p.decidedAt = new Date().toISOString();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: p.status }) });
    }
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(plannerAnswer(lead, url.searchParams)) });
  });
  await page.route('**/api/showcase**', (r) => {
    const u = new URL(r.request().url());
    const slug = u.searchParams.get('slug');
    if (empty.has('showcase')) return r.fulfill(json(slug ? {} : { clients: [], landing: { logoStrip: [], work: [], testimonials: [], stats: {} } }));
    if (failing.has('showcase')) return r.fulfill(fail());
    if (slug) {
      const client = SHOWCASE_CLIENTS.find(c => c.slug === slug);
      return client ? r.fulfill(json(client)) : r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not found' }) });
    }
    return r.fulfill(json(SHOWCASE_PAYLOAD));
  });
  // Google Fonts never resolves inside the audit sandbox; answer with an empty stylesheet
  // (after `fontsDelay` ms) so first paint measurements are not bound to a 12 second timeout.
  await page.route('https://fonts.googleapis.com/**', async (r) => { if (opts.fontsDelay) await wait(opts.fontsDelay); return r.fulfill({ status: 200, contentType: 'text/css', body: '' }); });
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  /* The design's sample clients, over the doors above: signed in as one of them, or Rob's preview of one, the real handlers answer. */
  await page.route(/\/api\/(app\/|portal|planner|admin\/client-app)/, async (r) => {
    const u = new URL(r.request().url()); const rob = u.pathname === '/api/admin/client-app';
    const as = rob ? sampleOf(u.searchParams.get('id')) && 'rob' : SAMPLE_TOKENS[await appSession(r)];
    if (!as || /\/share_/.test(u.pathname)) return r.fallback();
    if (delay) await wait(delay);
    const out = await sampleAnswer({ as, method: r.request().method(), path: u.pathname + u.search, body: r.request().postData() || '' });
    if (u.pathname === '/api/app/signout') await page.context().clearCookies({ name: 'vz_client' }).catch(() => {});
    return r.fulfill(out);
  });
  await page.route(/\/__(pics|files)\//, (r) => { const pic = samplePicture(new URL(r.request().url()).pathname); return pic ? r.fulfill({ status: 200, ...pic }) : r.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }); });
  // Registered last so they win over the broader submissions and call-leads routes above.
  await page.route('**/api/admin/submissions?deleted=1**', r => r.fulfill(json({ items: items.slice(0, 2).map(x => ({ ...x, deleted: true, deletedAt: NOW_ISO })) })));
  await page.route('**/api/admin/call-leads?deleted=1**', r => r.fulfill(json({ items: leads.slice(0, 2).map(x => ({ ...x, deleted: true, deletedAt: NOW_ISO })) })));
}
