/* The approved design's two sample accounts as DATABASE documents, so the REAL handlers answer them on any build (portal next).
 *
 *   accountStores({ base, tour })   fresh stores { call_leads, projects, posts, suggestions, forms, form_responses, orders, settings }. base is
 *                             where the sample pictures are served from (scripts/portal-serve.mjs passes its own address)
 *   ACCOUNTS                  damian, sharon and everything: the lead, the portal token, the ids a test names
 *   PIN                       the clock: Mon, Dec 28, 2026, 5:30 PM in New York (22:30 UTC)
 *
 *   damian      Northside Detailing: the planner, p1 to p7, two ads, an idea, payment 3 of 6 due today, the business questions,
 *               the business card approval, the photos task, two tasks of his own, two asked for changes, two delivered print
 *               orders, the website project, files, updates, the call
 *   sharon      Legacy Therapy (the home, lt) and Thomas Trucking (linked, tt, the page Rob built: tabs Home and Money), the call on
 *               both. Her two own tasks: the open one on tt, the ticked one on lt, so All businesses holds each once (the design
 *               draws the same two again on lt; a task lives on one record, and a second open copy would add to what needs her)
 *   everything  Damian's data and what else turns on every card Home can show at once: two asks, a second form, the review ask
 *
 * The data is docs/portal-approved/code/logic.js to the letter; every document has the shape the real routes write (posts.js,
 * forms.js, call-leads.js, projects.js, settings.js and portalBlocks.js). Sample people, sample amounts, no real client.
 *
 * WHAT THE DESIGN SHOWS AND THE SCHEMA (OR A DOOR) HAS NO PLACE FOR
 *   Posts      a post has no title: "Salt season is here" and the rest live nowhere. The caption is all a client sees. An ad has
 *              ad.name; logic.js gives an ad no button text and no last day, so 'Book now', 'Learn more' and the end dates are
 *              stand ins. "Instagram" is held as platforms; a post's account handle is not. The two practice posts are the app's own.
 *   Ideas      Rob's answer "Yes. It's in the plan for Sat, Jan 9." is on suggestions.note, which the door sends for a declined
 *              idea only; the day an idea is planned for has no field (postId would have to name a post dated that day).
 *   Approvals  no field for why ("Check the name and number. ...") or for what happens after a yes ("Approved. I print it next.").
 *   Tasks      the why is on the item's note, which no client door sends; a needs_you item also carries no due date. An open task
 *              the client added herself is client: true, so today's Needs you counts it as something Rob is waiting on.
 *   Forms      an open form always waits on the client (needsOf today, SPEC 3 too), so Thomas Trucking has the truck questions beside
 *              the DOT number; logic.js leaves them out of its list and says "1 thing for you".
 *   Project    no "what is next" line. One line per stage is stageNotes. A web address must be https to be sent.
 *   Files      a deliverable has no date added and no file type ("PNG and SVG", "Dec 22"); a file is one link, so PNG and SVG are
 *              one row. Folders are 01 to 04 (brand, web, print, source): there is no Social posts and no Documents folder (documents
 *              are portal.documents). Brand colours are plain hexes with no names ("Your blue"). The design calls one file two
 *              names (Social post templates and Post templates: the first, the one a picture shows; Logo files and Logo, full color: the second).
 *              The files door reads ONE project, the newest active one with deliverables, and locks its links until every line on it
 *              is paid, so the finished, paid brand project's files (linked here) are not sent while the website is under way.
 *   Money      Site Care's months are lines on a retainer project, which the invoices card leaves out, so three of Damian's seven
 *              past payments are in the database and not on Money. "The rest is due before launch" is the door's own line only when
 *              an amount is left. The setup fee needs a project to hang on, so Thomas Trucking has one in kickoff. A payment's note
 *              text ("Northside invoice") is the pay sheet's own words, not a field.
 *   Updates    built from stamps, never stored: "I put 3 new posts up", "I finished your logo files" and "I put the home page up" have
 *              no stamp of their own (posts.reviewAt and deliveredAt exist; the feed does not say these words).
 *   Prints     the price list is src/shared/pricing.js, the same for every client: the sticker pack is $40 there and $45 in the
 *              design. The picks show for a client who has had print, so Damian's two orders are seeded and Sharon has none.
 *   Refer      the link ends in the showcase slug once a showcase is published, else in the token's first ten characters: no
 *              ?ref=northside without a published showcase, which the design does not draw.
 *   The walkthrough has no field yet: portal.tour is seeded finished, in SPEC 9's shape, so the app opens settled on a build that
 *              reads it (tour: false for a first timer). Alerts seen, the practice post and the practice item have none. The black truck video is not in the pictures
 *   folder: the server answers its address with a one second blank clip, and p6.jpg is the poster. */

export const PIN = Date.UTC(2026, 11, 28, 22, 30);
const oid = (tag, n) => tag + n.toString(16).padStart(22, '0');
/* A New York wall clock time as an ISO instant (daylight time ends Nov 1, 2026), and the same as the Date the routes store. */
const at = (day, time = '10:00') => { const [y, m, d] = day.split('-').map(Number); const [h, min] = time.split(':').map(Number); return new Date(Date.UTC(y, m - 1, d, h + (day < '2026-11-01' ? 4 : 5), min)).toISOString(); };
const when = (day, time) => new Date(at(day, time));

export const ACCOUNTS = {
  damian: { lead: oid('da', 1), token: 'ptokSAMPLEdamian0000000001', first: 'Damian', form: oid('da', 0xf1) },
  sharon: { lead: oid('5a', 1), linked: oid('5a', 2), token: 'ptokSAMPLEsharon0000000001', first: 'Sharon', form: oid('5a', 0xf1) },
  everything: { lead: oid('ee', 1), token: 'ptokSAMPLEevery00000000001', first: 'Damian', form: oid('ee', 0xf1) },
};

/* ── The shapes the routes write ── */
const post = (tag, n, leadId, base, p) => ({
  _id: oid(tag, 0xa0 + n), leadId, kind: 'post', ad: null, video: null, concept: '', allowDownload: true, month: p.date.slice(0, 7), time: '', platforms: ['instagram'], platform: 'instagram', format: 'portrait',
  hashtags: '', slides: [], caption: '', status: 'making', note: '', clientNote: '', clientNoteAt: '', approvedAt: '', postedAt: '', postedBy: '', changeReason: '', decidedAt: '', reviewAt: '', versions: [], order: n, archived: false,
  createdAt: when('2026-12-20'), updatedAt: when('2026-12-27'), ...p, imageUrl: `${base}/__pics/${p.pic}`, pic: undefined,
});
const task = (t) => ({ done: false, doneAt: '', due: '', note: '', order: 0, pinned: false, remindAt: '', notifiedAt: '', source: 'manual', suggestionId: '', share: false, client: false, url: '', emailId: '', gcal: false, gcalEventId: '', gcalPending: '', ...t });
const line = (id, label, amount, dueAt, paidDay, x = {}) => ({ id, label, amount, dueAt, status: paidDay ? 'paid' : 'sent', sentAt: at(paidDay || dueAt, '09:00'), paidAt: paidDay ? at(paidDay, '12:00') : '', note: '', ...x });
const project = (_id, leadId, day, p) => ({ _id, leadId, packageId: '', stage: 'kickoff', invoices: [], deliverables: [], monthly: [], archived: false, plan: null, revisions: { max: 2, used: 0, log: [] }, links: { drive: '' }, checklists: [], deliveredAt: '', ...p, createdAt: when(day), updatedAt: when('2026-12-27') });
const gets = (rows) => rows.map(([label, done, group, link], i) => ({ id: `g${i + 1}`, group, label, done: !!done, link: link || '' }));
const heads = (secs) => secs.flatMap(([title, qs], i) => [{ id: `s${i + 1}`, type: 'heading', label: title, hint: '', required: false }, ...qs.map(([id, label, hint, long]) => ({ id, type: long ? 'long' : 'short', label, hint, required: false }))]);
const form = (_id, leadId, f) => ({ _id, leadId, projectId: '', templateId: '', intro: '', mode: 'collect', usesRound: false, allowRepeat: false, dueAt: '', estimateMin: 0, status: 'sent', sentVia: 'sms', sentAt: at('2026-12-26'), createdAt: at('2026-12-26'), updatedAt: at('2026-12-26'), deleted: false, ...f });
const draft = (_id, f, answers) => ({ _id, formId: String(f._id), leadId: f.leadId, formTitle: f.title, mode: f.mode, answers: [answers], draft: true, submittedAt: '', roundUsed: null, requests: [], createdAt: at('2026-12-27'), updatedAt: at('2026-12-27') });
/* The changes a client sent through one of Rob's change forms: one response, a request each, as submitForm writes it. */
const changes = (_id, f, day, list) => ({ _id, formId: String(f._id), leadId: f.leadId, formTitle: f.title, mode: 'change', answers: list.map(r => ({ c1: r.title })), draft: false, submittedAt: at(day), roundUsed: null, extraRound: false, createdAt: at(day), updatedAt: at(day),
  requests: list.map((r, i) => ({ id: `r${i + 1}`, page: '', priority: 'normal', text: r.title, files: [], status: 'new', question: '', answer: '', taskId: `fr${i + 1}`, createdAt: at(day), updatedAt: at(day), askedAt: '', answeredAt: '', doneAt: '', ...r })) });
/* A print order Rob delivered, as orders.js stores it. */
const order = (_id, leadId, day, productId, label, priceTotal) => ({ _id, source: 'client', status: 'delivered', leadId, projectId: '', submissionId: '', customer: { name: 'Damian Reed', email: '', phone: '' }, items: [{ id: `i-${productId}`, productId, name: label, label, qty: 1, options: {}, artworkLink: '', priceTotal, quote: false }],
  subtotal: priceTotal, rush: false, dueAt: '', notes: '', paid: { at: at(day, '12:00'), ledgerId: '', amount: priceTotal }, archived: false, createdAt: when(day), updatedAt: when(day) });
const lead = (_id, x) => ({ _id, stage: 'client', status: 'won', source: 'referral', phone: '', email: '', notes: '', deleted: false, clientStatus: 'active', createdAt: when('2026-09-20'), updatedAt: when('2026-12-27'), ...x });
/* The walkthrough's stamp (SPEC 9, portal.tour): a field today's code does not know and never sends. Finished, unless the store is asked for without it. */
const TOUR = { v: 1, done: [], startedAt: at('2026-12-20'), finishedAt: at('2026-12-20', '10:05'), how: 'done' };
const portal = (token, x = {}) => ({ tour: TOUR, token, createdAt: at('2026-10-05'), sentAt: at('2026-10-05'), sentVia: 'text', views: 30, lastViewedAt: at('2026-12-27', '19:00'), lastPaidSeenAt: at('2026-12-16'), modules: {}, documents: [], approvals: [], activity: [], messages: [], ...x });
/* The call every business has: Thu, Dec 31, 3:00 PM. */
const call = (eventId) => ({ date: '2026-12-31', time: '15:00', type: 'call', location: '', gcal: { eventId, htmlLink: '', meetUrl: 'https://meet.google.com/abc-defg-hij', invitedAt: at('2026-12-22') } });
const block = (id, type, x = {}) => ({ id, type, title: '', text: '', label: '', action: '', url: '', ref: '', ...x });
const STAGE_NOTES = { kickoff: 'We talked through what you want.', design: 'I made your look and you picked one.', revisions: 'You tell me what to change and I change it.', build: 'I put the real pages together.', delivery: 'I show you the finished site and set up your domain.', delivered: 'It is live and yours.' };

/* ── Damian, and "everything" (the same data under its own ids, and the extras) ── */
function damian(stores, base, name) {
  const { lead: id, token, form: formId } = ACCOUNTS[name]; const tag = id.slice(0, 2); const pic = (f) => `${base}/__pics/${f}`; const file = (f) => `${base}/__files/${f}`;
  const all = name === 'everything';
  stores.call_leads.push(lead(id, {
    business: 'Northside Detailing', askFor: 'Damian Reed', clientSince: at('2026-10-05'), phone: all ? '(302) 555 0143' : '(302) 555 0142', email: all ? 'everything@example.com' : 'damian@example.com',
    links: { website: 'https://northsidedetailing.example', drive: '', instagram: '' },
    brand: { primary: '#1d4ed8', colors: ['#0b1020'], fontDisplay: 'Inter', fontBody: 'Inter', logoLink: pic('logo.png'), notes: '' },
    showcase: { published: false, slug: '', displayName: 'Northside Detailing', logoUrl: pic('logo.png'), brand: { logo: { dark: pic('logo.png'), light: pic('logo.png') } } },
    planner: { enabled: true, token: `plnr${token.slice(4)}`, tokenCreatedAt: at('2026-10-05'), postsPerMonth: 8, welcome: '', lastViewedAt: at('2026-12-27', '19:00') },
    retainer: { projectId: oid(tag, 0xc3), planId: 'site-care', amount: 100, status: 'active', startedAt: at('2026-10-15'), billDay: 15, nextBillAt: '2027-01-15', cancelAt: '' },
    meeting: call(`evt${tag}`),
    reviews: { visualize: { token: all ? 'rvwSAMPLEevery000000000001' : 'rvwSAMPLEdamian00000000001', createdAt: at('2026-12-22'), sentAt: '' }, testimonials: [], asks: [] },
    checklists: [
      { id: 'photos', name: 'To finish your site', templateId: '', items: [task({ id: 'photos1', text: 'Send me the photos from the shoot', client: true, note: 'To finish your Services page, I need 5 or 6 photos of your work. Straight from your phone is fine.' })] },
      { id: 'fromclient', name: 'From Damian', templateId: '', items: [
        task({ id: 'm1', text: 'Pick a photo for the About page', due: at('2026-12-30', '09:00'), client: true, addedBy: 'client' }),
        task({ id: 'm2', text: 'Tell the crew about the new cards', order: 1, done: true, doneAt: at('2026-12-26'), client: true, addedBy: 'client' })] },
      { id: 'requests', name: 'Requests', templateId: '', items: [task({ id: 'fr1', text: 'Make the logo bigger' }), task({ id: 'fr2', text: 'Make the tagline shorter', order: 1, done: true, doneAt: at('2026-12-26', '16:00') })] },
    ],
    portal: portal(token, {
      approvals: [
        { id: 'card', label: 'Your business card', url: pic('cardf.jpg'), back: pic('cardb.jpg'), status: 'pending', note: '', requestedAt: at('2026-12-27', '15:00'), respondedAt: '' },
        { id: 'home', label: 'Home page design', url: pic('site.jpg'), back: '', status: 'approved', note: '', requestedAt: at('2026-12-17'), respondedAt: at('2026-12-18') },
        { id: 'logo', label: 'Logo, final', url: pic('logo.png'), back: '', status: 'approved', note: '', requestedAt: at('2026-12-10'), respondedAt: at('2026-12-11') }],
      documents: [
        { id: 'guide', label: 'Brand guide', url: file('brand-guide.pdf'), kind: 'pdf', addedAt: at('2026-12-11') },
        { id: 'agree', label: 'Your agreement', url: file('agreement.pdf'), kind: 'pdf', addedAt: at('2026-10-05') },
        { id: 'sheet', label: 'Content sheet', url: 'https://docs.google.com/spreadsheets/d/sample-content', kind: 'sheet', addedAt: at('2026-11-28') }],
    }),
  }));

  stores.projects.push(
    project(oid(tag, 0xc1), id, '2026-10-05', { name: 'Logo and brand', kind: 'brand', stage: 'delivered', deliveredAt: at('2026-12-22'), links: { drive: 'https://drive.google.com/drive/folders/sample-northside' },
      invoices: [line('b1', 'Business cards, 250', 35, '2026-10-09', '2026-10-09', { kind: 'custom' }), line('b2', 'Stickers, 50 pack', 45, '2026-10-20', '2026-10-20', { kind: 'custom' })],
      deliverables: gets([['Logo, full color', 1, '01', pic('logo.png')], ['Logo, one color', 1, '01', file('logo-one-color.png')], ['Social post templates', 1, '01', 'https://www.canva.com/design/sample-templates'], ['Profile picture', 1, '01', pic('logo.png')], ['Business card, front', 1, '03', file('card-front.pdf')], ['Business card, back', 1, '03', file('card-back.pdf')]]) }),
    project(oid(tag, 0xc2), id, '2026-11-28', { name: 'Website', kind: 'web', packageId: 'launch-plan', stage: 'revisions', stageNotes: STAGE_NOTES, total: 1200, plan: { months: 6, monthly: 200, stripeCancelled: false, stripeSubscriptionId: '', stripeCancelledAt: '' }, revisions: { max: 2, used: 1, log: [] },
      invoices: ['2026-10-28', '2026-11-28', '2026-12-28', '2027-01-28', '2027-02-28', '2027-03-28'].map((due, i) => line(`w${i + 1}`, `Payment ${i + 1} of 6`, 200, due, i < 2 ? due : '', { kind: 'plan', ...(i < 2 ? {} : { sentAt: at('2026-11-28'), payUrl: `https://pay.example.com/northside-${i + 1}` }) })),
      deliverables: gets([['Logo, full color', 1, '01', pic('logo.png')], ['Logo, one color', 1, '01', file('logo-one-color.png')], ['Home page', 1, '02', 'https://northsidedetailing.example'], ['Services page', 0, '02'], ['Contact page', 0, '02'], ['Launch', 0, '02']]) }),
    project(oid(tag, 0xc3), id, '2026-10-15', { name: 'Site Care retainer', kind: 'retainer', packageId: 'site-care', retainer: { planId: 'site-care', billDay: 15, startedAt: at('2026-10-15') }, revisions: { max: 0, used: 0, log: [] },
      invoices: [['October', '2026-10-15'], ['November', '2026-11-15'], ['December', '2026-12-15']].map(([m, d], i) => line(`c${i + 1}`, `Site Care, ${m}`, 100, d, d, { kind: 'retainer' })) }));

  const p = (n, x) => post(tag, n, id, base, x);
  const wait = { status: 'review', reviewAt: at('2026-12-27') }; const yes = { status: 'approved', reviewAt: at('2026-12-20'), approvedAt: at('2026-12-21'), decidedAt: at('2026-12-21') };
  const ad = (n, date, endDate, adName, pic1, caption, buttonText, status) => p(n, { kind: 'ad', date, pic: pic1, caption, status, ad: { name: adName, goal: 'messages', audience: '', placements: ['feed'], buttonText, link: '', startDate: date, endDate, budget: '', showBudget: false, results: { reach: '', clicks: '', messages: '', spend: '' } } });
  stores.posts.push(
    p(1, { ...wait, date: '2026-12-30', time: '09:00', pic: 'p1.jpg', note: 'Happy with this one?', caption: 'Road salt eats paint while you sleep. Get it washed off before it sets.', hashtags: '#winterwash #delaware' }),
    p(2, { ...wait, date: '2027-01-01', time: '17:30', pic: 'p2a.jpg', note: 'Swipe through all four.', caption: 'If your paint does any of these, it is asking for help.', hashtags: '#paintcorrection #tips', slides: ['a', 'b', 'c', 'd'].map(s => ({ url: pic(`p2${s}.jpg`), alt: '' })) }),
    p(3, { ...wait, date: '2027-01-03', time: '10:00', pic: 'p3.jpg', note: 'I kept this one simple.', caption: 'Cloudy headlights cut how far you can see at night. I can fix that.', hashtags: '#headlights #carcare' }),
    p(4, { ...yes, date: '2026-12-28', time: '18:00', pic: 'p4.jpg', caption: 'Same truck, same day. Four hours of work in between.', hashtags: '#detailing #beforeandafter' }),
    p(5, { ...yes, date: '2026-12-31', time: '12:00', pic: 'p5.jpg', caption: 'Two spots left this Saturday. Message me to grab one.', hashtags: '#detailing #booknow' }),
    p(6, { ...yes, date: '2027-01-02', time: '12:00', pic: 'p6.jpg', format: 'video', video: { url: pic('p6.webm'), durationSec: 60, poster: pic('p6.jpg') }, caption: 'One truck, sixty seconds, start to finish.', hashtags: '#detailing #satisfying' }),
    p(7, { date: '2027-01-05', pic: 'p7.jpg', caption: 'I am still writing this one.' }),
    ad(8, '2026-12-20', '2027-01-10', 'Winter wash ad', 'p1.jpg', 'Book your winter wash.', 'Book now', 'live'),
    ad(9, '2027-01-04', '2027-01-18', 'Headlight ad', 'p3.jpg', 'See further at night.', 'Learn more', 'approved'));
  stores.suggestions.push({ _id: oid(tag, 0xd1), leadId: id, kind: 'video', subject: 'A video of the ceramic coat going on', goal: 'work', details: '', preferredDate: '', link: '', photos: [], status: 'planned', postId: '', note: "Yes. It's in the plan for Sat, Jan 9.", seenAt: at('2026-12-22', '15:00'), createdAt: when('2026-12-22'), updatedAt: when('2026-12-23') });

  const biz = form(formId, id, { title: 'Business questions', intro: 'So your site says it right. Skip any you are not sure of.', dueAt: at('2026-12-30', '17:00'), estimateMin: 5, fields: heads([
    ['The business', [['b1', "What's the full business name?", ''], ['b2', 'When did you start?', ''], ['b3', 'Where do you work?', 'Towns or a distance.']]],
    ['Your services', [['b4', 'What do you offer?', '', 1], ['b5', 'Which one do you want more of?', ''], ['b6', 'Anything you do not do?', '']]],
    ['Customers', [['b7', 'Who calls you most?', 'Families, truck owners, dealers.', 1], ['b8', 'What do they ask first?', '', 1], ['b9', 'What do they say after?', '', 1]]],
    ['The website', [['b10', 'Phone number for the site', ''], ['b11', 'Your hours', 'Mon to Sat, 8 AM to 6 PM'], ['b12', 'A site you like', '']]]]) });
  const feedback = form(oid(tag, 0xf5), id, { title: 'Your feedback', intro: 'One line for each thing you want changed.', mode: 'change', allowRepeat: false, status: 'answered', sentAt: at('2026-12-25'), createdAt: at('2026-12-25'), answeredAt: at('2026-12-26'), fields: [{ id: 'c1', type: 'long', label: 'What should I change?', hint: '', required: true }] });
  stores.forms.push(biz, feedback);
  stores.form_responses.push(
    draft(oid(tag, 0xf8), biz, { b1: 'Northside Detailing', b2: '2023', b3: 'New Castle County, I come to you', b4: 'Wash, interior, paint correction, ceramic', b5: 'Ceramic' }),
    changes(oid(tag, 0xe1), feedback, '2026-12-26', [{ title: 'Make the logo bigger', status: 'need_info', question: 'Bigger on phones only, or on computers too?', askedAt: at('2026-12-27') }, { title: 'Make the tagline shorter', status: 'done', doneAt: at('2026-12-26', '16:00') }]));
  stores.orders.push(order(oid(tag, 0xb1), id, '2026-10-09', 'cards-250', 'Business cards, 250', 35), order(oid(tag, 0xb2), id, '2026-10-20', 'stickers-50', 'Stickers, 50 pack', 45));

  if (!all) return;
  const ask = (n, q) => form(oid(tag, 0xf2 + n), id, { kind: 'ask', title: q, sentVia: 'app', fields: [{ id: 'a1', type: 'long', label: q, hint: '', required: true }] });
  stores.forms.push(ask(0, 'What hours should the site say you are open?'), ask(1, 'Which three jobs are you proudest of?'),
    form(oid(tag, 0xf6), id, { title: 'Service list and prices', intro: 'One line each is plenty.', dueAt: at('2027-01-04', '17:00'), fields: [['v1', 'Wash'], ['v2', 'Interior'], ['v3', 'Paint correction'], ['v4', 'Ceramic coating']].map(([fid, label]) => ({ id: fid, type: 'short', label, hint: '', required: false })) }));
  /* The newest project is delivered and paid, so the review ask leads Home while the website keeps the progress and payment cards on. */
  stores.projects.push(project(oid(tag, 0xc4), id, '2026-12-01', { name: 'Window decal', kind: 'print', stage: 'delivered', deliveredAt: at('2026-12-20'), invoices: [line('d1', 'Custom vinyl', 15, '2026-12-01', '2026-12-01', { kind: 'custom' })] }));
}

/* ── Sharon: Legacy Therapy (the home) and Thomas Trucking (linked, a built portal) ── */
function sharon(stores, base) {
  const { lead: lt, linked: tt, token, form: truckId } = ACCOUNTS.sharon; const pic = (f) => `${base}/__pics/${f}`;
  stores.call_leads.push(
    lead(lt, { business: 'Legacy Therapy', askFor: 'Sharon Hill', clientSince: at('2026-12-10'), phone: '(302) 555 0144', email: 'sharon@example.com', links: { website: 'https://legacytherapy.example', drive: '', instagram: '' }, brand: { primary: '#6d28d9', colors: [], fontDisplay: '', fontBody: '', logoLink: '', notes: '' },
      meeting: call('evtlt'), reviews: { visualize: { token: 'rvwSAMPLEsharon00000000001', createdAt: at('2026-12-22'), sentAt: '' }, testimonials: [], asks: [] },
      checklists: [{ id: 'fromclient', name: 'From Sharon', templateId: '', items: [task({ id: 'm2', text: 'Tell the crew about the new cards', done: true, doneAt: at('2026-12-26'), client: true, addedBy: 'client' })] }],
      portal: portal(token, { businesses: [tt], look: { short: 'Legacy Therapy', initials: 'LT', color: '#6d28d9', status: 'Supervision site: Build' },
        approvals: [{ id: 'site', label: 'Your home page', url: pic('site.jpg'), back: '', status: 'pending', note: '', requestedAt: at('2026-12-27'), respondedAt: '' }] }) }),
    lead(tt, { business: 'Thomas Trucking', askFor: 'Sharon Hill', clientSince: at('2026-12-10'), brand: { primary: '#047857', colors: [], fontDisplay: '', fontBody: '', logoLink: '', notes: '' },
      meeting: call('evttt'),
      checklists: [
        { id: 'dot', name: 'Getting set up', templateId: '', items: [task({ id: 'dot1', text: 'Send me your DOT number', client: true, due: at('2026-12-22', '09:00'), note: 'It goes at the bottom of your site. Brokers look for it before they call.' })] },
        { id: 'fromclient', name: 'From Sharon', templateId: '', items: [task({ id: 'm1', text: 'Pick a photo for the About page', due: at('2026-12-30', '09:00'), client: true, addedBy: 'client' })] }],
      portal: { homeId: lt, shown: true, lastPaidSeenAt: at('2026-12-16'), createdAt: at('2026-12-10'), modules: {}, documents: [], approvals: [], look: { short: 'Thomas Trucking', initials: 'TT', color: '#047857', status: 'Getting set up' },
        layout: { tabs: [
          { id: 'home', name: 'Home', icon: 'home', blocks: [
            block('b1', 'steps', { title: 'Your trucking setup', tip: 'Tap a step to see what happens there.', steps: ['Paperwork', 'Insurance', 'Trucks on the road'], lines: ['Your forms are in.', 'Once your certificate is in, I add it to the site.', 'Your page goes live with your DOT number on it.'], current: 1 }),
            block('b2', 'text', { text: 'Here is where the trucking side stands. Tick things off as you go.' }),
            block('b3', 'tasks', { title: 'Your tasks' }), block('b4', 'form', { ref: truckId }), block('b5', 'card', { title: 'Our next call', ref: 'meetings' })] },
          { id: 'money', name: 'Money', icon: 'money', blocks: [block('b6', 'card', { ref: 'pay' }), block('b7', 'card', { ref: 'invoices' })] }] } } }));
  stores.projects.push(
    project(oid('5a', 0xc1), lt, '2026-12-10', { name: 'Supervision site', kind: 'web', stage: 'build', stageNotes: STAGE_NOTES, revisions: { max: 2, used: 2, log: [{ at: at('2026-12-22'), note: '', extra: false }] },
      invoices: [line('l1', 'Deposit for the supervision site', 150, '2026-12-20', '', { kind: 'deposit', sentAt: at('2026-12-12'), payUrl: 'https://pay.example.com/legacy-1' })],
      deliverables: gets([['Home page design', 1, '02', pic('site.jpg')], ['Logo files', 1, '01', `${base}/__files/legacy-logo.pdf`], ['Five pages', 0, '02'], ['Contact form', 0, '02'], ['Launch', 0, '02']]) }),
    project(oid('5a', 0xc2), tt, '2026-12-10', { name: 'Trucking site', kind: 'web', stage: 'kickoff', invoices: [line('t1', 'Setup fee', 100, '2026-12-10', '2026-12-10', { kind: 'custom' })] }));
  const truck = form(truckId, tt, { title: 'Tell me about the trucks', intro: 'So the site says it right. Skip any you are not sure of.', estimateMin: 5, fields: heads([
    ['The business', [['t1', "What's the full business name?", ''], ['t2', 'When did you start?', ''], ['t3', 'Where are you based?', ''], ['t4', 'How far do you run?', '']]],
    ['What you haul', [['t5', 'What do you haul?', '', 1], ['t6', 'What trailers do you have?', '']]],
    ['Customers', [['t7', 'Who hires you?', 'Brokers, shippers, local businesses.', 1], ['t8', 'Phone and email for the site', 'The ones customers should use.'], ['t9', 'Hours or dispatch times', 'Mon to Fri, 6 AM to 6 PM']]],
    ['The website', [['t10', 'A site you like', ''], ['t11', 'What should people do first?', 'Call, ask for a quote, apply to drive.'], ['t12', 'Anything to leave out?', '']]]]) });
  stores.forms.push(truck);
  stores.form_responses.push(draft(oid('5a', 0xf8), truck, { t1: 'Thomas Trucking', t2: '2021', t3: 'Dover', t4: 'Six states', t5: 'Dry van, some flatbed', t6: 'Two 53 foot vans' }));
}

/** Fresh stores with the named accounts (all three by default). Every call builds new documents, so a test may write on them.
 *  tour: false leaves portal.tour out: a client who has never seen the walkthrough. */
export function accountStores({ base = 'http://127.0.0.1', names = Object.keys(ACCOUNTS), tour = true } = {}) {
  const stores = { call_leads: [], projects: [], posts: [], suggestions: [], forms: [], form_responses: [], concept_sets: [], orders: [], settings: [
    { _id: 'profile', name: 'Rob', businessHours: { start: '09:00', end: '17:00' }, theme: 'dark', reduceMotion: false, googleReviewUrl: 'https://reviews.example.com/visualize', phone: '(302) 555 0100', email: 'contact@visualizeclients.com', calendlyLink: '', hours: 'Mon to Fri, 9 to 5', nextOpenStart: '',
      payMethods: { stripe: 'https://pay.example.com/studio', cashapp: 'visualize', venmo: 'visualize', zelle: 'contact@visualizeclients.com', zelleKind: 'email' }, retainerLinks: {} }] };
  for (const n of names) { if (n === 'sharon') sharon(stores, base); else damian(stores, base, n); }
  for (const p of stores.posts) delete p.pic;
  for (const l of stores.call_leads) if (l.portal.tour) { if (tour) l.portal.tour = { ...TOUR, done: [] }; else delete l.portal.tour; }
  return stores;
}
