const IC = @@IC@@;
const A = @@ASSETS@@;
const DESK = @@DESK@@;
const NAMES = { nd: 'Northside Detailing', lt: 'Legacy Therapy', tt: 'Thomas Trucking', all: 'All businesses' };
const BRAND = { lt: '#6d28d9', tt: '#047857' };
const INI = { lt: 'LT', tt: 'TT' };
const badge = (p) => ({ name: NAMES[p], logo: p === 'nd', ini: INI[p] || '', brand: BRAND[p] || '#1d4ed8', grid: p === 'all' });
const POSTS = [
  { id: 'p4', d: '2026-12-28', t: 'Before and after, same truck', when: 'Today 6:00 PM', long: 'Today at 6:00 PM, Instagram', short: 'Dec 28', st: 'approved', img: A.p4, cap: 'Same truck, same day. Four hours of work in between.', tags: '#detailing #beforeandafter' },
  { id: 'p1', d: '2026-12-30', t: 'Salt season is here', when: 'Wed 9:00 AM', long: 'Wed, Dec 30 at 9:00 AM, Instagram', set: 'Wed, Dec 30 at 9:00 AM', short: 'Dec 30', st: 'needs', img: A.p1, kind: 'Post', note: 'Happy with this one?', cap: 'Road salt eats paint while you sleep. Get it washed off before it sets.', tags: '#winterwash #delaware' },
  { id: 'p5', d: '2026-12-31', t: 'Saturday slots are open', when: 'Thu 12:00 PM', long: 'Thu, Dec 31 at 12:00 PM, Instagram', short: 'Dec 31', st: 'approved', img: A.p5, cap: 'Two spots left this Saturday. Message me to grab one.', tags: '#detailing #booknow' },
  { id: 'p2', d: '2027-01-01', t: '3 signs your paint needs help', when: 'Fri 5:30 PM', long: 'Fri, Jan 1 at 5:30 PM, Instagram', set: 'Fri, Jan 1 at 5:30 PM', short: 'Jan 1', st: 'needs', img: A.p2a, imgs: [A.p2a, A.p2b, A.p2c, A.p2d], n: 4, kind: 'Carousel, 4 pictures', note: 'Swipe through all four.', cap: 'If your paint does any of these, it is asking for help.', tags: '#paintcorrection #tips' },
  { id: 'p6', d: '2027-01-02', t: '60 seconds on the black truck', when: 'Sat 12:00 PM', long: 'Sat, Jan 2 at 12:00 PM, Instagram', short: 'Jan 2', st: 'approved', img: A.p6, video: true, cap: 'One truck, sixty seconds, start to finish.', tags: '#detailing #satisfying' },
  { id: 'p3', d: '2027-01-03', t: 'Headlights, cloudy to clear', when: 'Sun 10:00 AM', long: 'Sun, Jan 3 at 10:00 AM, Instagram', set: 'Sun, Jan 3 at 10:00 AM', short: 'Jan 3', st: 'needs', img: A.p3, kind: 'Post', note: 'I kept this one simple.', cap: 'Cloudy headlights cut how far you can see at night. I can fix that.', tags: '#headlights #carcare' },
  { id: 'p7', d: '2027-01-05', t: 'Gift a clean car', when: 'Tue, Jan 5', long: 'Tue, Jan 5, Instagram', short: 'Jan 5', st: 'making', img: A.p7, cap: 'I am still writing this one.', tags: '' }
];
const ADS = [
  { id: 'a1', d: '2026-12-20', t: 'Winter wash ad', when: 'Running since Dec 20', long: 'Running since Dec 20', short: 'Dec 20', st: 'ad', img: A.p1, cap: 'Book your winter wash.', tags: '' },
  { id: 'a2', d: '2027-01-04', t: 'Headlight ad', when: 'Starts Mon, Jan 4', long: 'Starts Mon, Jan 4', short: 'Jan 4', st: 'ad', img: A.p3, cap: 'See further at night.', tags: '' }
];
const PRAC = [
  { id: 'practice-1', t: 'Practice post', img: A.pr1, kind: 'Practice post', note: 'Is this one good to go?', cap: 'A practice caption.', set: 'a practice day' },
  { id: 'practice-2', t: 'Practice post two', img: A.pr2, kind: 'Practice post', note: 'Pretend something is off here.', cap: 'A practice caption.', set: 'a practice day' }
];
const FORMS = {
  biz: { title: 'Business questions', short: 'Finish your business questions', line: 'So your site says it right. Skip any you are not sure of.', secs: [
    { t: 'The business', qs: [{ id: 'b1', q: "What's the full business name?", v: 'Northside Detailing' }, { id: 'b2', q: 'When did you start?', v: '2023' }, { id: 'b3', q: 'Where do you work?', h: 'Towns or a distance.', v: 'New Castle County, I come to you' }] },
    { t: 'Your services', qs: [{ id: 'b4', q: 'What do you offer?', m: 1, v: 'Wash, interior, paint correction, ceramic' }, { id: 'b5', q: 'Which one do you want more of?', v: 'Ceramic' }, { id: 'b6', q: 'Anything you do not do?', v: '' }] },
    { t: 'Customers', qs: [{ id: 'b7', q: 'Who calls you most?', m: 1, h: 'Families, truck owners, dealers.', v: '' }, { id: 'b8', q: 'What do they ask first?', m: 1, v: '' }, { id: 'b9', q: 'What do they say after?', m: 1, v: '' }] },
    { t: 'The website', qs: [{ id: 'b10', q: 'Phone number for the site', v: '' }, { id: 'b11', q: 'Your hours', h: 'Mon to Sat, 8 AM to 6 PM', v: '' }, { id: 'b12', q: 'A site you like', v: '' }] }] },
  truck: { title: 'Tell me about the trucks', short: 'Tell me about the trucks', line: 'So the site says it right. Skip any you are not sure of.', secs: [
    { t: 'The business', qs: [{ id: 't1', q: "What's the full business name?", v: 'Thomas Trucking' }, { id: 't2', q: 'When did you start?', v: '2021' }, { id: 't3', q: 'Where are you based?', v: 'Dover' }, { id: 't4', q: 'How far do you run?', v: 'Six states' }] },
    { t: 'What you haul', qs: [{ id: 't5', q: 'What do you haul?', m: 1, v: 'Dry van, some flatbed' }, { id: 't6', q: 'What trailers do you have?', v: 'Two 53 foot vans' }] },
    { t: 'Customers', qs: [{ id: 't7', q: 'Who hires you?', m: 1, h: 'Brokers, shippers, local businesses.', v: '' }, { id: 't8', q: 'Phone and email for the site', h: 'The ones customers should use.', v: '' }, { id: 't9', q: 'Hours or dispatch times', h: 'Mon to Fri, 6 AM to 6 PM', v: '' }] },
    { t: 'The website', qs: [{ id: 't10', q: 'A site you like', v: '' }, { id: 't11', q: 'What should people do first?', h: 'Call, ask for a quote, apply to drive.', v: '' }, { id: 't12', q: 'Anything to leave out?', v: '' }] }] }
};
const APPR = {
  card: { title: 'Your business card', why: 'Check the name and number. Once you say yes, I print 250 of them.', f: A.cardf, b: A.cardb, alt: 'Your business card', done: 'Approved. I print it next.', doneL: 'It shows up here when it is ready to pick up.' },
  site: { title: 'Your home page', why: 'This is the design. Once you say yes, I start building the real page.', f: A.site, alt: 'The home page design', done: 'Approved. I start building it.', doneL: 'You can follow it on the Project page.' }
};
const TASKS = {
  photos: { t: 'Send me the photos from the shoot', why: 'To finish your Services page, I need 5 or 6 photos of your work. Straight from your phone is fine.', verb: 'Text me the photos' },
  dot: { t: 'Send me your DOT number', why: 'It goes at the bottom of your site. Brokers look for it before they call.', verb: 'Text me the number' },
  practice: { t: 'A practice item', why: 'When I need something from you, it opens like this: what I need, and why. One button does it.', verb: 'Got it' }
};
const STAGE = { Kickoff: 'We talked through what you want.', Design: 'I made your look and you picked one.', Revisions: 'You tell me what to change and I change it.', Build: 'I put the real pages together.', Delivery: 'I show you the finished site and set up your domain.', Delivered: 'It is live and yours.' };
const PROJ = {
  nd: { name: 'Website', round: 'Round 1 of 2', at: 2, next: 'I make your round 1 changes. Then I build the real pages.', url: 'northsidedetailing.example', gets: [['Logo, full color', 1], ['Logo, one color', 1], ['Home page', 1], ['Services page', 0], ['Contact page', 0], ['Launch', 0]] },
  lt: { name: 'Supervision site', round: 'Round 2 of 2', at: 3, next: 'Once you approve the home page, I build the other four.', url: 'legacytherapy.example', gets: [['Home page design', 1], ['Logo files', 1], ['Five pages', 0], ['Contact form', 0], ['Launch', 0]] }
};
const PAY = {
  nd: { amt: 200, what: 'Payment 3 of 6', due: 'Due today', title: 'Payment 3 of 6 is due today', note: 'Northside invoice', plan: 6, paid: 2, thanks: "That's 3 of 6. The next one is $200 on Thu, Jan 28.", clear: 'Next one is $200 on Thu, Jan 28.', past: [['Site Care, December', 'Dec 15', 100], ['Payment 2 of 6', 'Nov 28', 200], ['Site Care, November', 'Nov 15', 100], ['Payment 1 of 6', 'Oct 28', 200], ['Stickers, 50 pack', 'Oct 20', 45], ['Site Care, October', 'Oct 15', 100], ['Business cards, 250', 'Oct 9', 35]], care: true },
  lt: { amt: 150, what: 'Deposit for the supervision site', due: 'Was due Sun, Dec 20', title: 'Pay the $150 deposit', note: 'Legacy Therapy invoice', late: true, thanks: 'That was the deposit. The rest is due before launch.', clear: 'The rest is due before launch.', past: [] },
  tt: { amt: 0, past: [['Setup fee', 'Dec 10', 100]], clear: 'I tell you here before anything is due.' }
};
const NEWEST = { nd: [['Logo, full color', 'Dec 22', 'file'], ['Social post templates', 'Dec 18', 'image'], ['Brand guide', 'Dec 11', 'file']], lt: [['Home page design', 'Dec 27', 'image'], ['Logo, full color', 'Dec 12', 'file']] };
const FOLD = { nd: [['Brand kit', [['Logo, full color', 'PNG and SVG', 'file'], ['Logo, one color', 'PNG and SVG', 'file'], ['#1D4ED8', 'Your blue', '#1d4ed8'], ['#0B1020', 'Your dark', '#0b1020'], ['Inter', 'Your font', 'type']]], ['Social posts', [['Post templates', 'Canva link', 'image'], ['Profile picture', 'PNG', 'image']]], ['Print files', [['Business card, front', 'PDF', 'file'], ['Business card, back', 'PDF', 'file']]], ['Documents', [['Brand guide', 'PDF', 'file'], ['Your agreement', 'PDF', 'file'], ['Content sheet', 'Google Sheet', 'file']]]], lt: [] };
const UPD = { nd: [['I put 3 new posts up for you to look at.', 'Dec 27'], ['I finished your logo files. They are in Files.', 'Dec 22'], ['You approved the home page design.', 'Dec 18'], ['I got your payment of $100. Thank you.', 'Dec 15'], ['I started your website.', 'Nov 28']], lt: [['I put the home page up for you to look at.', 'Dec 27'], ['Round 1 of your changes is in.', 'Dec 22'], ['I started your supervision site.', 'Dec 10']] };
const PRINTS = [['Stickers, 50 pack', 45], ['Business cards, 250', 35], ['Business cards, 500', 50], ['NFC card', 25], ['Custom vinyl', 15]];
const PARTS = { morning: ['Good morning', 9], afternoon: ['Good afternoon', 14], evening: ['Good evening', 19] };
const greetOf = (h) => (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening');
const things = (n) => (n === 0 ? "You're all caught up." : n === 1 ? '1 thing needs you.' : n + ' things need you.');
const money = (n) => '$' + n.toLocaleString('en-US');

class Component extends DCLogic {
  state = { up: 0 };

  begin(start) {
    const S = { start, acct: 'd', place: 'nd', tab: 'home', stack: [], sheet: null, md: null, door: null, wel: null, load: null, slow: false, net: 'good', seen: {}, part: null, badLatest: false,
      tour: { on: false, done: ['code'], cur: null, ph: 0 }, pst: {}, ideas: [{ t: 'A video of the ceramic coat going on', at: 'Dec 22', s: 3, line: "Yes. It's in the plan for Sat, Jan 9." }], sent: {}, paid: {}, appr: {}, did: {}, side: 'f', ans: {}, chip: '', sec: { biz: 1, truck: 2 }, inForm: false,
      mine: [{ id: 'm1', t: 'Pick a photo for the About page', line: 'Due Wed, Dec 30', done: false }, { id: 'm2', t: 'Tell the crew about the new cards', line: '', done: true }], ptask: null,
      msg: '', chg: '', area: 0, why: '', whyR: -1, idea: '', ideaV: false, add: '', addRob: false, reqV: '', reqDone: false, more: false, fold: {}, oldOpen: false, stage: '', stepOpen: -1, qty: [0, 0, 0, 0, 0], star: 0, starT: '', starOk: false,
      al: { phone: false, posts: true, day: true, ideas: true }, asked: false, calM: 0, calView: DESK ? 'month' : 'list', calAds: false, pic: 0, rev: null, done: null, pid: 'p4', four: {}, taps: {}, code: '', code1: '', err: '', busy: '', toast: '', tip: true };
    const sh = () => { S.acct = 's'; S.place = 'all'; };
    const all = () => { S.paid.nd = true; S.sent.biz = true; S.appr.card = true; S.did.photos = true; ['p1', 'p2', 'p3'].forEach((k) => { S.pst[k] = 'approved'; }); };
    const F = {
      first: () => { S.wel = { mode: 'first' }; S.tour.on = true; }, code: () => { S.door = 'set1'; S.tour.on = true; }, signin: () => { S.door = 'in'; },
      morning: () => { S.part = 'morning'; S.wel = { mode: 'back', hold: 1 }; }, afternoon: () => { S.part = 'afternoon'; S.wel = { mode: 'back', hold: 1 }; }, evening: () => { S.part = 'evening'; S.wel = { mode: 'back', hold: 1 }; },
      open: () => { S.door = 'demo'; }, loading: () => { S.load = 'skel'; S.slow = true; }, fail: () => { S.load = 'fail'; }, home: () => {}, walk: () => { S.tour.on = true; }, coach: () => { S.tour = { on: true, done: ['code', 'needs', 'tasks'], cur: 'post', ph: 0 }; S.stack = [{ s: 'review' }]; S.rev = { ids: ['practice-1', 'practice-2'], i: 0, m: 'ask', res: [], prac: true }; }, tourend: () => { S.tour = { on: true, done: ['code', 'needs', 'tasks', 'post', 'idea', 'money', 'msg'], cur: null, ph: 0 }; S.stack = [{ s: 'tourend' }]; },
      needs: () => { S.stack = [{ s: 'needs' }]; }, approve: () => { S.stack = [{ s: 'approval', id: 'card' }]; }, pay: () => { S.sheet = 'pay'; }, form: () => { S.stack = [{ s: 'form', id: 'biz' }]; }, done: () => { S.paid.nd = true; S.done = { t: 'Paid. Thank you, Damian.', l: PAY.nd.thanks }; S.stack = [{ s: 'done' }]; }, caught: all,
      posts: () => { S.tab = 'posts'; }, review: () => { S.stack = [{ s: 'review' }]; S.rev = { ids: ['p1', 'p2', 'p3'], i: 0, m: 'ask', res: [] }; }, change: () => { S.stack = [{ s: 'review' }]; S.rev = { ids: ['p1', 'p2', 'p3'], i: 0, m: 'ask', res: [] }; S.sheet = 'plchange'; }, post: () => { S.tab = 'posts'; S.stack = [{ s: 'post' }]; }, idea: () => { S.tab = 'posts'; S.sheet = 'idea'; },
      project: () => { S.tab = 'project'; }, money: () => { S.tab = 'money'; }, files: () => { S.tab = 'files'; }, you: () => { S.stack = [{ s: 'you' }]; }, alerts: () => { S.stack = [{ s: 'you' }, { s: 'alerts' }]; S.al.phone = true; }, message: () => { S.sheet = 'msg'; },
      all: sh, switch: () => { sh(); S.sheet = 'switch'; }, built: () => { sh(); S.place = 'tt'; }
    };
    (F[start] || F.home)();
    return S;
  }

  constructorState() { const st = this.props.start ?? 'first'; if (!this.S || this.st !== st) { this.st = st; this.S = this.begin(st); } return this.S; }
  put(p) { Object.assign(this.S, typeof p === 'function' ? p(this.S) : p); this.setState({ up: (this.state.up || 0) + 1 }); }
  later(ms, f) { this.tm = this.tm || []; this.tm.push(setTimeout(f, ms)); }
  componentWillUnmount() { (this.tm || []).forEach(clearTimeout); }
  calm() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  box(el) { if (el) this.el = el; }
  top(y) { this.later(0, () => { if (this.el) this.el.scrollTop = y === 'end' ? this.el.scrollHeight : (y || 0); }); }
  say(t) { this.put({ toast: t }); const k = this.tk = (this.tk || 0) + 1; this.later(2800, () => { if (this.tk === k) this.put({ toast: '' }); }); }
  work(name, ms, f) { if (this.S.busy) return; this.put({ busy: name }); this.later(ms, () => { this.S.busy = ''; f(); }); }

  /* ---- moving around ---- */
  tabTo(tab) { const S = this.S; this.put({ tab, stack: [], sheet: null, md: null, load: S.load === 'fail' ? null : S.load }); this.top();
    if (S.net === 'slow' && !S.seen[tab]) { this.put({ load: 'skel', slow: false }); this.later(1600, () => { S.seen[tab] = 1; this.put({ load: null }); }); }
    if (S.tour.cur === 'money' && tab === 'files') this.stepDone(); }
  open(s, id) { const S = this.S; this.put({ stack: [...S.stack.map((x, i) => (i === S.stack.length - 1 ? { ...x, y: this.el ? this.el.scrollTop : 0 } : x)), { s, id }], base: S.stack.length ? S.base : (this.el ? this.el.scrollTop : 0), sheet: null, md: null, pic: 0 }); this.top(); }
  back() { const S = this.S; const n = S.stack.slice(0, -1); const y = n.length ? n[n.length - 1].y : S.base; this.put({ stack: n, sheet: null, pic: 0 }); this.top(y); if (S.tour.cur && ['post', 'needs', 'tasks'].includes(S.tour.cur) && S.tour.ph !== 'done') this.put({ tour: { ...S.tour, cur: null, ph: 0 } }); }
  home() { this.put({ tab: 'home', stack: [], sheet: null, md: null }); this.top(); }
  finish(t, l) { this.put((S) => ({ done: { t, l }, stack: [...S.stack.slice(0, -1), { s: 'done' }], sheet: null })); this.top(); }
  finishOn(t, l) { this.put((S) => ({ done: { t, l }, stack: [...S.stack, { s: 'done' }], sheet: null })); this.top(); }
  toPlace(p) { this.put({ place: p, tab: 'home', stack: [], sheet: null, load: null }); this.top(); if (this.S.tour.cur === 'switch') this.stepDone(); }
  openReview(id) { const S = this.S; const ids = this.waiting(); if (!ids.length) return; this.put({ rev: { ids, i: Math.max(0, ids.indexOf(id)), m: 'ask', res: [] } }); this.open('review'); }
  waiting() { return POSTS.filter((p) => this.stOf(p) === 'needs').map((p) => p.id); }
  stOf(p) { return this.S.pst[p.id] || p.st; }

  /* ---- what needs them: one list, one order ---- */
  needs(place) {
    const S = this.S; const out = []; const many = S.acct === 's' && place === 'all';
    const add = (n) => out.push({ late: '', practice: false, ...n, badge: many ? badge(n.place) : false, plain: !many });
    if (S.tour.cur === 'needs' && S.tour.ph !== 'done') add({ place, id: 'practice-item', kind: 'practice', d: IC.star, title: 'A practice item from me', line: 'Open it to see how these work', verb: 'Open it', practice: true, open: () => { this.put({ tour: { ...S.tour, ph: 1 } }); this.open('task', 'practice'); } });
    const has = (p) => (place === 'all' ? ['lt', 'tt'].includes(p) : place === p);
    const nm = (p, l) => (many ? NAMES[p] + ' · ' + l : l);
    if (has('lt') && !S.paid.lt) add({ place: 'lt', kind: 'pay', d: IC.card, title: 'Pay the $150 deposit', line: nm('lt', 'Was due Sun, Dec 20'), late: 'is-late', verb: 'Pay $150', open: () => this.put({ sheet: 'pay', payP: 'lt' }) });
    if (has('tt') && !S.did.dot) add({ place: 'tt', kind: 'task', d: IC.task, title: 'Send me your DOT number', line: nm('tt', 'Was due Tue, Dec 22'), late: 'is-late', verb: 'Open it', open: () => this.open('task', 'dot') });
    if (has('nd') && !S.paid.nd) add({ place: 'nd', kind: 'pay', d: IC.card, title: 'Payment 3 of 6 is due today', line: '$200', verb: 'Pay $200', open: () => this.put({ sheet: 'pay', payP: 'nd' }) });
    if (has('nd') && !S.sent.biz) { const c = this.count('biz'); add({ place: 'nd', kind: 'form', d: IC.form, title: 'Finish your business questions', line: `${c.a} of ${c.t} answered · Due Wed`, verb: 'Continue', open: () => this.open('form', 'biz') }); }
    const w = has('nd') ? this.waiting().length : 0;
    if (w) add({ place: 'nd', kind: 'posts', d: IC.cal, title: w === 1 ? 'Review 1 post' : `Review ${w} posts`, line: 'Nothing goes out without your yes', verb: w === 1 ? 'Review it' : `Review ${w} posts`, open: () => this.openReview() });
    if (has('nd') && !S.appr.card) add({ place: 'nd', kind: 'approval', d: IC.image, title: 'Approve your business card', line: 'Then I print it', verb: 'Take a look', open: () => this.open('approval', 'card') });
    if (has('lt') && !S.appr.site) add({ place: 'lt', kind: 'approval', d: IC.image, title: 'Approve your home page', line: nm('lt', 'Then I build it'), verb: 'Take a look', open: () => this.open('approval', 'site') });
    if (has('nd') && !S.did.photos) add({ place: 'nd', kind: 'task', d: IC.task, title: 'Send me the photos from the shoot', line: 'To finish your Services page', verb: 'Open it', open: () => this.open('task', 'photos') });
    return out;
  }
  ansOf(f, q) { const a = this.S.ans[q.id]; return a === undefined ? q.v : a; }
  count(f) { let a = 0, t = 0; FORMS[f].secs.forEach((s) => s.qs.forEach((q) => { t += 1; if (this.ansOf(f, q).trim()) a += 1; })); return { a, t }; }

  /* ---- the walkthrough ---- */
  steps() { return this.S.acct === 's' ? [['code', 'Set your code'], ['switch', 'Switch between businesses'], ['needs', 'See what needs you'], ['tasks', 'Add a task and tick it'], ['money', 'Find payments and files'], ['msg', 'Message me']] : [['code', 'Set your code'], ['needs', 'See what needs you'], ['tasks', 'Add a task and tick it'], ['post', 'Approve a post'], ['idea', 'Suggest an idea'], ['money', 'Find payments and files'], ['msg', 'Message me']]; }
  startStep(id) {
    const S = this.S; const t = { ...S.tour, cur: id, ph: 0 }; this.put({ tour: t, sheet: null, md: null, ptask: null });
    if (id === 'needs' || id === 'msg' || id === 'switch') { if (S.acct === 's') this.S.place = 'all'; this.home(); }
    if (id === 'tasks') { this.put({ tab: 'home', stack: [{ s: 'needs' }] }); this.top('end'); }
    if (id === 'post') { this.put({ tab: 'posts', stack: [{ s: 'review' }], pic: 0, rev: { ids: ['practice-1', 'practice-2'], i: 0, m: 'ask', res: [], prac: true } }); this.top(); }
    if (id === 'idea') { this.put({ tab: 'posts', stack: [] }); this.top(DESK ? 0 : 260); }
    if (id === 'money') { if (S.acct === 's') this.S.place = 'lt'; this.put({ tab: 'money', stack: [] }); this.top(); }
  }
  stepDone() { const S = this.S; const id = S.tour.cur; this.put({ tour: { ...S.tour, done: [...new Set([...S.tour.done, id])], ph: 'done' } }); }
  nextStep() { const S = this.S; const n = this.steps().find(([k]) => !S.tour.done.includes(k)); this.put({ ptask: null }); if (n) { this.startStep(n[0]); return; } this.put({ tour: { ...S.tour, cur: null, ph: 0 }, tab: 'home', stack: [{ s: 'tourend' }], sheet: null }); if (S.acct === 's') this.put({ place: 'all' }); this.top(); }

  /* ---- opening the app ---- */
  slideUp() { const S = this.S; if (!S.wel || S.wel.out) return; if (this.calm()) { this.put({ wel: null }); return; } this.put({ wel: { ...S.wel, out: true } }); this.later(360, () => this.put({ wel: null })); }
  launch() {
    const S = this.S; const net = S.net; this.put({ door: null, wel: { mode: 'back', known: net === 'good' || net === 'one' }, load: net === 'slow' || net === 'none' ? 'skel' : null, slow: false, badLatest: net === 'one', seen: { home: 1 }, tab: 'home', stack: [], sheet: null });
    if (this.calm()) this.put({ wel: null });
    this.later(net === 'good' || net === 'one' ? 1000 : 1200, () => this.slideUp());
    if (net === 'slow') { this.later(5000, () => { if (S.load === 'skel') this.put({ slow: true }); }); this.later(7500, () => { if (S.load === 'skel') this.put({ load: null, slow: false }); }); }
    if (net === 'none') this.later(3600, () => this.put({ load: 'fail' }));
  }

  renderVals() {
    const S = this.constructorState(); const T = S.tour; const put = (p) => () => this.put(p); const set = (k) => (e) => this.put({ [k]: e.target.value });
    const top = S.stack.length ? S.stack[S.stack.length - 1] : null; const scr = top ? top.s : S.tab; const place = S.place; const sharon = S.acct === 's';
    const loading = !top && S.load; const first = sharon ? 'Sharon' : 'Damian';
    const hour = S.part ? PARTS[S.part][1] : new Date().getHours(); const greet = greetOf(hour);
    const need = this.needs(place); const n0 = need[0]; const running = !!T.cur; const cardOn = T.on && !running;
    const segs = (n, done, now) => Array.from({ length: n }, (_, i) => ({ c: i < done ? 'is-done' : i === now ? 'is-now' : 'is-next' }));
    const busy = (k) => ({ on: S.busy === k, c: S.busy === k ? 'is-loading' : '' });
    const ringOn = (k) => (running && T.ph !== 'done' && !S.sheet ? k : '');
    const ph = T.ph; const cur = T.cur;
    const ring = { add: cur === 'tasks' && ph === 0 && ringOn('cb-ring') || '', idea: cur === 'idea' && ph === 0 && ringOn('cb-ring') || '', files: cur === 'money' && ph === 0 && ringOn('cb-ring') || '', msg: cur === 'msg' && ph === 0 && ringOn('cb-ring') || '', ask: cur === 'post' && ph === 1 && ringOn('cb-ring') || '', yes: cur === 'post' && ph === 0 && ringOn('cb-ring') || '', sw: cur === 'switch' && ph === 0 && ringOn('cb-ring') || '' };

    /* menu */
    const wait = place === 'nd' ? this.waiting().length : 0;
    const TABS = { home: ['Home', IC.home], posts: ['Posts', IC.cal], project: ['Project', IC.project], money: ['Money', IC.money], files: ['Files', IC.files] };
    const keys = place === 'nd' ? ['home', 'posts', 'project', 'money', 'files'] : place === 'lt' ? ['home', 'project', 'money', 'files'] : place === 'tt' ? ['home', 'money'] : ['home'];
    const tabs = keys.map((k) => ({ t: TABS[k][0], d: TABS[k][1], c: (S.tab === k ? 'is-active' : '') + (k === 'files' && ring.files ? ' ' + ring.files : ''), sc: (S.tab === k && !(top && ['you', 'alerts'].includes(top.s)) ? 'is-on' : '') + (k === 'files' && ring.files ? ' ' + ring.files : ''), n: k === 'posts' && wait ? wait : '', go: () => this.tabTo(k), aria: k === 'posts' && wait ? `Posts, ${wait} need your yes` : TABS[k][0] }));

    /* the next thing */
    const pbrand = n0 && n0.kind === 'pay' && BRAND[n0.place] ? BRAND[n0.place] : '';
    const next = { on: !!n0, none: !n0, k: n0 && n0.late ? 'Past due' : 'Next for you', title: n0 && n0.title, line: n0 && n0.line, late: n0 && n0.late, verb: n0 && n0.verb, open: n0 && n0.open, badge: n0 && n0.badge, plain: n0 && n0.plain, d: n0 && n0.d, practice: n0 && n0.practice, v: cardOn ? 'secondary' : 'primary', bp: pbrand && !cardOn ? 'pa-bp' : 'nx-bp', bpStyle: pbrand && !cardOn ? { '--pa-bp': pbrand } : {}, ring: n0 && n0.practice ? 'cb-ring' : '', more: need.length > 1, only: need.length === 1, moreT: need.length === 2 ? '1 more thing' : `${need.length - 1} more things`, doing: sharon ? "I'm building your home page now." : "I'm on round 1 of your website changes now." };

    /* small status cards: three at most */
    const pj = PROJ[place]; const st = []; const usedKinds = n0 ? n0.kind : '';
    if (pj) { const lab = Object.keys(STAGE)[pj.at]; st.push({ c: 'st--w', k: 'Project', d: IC.project, v: lab, l: `Step ${pj.at + 1} of 6 · ${pj.name}`, segs: segs(6, pj.at, pj.at), open: () => this.tabTo('project') }); }
    if (place === 'nd' || place === 'lt') st.push({ c: '', k: 'Our call', d: IC.phone, v: 'Thu, 3:00 PM', l: 'Dec 31', segs: false, open: () => this.open('call') });
    if (place === 'nd') { const wk = POSTS.filter((p) => p.d <= '2027-01-03' && this.stOf(p) === 'approved').length; st.push({ c: '', k: 'Posts', d: IC.cal, v: `${wk} going out`, l: 'This week', segs: false, open: () => this.tabTo('posts') }); }
    if (place === 'lt' && S.paid.lt === undefined && usedKinds !== 'pay') st.push({ c: '', k: 'Payments', d: IC.card, v: '$150 due', l: 'Deposit', segs: false, open: () => this.tabTo('money') });

    /* tasks */
    const mine = S.mine.filter((m) => place !== 'tt' || m.id !== 'm2').map((m) => ({ ...m, c: m.done ? 'is-done' : '', ring: '', practice: false, tick: () => { S.mine = S.mine.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)); this.put({}); } }));
    if (S.ptask) mine.unshift({ id: 'practice-task', t: S.ptask.t, line: S.ptask.rob ? 'For Rob' : '', done: S.ptask.done, c: S.ptask.done ? 'is-done' : '', practice: true, ring: cur === 'tasks' && ph === 1 && !S.ptask.done ? 'cb-ring' : '', tick: () => { this.put({ ptask: { ...S.ptask, done: true } }); if (cur === 'tasks') this.stepDone(); } });
    const left = mine.filter((m) => !m.done && !m.practice).length;

    /* forms */
    const fid = scr === 'form' ? top.id : 'truck'; const F = FORMS[fid]; const fc = this.count(fid);
    const form = { title: F.title, line: F.line, count: `${fc.a} of ${fc.t} answered`, pct: Math.round(fc.a / fc.t * 100) + '%', chip: S.chip, chipC: S.chip === 'Saving' ? 'is-saving' : S.chip ? 'is-saved' : 'is-idle', isOpen: S.inForm, shut: !S.inForm, openIn: () => this.put({ inForm: !S.inForm }),
      secs: F.secs.map((s, i) => { const a = s.qs.filter((q) => this.ansOf(fid, q).trim()).length; const open = S.sec[fid] === i; return { t: s.t, n: `${a} of ${s.qs.length}`, open, shut: !open, cls: open ? 'is-open' : '', toggle: () => { S.sec[fid] = open ? -1 : i; this.put({}); }, qs: s.qs.map((q) => ({ ...q, h: q.h || false, multi: !!q.m, one: !q.m, mc: q.m ? 'v-field--multi' : '', v: this.ansOf(fid, q), set: (e) => { S.ans[q.id] = e.target.value; this.put({ chip: 'Saving' }); const k = this.ck = (this.ck || 0) + 1; this.later(900, () => { if (this.ck === k) this.put({ chip: 'Saved' }); }); } })) }; }),
      send: () => this.work('send', 1000, () => { S.sent[fid] = true; if (top) this.finish('Sent. Thank you, ' + first + '.', 'I use your answers to write your site. You can change them any time.'); else { this.put({ inForm: false }); this.say('Sent. I have your answers.'); } }),
      later: () => { this.home(); this.say('Saved. Finish it any time from Home.'); } };

    /* approval, task, done */
    const ap = APPR[top && top.s === 'approval' ? top.id : 'card'];
    const appr = { title: ap.title, why: ap.why, alt: ap.alt, sides: !!ap.b, img: S.side === 'b' && ap.b ? ap.b : ap.f, f: S.side === 'f', b: S.side === 'b', fc: S.side === 'f' ? 'is-on' : '', bc: S.side === 'b' ? 'is-on' : '', front: put({ side: 'f' }), back: put({ side: 'b' }) };
    const tk = TASKS[top && top.s === 'task' ? top.id : 'photos']; const isPrac = tk === TASKS.practice;
    const task = { t: tk.t, why: tk.why, verb: tk.verb, real: !isPrac, practice: isPrac, act: () => this.say('This opens Messages with my number in it.'), done: () => { if (isPrac) { this.home(); this.stepDone(); return; } S.did[top.id] = true; this.finish('Got it. Thank you, ' + first + '.', 'I take it from here.'); } };
    const dn = S.done || { t: '', l: '' }; const nx = this.needs(place)[0];
    const done = { t: dn.t, l: dn.l, next: !!nx, last: !nx, nextT: nx ? 'Next: ' + nx.verb.toLowerCase().replace('open it', nx.title.charAt(0).toLowerCase() + nx.title.slice(1)).replace('continue', 'finish your questions').replace('take a look', nx.title.charAt(0).toLowerCase() + nx.title.slice(1)) : '', nextGo: () => { S.stack = []; nx.open(); } };
    const ping = { show: scr === 'done' && !S.asked && !S.al.phone, on: () => { S.al.phone = true; this.put({ asked: true }); this.say('Alerts are on. Change them any time in You.'); }, no: put({ asked: true }) };

    /* posts */
    const pv = (p) => { const s = this.stOf(p); return { ...p, n: p.n || false, video: !!p.video, wc: s === 'approved' ? 'is-green' : s === 'needs' ? 'is-red' : '', dot: s === 'needs' ? 'pl-sdot--needs' : s === 'approved' ? 'pl-sdot--approved' : false, fc: s === 'needs' ? 'is-needs' : '', open: () => { this.put({ pid: p.id, seeAll: false }); this.open('post'); } }; };
    const wn = this.waiting().length; const ready = POSTS.filter((p) => this.stOf(p) === 'approved' && !S.taps[p.id]).map(pv);
    const WK = [['M', 28, '2026-12-28'], ['T', 29, '2026-12-29'], ['W', 30, '2026-12-30'], ['T', 31, '2026-12-31'], ['F', 1, '2027-01-01'], ['S', 2, '2027-01-02'], ['S', 3, '2027-01-03']];
    const posts = { line: wn ? (wn === 1 ? '1 post needs your yes.' : `${wn} posts need your yes.`) : 'Nothing needs your yes right now.', wait: wn > 0, verb: wn === 1 ? 'Review 1 post' : `Review ${wn} posts`, ready: ready.length > 0, readyList: ready.slice(0, 3), week: WK.map(([w, n, d], i) => { const p = POSTS.find((x) => x.d === d); const s = p ? this.stOf(p) : ''; return { w, n, c: i === 0 ? 'is-today' : '', dot: !!p, dc: s === 'needs' ? 'pl-dot--needs' : 'pl-dot--ok', label: p ? p.t : 'Nothing going out', tap: () => { if (p) pv(p).open(); } }; }) };
    const src = S.calAds ? ADS : POSTS; const mk = S.calM === 0 ? '2026-12' : '2027-01'; const lead = S.calM === 0 ? 1 : 4; const cells = [...Array(lead).fill({ pad: true, n: false }), ...Array.from({ length: 31 }, (_, i) => { const d = `${mk}-${String(i + 1).padStart(2, '0')}`; const its = src.filter((p) => p.d === d); return { pad: false, n: String(i + 1), c: d === '2026-12-28' ? 'is-today' : '', label: its.length ? its[0].t : 'Nothing on this day', dots: its.map((p) => ({ c: S.calAds ? 'pl-dot--ad' : this.stOf(p) === 'needs' ? 'pl-dot--needs' : this.stOf(p) === 'approved' ? 'pl-dot--ok' : 'pl-dot--plain' })), tap: () => { if (its[0]) pv(its[0]).open(); } }; })];
    const weeks = []; for (let i = 0; i < cells.length; i += 7) weeks.push({ days: cells.slice(i, i + 7).map((c) => ({ dots: [], c: '', label: '', tap: () => {}, ...c })) });
    const okN = POSTS.filter((p) => this.stOf(p) === 'approved').length;
    const cal = { pn: String(POSTS.length), name: S.calM === 0 ? 'December 2026' : 'January 2027', prev: put({ calM: 0 }), next: put({ calM: 1 }), p: !S.calAds, a: S.calAds, pc: S.calAds ? '' : 'is-on', ac: S.calAds ? 'is-on' : '', posts: put({ calAds: false }), ads: put({ calAds: true }), nd: `${wn} need your yes`, ap: `${okN} approved`, month: S.calView === 'month', list: S.calView === 'list', feed: S.calView === 'feed', weeks, items: src.filter((p) => S.calView !== 'list' || p.d.startsWith(mk)).map(pv) };
    const R = S.rev || { ids: ['p1'], i: 0, m: 'ask', res: [] }; const rp = [...POSTS, ...PRAC].find((p) => p.id === R.ids[R.i]) || POSTS[1];
    const inPost = scr === 'post'; const po = [...POSTS, ...ADS].find((p) => p.id === S.pid) || POSTS[0]; const pp = inPost ? po : rp; const imgs = pp.imgs || [pp.img]; const pi = Math.min(S.pic, imgs.length - 1);
    const pic = { img: imgs[pi], many: imgs.length > 1, first: pi === 0, last: pi === imgs.length - 1, count: `${pi + 1} / ${imgs.length}`, dots: imgs.map((_, i) => ({ c: i === pi ? 'is-on' : '' })), prev: put({ pic: pi - 1 }), next: put({ pic: pi + 1 }), video: !!pp.video, ts: (e) => { this.sx = e.touches[0].clientX; }, te: (e) => { const d = e.changedTouches[0].clientX - (this.sx || 0); if (Math.abs(d) < 40) return; const n = d < 0 ? pi + 1 : pi - 1; if (n >= 0 && n < imgs.length) this.put({ pic: n }); } };
    const goNext = () => { const last = R.i + 1 >= R.ids.length; if (R.prac) { if (!last) { this.put({ rev: { ...R, i: R.i + 1, m: 'ask' }, pic: 0, tour: { ...S.tour, ph: 1 } }); this.top(); } return; } if (!last) { this.put({ rev: { ...R, i: R.i + 1, m: 'ask' }, pic: 0 }); this.top(); return; } const y = R.res.filter((x) => x === 'ok').length, c = R.res.length - y; this.finish("That's all of them.", y && c ? `${y} set to go out. I'll redo the ${c === 1 ? 'one' : c} you sent back.` : c ? "I'll redo them and send them back here." : y === 1 ? 'It goes out on its day.' : `All ${y} go out on their day.`); };
    const rev = { p: rp, ask: R.m === 'ask', ok: R.m === 'ok', changed: R.m === 'changed', practice: !!R.prac, okT: R.prac ? 'A real one would be set to go out' : `It's set for ${rp.set}`, said: S.said || 'The words', segs: R.ids.map((_, i) => ({ c: R.res[i] === 'ok' ? 'is-ok' : R.res[i] ? 'is-changed' : i === R.i ? 'is-now' : '' })), copy: () => this.say('Caption copied.') };
    const yes = () => { const res = [...R.res]; res[R.i] = 'ok'; if (R.prac) { this.put({ rev: { ...R, m: 'ok', res } }); this.top(); return; } this.work('yes', 700, () => { S.pst[rp.id] = 'approved'; this.put({ rev: { ...R, m: 'ok', res } }); this.top(); }); };
    const WHY = ['The picture', 'The words', 'The day or time', 'Something else'];
    const why = { list: WHY.map((t, i) => ({ t: i === 0 && imgs.length > 1 ? `The picture (${pi + 1} of ${imgs.length})` : t, on: S.whyR === i, c: S.whyR === i ? 'is-on' : '', tap: put({ whyR: i }) })), v: S.why, set: set('why'), off: S.whyR < 0, send: () => this.work('send', R.prac ? 400 : 900, () => { const res = [...R.res]; res[R.i] = 'change'; if (!R.prac) S.pst[rp.id] = 'making'; this.put({ rev: { ...R, m: 'changed', res }, sheet: null, said: WHY[S.whyR] + (S.why ? ': ' + S.why : ''), why: '', whyR: -1 }); this.top(); if (R.prac && S.tour.cur === 'post') this.stepDone(); }) };
    const four = S.four[po.id] || {}; const ps = this.stOf(po);
    const post = { ...pv(po), eye: ps === 'approved', big: ps !== 'approved' || S.seeAll, taps: ps === 'approved' && !S.seeAll, waits: ps === 'needs', see: put({ seeAll: !S.seeAll }), review: () => { this.back(); this.openReview(po.id); }, copy: () => this.say('Caption copied.'), tl: ps === 'approved' ? 'I made it. You said yes. It goes out ' + po.short + '.' : ps === 'needs' ? 'I made it. It is waiting for your yes.' : ps === 'ad' ? 'I run this one for you.' : 'I am working on it. It lands here when it is ready.',
      steps: [['Save the picture', 'It lands in your photos.', 'Saved to your photos.'], ['Copy the caption', 'The caption and hashtags, ready to paste.', 'Caption copied.'], ['Open Instagram', 'Start a new post and pick the picture.', 'This opens Instagram.'], ["Tell me it's up", 'So I can check how it does.', 'Nice. I marked it as posted.']].map(([t, h, s], i) => ({ n: String(i + 1), t: i === 0 && po.n ? `Save the ${po.n} pictures` : t, h, done: !!four[i], todo: !four[i], c: four[i] ? 'is-done' : '', tap: () => { S.four[po.id] = { ...four, [i]: 1 }; this.say(s); if (i === 3) { S.taps[po.id] = 1; this.later(900, () => this.back()); } } })) };
    const ideas = { line: S.ideas.length === 1 ? '1 sent' : `${S.ideas.length} sent`, list: S.ideas.map((i) => ({ ...i, steps: ['Sent', 'Seen', 'In the plan', 'Made'].map((t, k) => ({ t, c: k < i.s ? 'is-done' : '' })) })) };

    /* project, money, files */
    const P = PROJ[place] || PROJ.nd; const names = Object.keys(STAGE);
    const proj = { name: P.name, round: P.round, segs: segs(6, P.at, P.at), now: names[P.at], n: `${P.at} of 6 done`, next: P.next, url: P.url, stages: names.map((t, i) => ({ t, done: i < P.at, c: i < P.at ? 'is-done' : i === P.at ? 'is-now' : 'is-next', open: S.stage === t, tap: put({ stage: S.stage === t ? '' : t }) })), panel: S.stage ? { t: S.stage, s: names.indexOf(S.stage) < P.at ? 'Done' : names.indexOf(S.stage) === P.at ? 'You are here' : 'Up next', l: STAGE[S.stage] } : false,
      reqs: place === 'nd' ? [...(S.sentChg || []).map((t) => ({ t, line: 'Sent just now', on: true, wait: false, done: false, wc: '' })), { t: 'Make the logo bigger', line: 'Your feedback, Dec 26', wait: !S.reqDone, on: S.reqDone, done: false, wc: S.reqDone ? '' : 'is-waiting', asked: 'Bigger on phones only, or on computers too?', v: S.reqV, set: set('reqV'), off: !S.reqV.trim(), send: () => { this.put({ reqDone: true }); this.say('Sent. I have your answer.'); } }, { t: 'Make the tagline shorter', line: 'Your feedback, Dec 26', wait: false, on: false, done: true, wc: '' }] : false,
      gets: P.gets.map(([t, d]) => ({ t, done: !!d, c: d ? 'is-done' : '' })), getsN: `${P.gets.filter((g) => g[1]).length} of ${P.gets.length} done`, visit: () => this.say('This opens your site.'), old: place === 'nd', oldOpen: S.oldOpen, oldTap: put({ oldOpen: !S.oldOpen }) };
    const pk = place === 'all' ? 'lt' : place; const M = PAY[pk]; const owed = M.amt > 0 && !S.paid[pk]; const past = [...(S.paid[pk] ? [[M.what, 'Today', M.amt]] : []), ...M.past]; const shown = S.more ? past : past.slice(0, 5); const pdn = (M.paid || 0) + (S.paid[pk] ? 1 : 0);
    const mon = { line: owed ? (M.late ? 'One payment is past due.' : 'One payment is due.') : 'You are paid up.', owed, clear: !owed, clearL: M.clear, due: M.due, late: !!M.late, amt: money(M.amt), what: M.what, verb: 'Pay ' + money(M.amt), plan: !!M.plan, planN: `${pdn} of ${M.plan} paid`, segs: segs(M.plan || 0, pdn, pdn), planL: owed ? `${money(M.amt)} is next, due today.` : 'The next one is $200 on Thu, Jan 28.', past: past.length > 0, list: shown.map(([t, at, a]) => ({ t, at, a: money(a) })), moreOn: past.length > 5, moreT: S.more ? 'Show fewer' : `Show all ${past.length}`, more: put({ more: !S.more }), care: !!M.care };
    const fi = ([t, l, k]) => ({ t, l, sw: k[0] === '#' ? k : false, d: k[0] === '#' ? false : IC[k] || IC.file, verb: k[0] === '#' ? 'Copy' : k === 'type' ? 'Copy' : 'Open', act: () => this.say(k[0] === '#' || k === 'type' ? `Copied ${t}.` : `This opens ${t}.`) });
    const files = { newest: (NEWEST[place] || NEWEST.nd).map(([t, at, k]) => fi([t, 'Added ' + at, k])), folders: place === 'nd' ? FOLD.nd.map(([t, fs]) => ({ t, n: String(fs.length), open: !!S.fold[t], shut: !S.fold[t], tap: () => { S.fold[t] = !S.fold[t]; this.put({}); }, files: fs.map(fi) })) : false, drive: () => this.say('This opens Google Drive.') };

    /* sheets */
    const payP = S.payP || (place === 'all' ? 'lt' : place); const PP = PAY[payP] && PAY[payP].amt ? PAY[payP] : PAY.nd; const payKey = PAY[payP] && PAY[payP].amt ? payP : 'nd';
    const pay = { amt: money(PP.amt), what: `${PP.what}. ${PP.due}.`, note: PP.note, copy: () => this.say('Copied.'), openApp: () => this.say('This opens that app with the amount filled in.'), card: () => this.work('pay', 1300, () => { S.paid[payKey] = true; this.finishOn('Paid. Thank you, ' + first + '.', PP.thanks); }) };
    const prac = running && T.ph !== 'done';
    const msg = { v: S.msg, n: S.msg.length, set: set('msg'), off: !S.msg.trim(), text: () => this.say('This opens Messages.'), mail: () => this.say('This opens your email.'), send: () => this.work('send', prac ? 400 : 900, () => { this.put({ sheet: null, msg: '' }); if (S.tour.cur === 'msg') this.stepDone(); else this.say('Sent. I read every one.'); }) };
    const AREAS = place === 'nd' ? ['Business card', 'Website', 'Posts', 'Something else'] : ['Home page', 'Website', 'Something else'];
    const chg = { areas: AREAS.map((t, i) => ({ t, on: S.area === i, c: S.area === i ? 'is-selected' : '', tap: put({ area: i }) })), v: S.chg, n: S.chg.length, set: set('chg'), off: !S.chg.trim(), send: () => this.work('send', 900, () => { const tx = S.chg.trim(); S.sentChg = [tx.length > 60 ? tx.slice(0, 57) + '...' : tx, ...(S.sentChg || [])]; this.put({ sheet: null, chg: '' }); if (scr === 'approval') { S.appr[top.id] = true; this.finish('Sent. I make the change next.', 'The new version comes back here for your yes.'); } else this.say('Sent. Follow it on the Project page.'); }) };
    const idea = { v: S.idea, set: set('idea'), off: !S.idea.trim(), isPost: !S.ideaV, isVideo: S.ideaV, pc: S.ideaV ? '' : 'is-selected', vc: S.ideaV ? 'is-selected' : '', post: put({ ideaV: false }), video: put({ ideaV: true }), send: () => this.work('send', prac ? 400 : 800, () => { if (prac && S.tour.cur === 'idea') { this.put({ sheet: null, idea: '' }); this.stepDone(); return; } S.ideas = [{ t: S.idea.trim(), at: 'Today', s: 1, line: 'Sent. I answer it right here.' }, ...S.ideas]; this.put({ sheet: null, idea: '' }); this.say('Sent. I answer it in Your ideas.'); }) };
    const add = { v: S.add, ph: prac ? 'Send Rob my logo' : '', set: set('add'), off: !S.add.trim(), me: !S.addRob, rob: S.addRob, mc: S.addRob ? '' : 'is-on', rc: S.addRob ? 'is-on' : '', setMe: put({ addRob: false }), setRob: put({ addRob: true }), send: () => { const t = S.add.trim(); if (prac && S.tour.cur === 'tasks') { this.put({ ptask: { t, rob: S.addRob, done: false }, sheet: null, add: '', tour: { ...S.tour, ph: 1 } }); this.top('end'); return; } S.mine = [...S.mine, { id: 'x' + S.mine.length, t, line: S.addRob ? 'For me to do' : '', done: false }]; this.put({ sheet: null, add: '', addRob: false }); this.say(S.addRob ? 'Added. It is on my list.' : 'Added.'); } };
    const mdv = S.md === 'skip' ? { t: 'Skip the walkthrough?', l: "You won't see this again. You can always message me.", yes: 'Skip it', no: 'Keep it', go: () => this.put({ md: null, tour: { ...S.tour, on: false, cur: null } }) } : S.md === 'yes' ? { t: 'Approve ' + ap.title.charAt(0).toLowerCase() + ap.title.slice(1) + '?', l: 'This one is final: once it goes, I start on it.', yes: 'Yes, approve it', no: 'Not yet', go: () => { S.appr[top.id] = true; this.put({ md: null }); this.finish(ap.done, ap.doneL); } } : {};

    /* coach */
    const CO = { switch: ['Tap the name at the top left, then pick a business.', 'Each business has its own pages. All businesses shows everything together.'], needs: [ph === 1 ? 'This is what one looks like. Read it, then tap Got it.' : 'Anything I need from you shows up here. Open the practice one.', 'Anything I need from you shows up here first.'], tasks: [ph === 1 ? 'Now tick it off.' : 'Add a task for yourself. Try: Send Rob my logo.', "That's your own list. Pick Rob when you add one and it goes to me."], post: [ph === 1 ? "Pretend this one isn't right. Tap Ask for a change." : R.m === 'ok' ? 'That is all it takes. Now the next one.' : 'I made this for you. Look it over, then tap Approve.', 'Nothing goes out without your yes, and I redo what you want changed.'], idea: ['Got an idea for a post? Tap Suggest an idea and type anything.', "That's how you ask for a post. I answer it right here."], money: ['This is where you pay. Now open Files.', 'Finished files land here, and they are yours to keep.'], msg: [DESK ? 'Tap Message Rob and write me anything.' : 'Tap the red button and write me anything.', "That's the fastest way to reach me."] };
    const stl = this.steps(); const ci = stl.findIndex(([k]) => k === cur); const leftAfter = stl.filter(([k]) => !T.done.includes(k)).length;
    const focusBar = (scr === 'review' && !(R.m === 'changed' && R.prac)) || scr === 'approval';
    const coach = { pad: running ? 'has-coach' : '', on: running && !S.sheet && !S.md && !S.wel, k: `Step ${ci + 1} of ${stl.length}`, t: running ? (ph === 'done' ? CO[cur][1] : CO[cur][0]) : '', done: ph === 'done', nextT: leftAfter ? 'Next step' : 'Finish', next: () => this.nextStep(), leave: () => { this.put({ tour: { ...S.tour, cur: null, ph: 0 }, ptask: null }); this.home(); }, c: (top ? (focusBar ? 'cb--bar' : 'cb--low') : '') };
    const tour = { card: cardOn && !loading, segs: segs(stl.length, stl.filter(([k]) => T.done.includes(k)).length, -1), count: `${stl.filter(([k]) => T.done.includes(k)).length} of ${stl.length}`, rows: stl.map(([k, t], i) => { const d = T.done.includes(k); const now = !d && stl.findIndex(([x]) => !T.done.includes(x)) === i; return { title: t, done: d, now, c: d ? 'is-done' : now ? 'is-now' : '', verb: T.done.length > 1 ? 'Continue' : 'Start', start: () => this.startStep(k) }; }), skip: put({ md: 'skip' }), finish: () => { this.put({ tour: { ...S.tour, on: false, cur: null } }); this.home(); } };

    /* chrome */
    const TITLES = { needs: 'Needs you', approval: 'Approve', task: isPrac ? 'Practice' : 'Needs you', done: 'Done', form: 'Questions', updates: 'Latest from me', review: R.prac ? 'Practice' : `${R.i + 1} of ${R.ids.length}`, post: 'Post', ideas: 'Your ideas', you: 'You', alerts: 'Alerts', prints: 'Order more prints', refer: 'Refer someone', reviewme: 'Leave a review', settings: 'Settings', tourend: 'All done', call: 'Our call' };
    const PG = { home: 'Home', posts: 'Posts', project: 'Project', money: 'Money', files: 'Files' };
    const is = {}; ['home', 'posts', 'project', 'money', 'files', 'needs', 'approval', 'task', 'done', 'form', 'updates', 'review', 'post', 'ideas', 'you', 'alerts', 'prints', 'refer', 'reviewme', 'settings', 'tourend', 'call'].forEach((k) => { is[k] = scr === k && !loading; });
    is.all = place === 'all'; is.built = place === 'tt'; is.plainHome = place === 'nd' || place === 'lt'; is.focus = !!top; is.titled = !!top && !['done', 'tourend', 'approval', 'task', 'reviewme', 'refer'].includes(top.s); is.tabs = !top; is.sk = loading === 'skel'; is.fail = loading === 'fail'; is.switcher = sharon; is.one = !sharon; is.tabbar = !top && tabs.length > 0;
    const brand = BRAND[place]; const go = { needs: () => this.open('needs'), updates: () => this.open('updates'), review: () => this.openReview(), idea: put({ sheet: 'idea', idea: '' }), ideas: () => this.open('ideas'), views: put({ sheet: 'views' }), msg: put({ sheet: 'msg' }), pay: () => this.put({ sheet: 'pay', payP: place === 'all' ? 'lt' : place }), change: put({ sheet: 'change' }), addTask: put({ sheet: 'addtask', add: '' }), home: () => this.home(), you: () => { if (!(top && top.s === 'you')) this.open('you'); }, back: () => this.back(), alerts: () => this.open('alerts'), prints: () => this.open('prints'), refer: () => this.open('refer'), reviewme: () => this.open('reviewme'), settings: () => this.open('settings'), again: () => { this.put({ tour: { on: true, done: ['code'], cur: null, ph: 0 } }); if (sharon) this.S.place = 'all'; this.home(); }, signout: () => this.put({ door: 'in', stack: [], tab: 'home', sheet: null, code: '', err: '' }), forgot: () => this.say('This opens a text to me.'), a2hs: () => this.say('Your phone asks to add it. Tap Add.'), switcher: put({ sheet: 'switch' }) };
    const flip = (k) => ({ on: S.al[k], flip: () => { S.al = { ...S.al, [k]: !S.al[k] }; this.put({ asked: true }); } });
    const tq = S.qty.reduce((a, q, i) => a + q * PRINTS[i][1], 0);
    const bizList = ['lt', 'tt'].map((p) => { const n = this.needs(p).filter((x) => !x.practice).length; return { ...badge(p), n: n || false, pill: n ? (n === 1 ? '1 thing for you' : `${n} things for you`) : 'All caught up', pc: n ? 'is-needs' : '', line: p === 'lt' ? 'Supervision site: Build' : 'Getting set up', open: () => this.toPlace(p), sc: place === p ? 'is-on' : '' }; });
    const DS = { set1: ['Set your code', 'Pick four digits you will remember. This is how you get in.', 'Your code', 'Next'], set2: ['Type it again', 'The same four digits, one more time.', 'Your code again', 'Save my code'], in: ['Welcome back', 'Type your four digit code.', 'Your code', 'Sign in'] };
    const dk = DS[S.door] || DS.in;
    const door = { demo: S.door === 'demo', set: ['set1', 'set2', 'in'].includes(S.door), t: dk[0], l: dk[1], f: dk[2], b: dk[3], who: S.door === 'in', v: S.code, setv: (e) => this.put({ code: e.target.value.replace(/\D/g, '').slice(0, 4), err: '' }), err: S.err, off: S.code.length !== 4, help: S.door === 'in' ? "Forgot it? Text me and I'll reset it." : 'Try any four digits in this demo, like 4826.', submit: (e) => { if (e && e.preventDefault) e.preventDefault(); if (S.code.length !== 4) return; if (S.door === 'set1') { if (/^(\d)\1{3}$|^1234$|^4321$/.test(S.code)) { this.put({ err: 'That one is easy to guess. Pick another.', code: '' }); return; } this.put({ code1: S.code, code: '', door: 'set2' }); return; } if (S.door === 'set2') { if (S.code !== S.code1) { this.put({ err: '', code: '', door: 'set1' }); this.S.err = 'Those did not match. Start again.'; this.put({}); return; } this.work('door', 700, () => this.put({ door: null, code: '', wel: { mode: 'first' }, tour: { on: true, done: ['code'], cur: null, ph: 0 } })); return; } this.work('door', 700, () => { this.put({ code: '', net: 'good' }); this.launch(); }); } };
    const wh = `${greet}, ${first}`; const wneed = things(this.needs(place).filter((x) => !x.practice).length);
    const wel = { first: !!S.wel && S.wel.mode === 'first', back: !!S.wel && S.wel.mode === 'back', c: S.wel && S.wel.out ? 'is-up' : '', h: wh, l: S.wel && S.wel.mode === 'first' ? (sharon ? 'Your payments, files and anything I need from you are all here.' : 'Your posts, payments, files and anything I need from you are all here.') : S.wel && (S.wel.hold || S.wel.known) ? wneed : '', show: () => { this.slideUp(); this.startStep(this.steps()[1][0]); }, look: () => this.slideUp(), skip: () => this.slideUp() };
    const chip = (l, k, v) => l.map(([id, t]) => ({ t, on: S[k] === id, c: S[k] === id ? 'is-selected' : '', tap: put({ [k]: id }) }));
    const upd = (UPD[place] || UPD.nd).map(([t, at]) => ({ t, at }));

    return {
      A, is, go, ring, tabs, next, need, tour, coach, form, appr, task, done, ping, posts, cal, rev, pic, why, post, ideas, proj, money: mon, files, pay, msg, chg, idea, add, door, wel, me: { av: sharon ? 'var(--v-chart-2)' : 'var(--v-chart-5)', name: first, ini: first.slice(0, 2).toUpperCase(), biz: sharon ? 'Legacy Therapy and Thomas Trucking' : NAMES.nd },
      box: (el) => this.box(el), focusC: top ? 'is-focused' : '', chromeA: top ? 'focused' : 'tabs', primA: brand ? 'brand' : 'kit', tabsA: tabs.length === 1 ? 'one' : undefined, brandA: brand ? 'true' : undefined, rootStyle: brand ? { '--pa-brand': brand, '--pa-primary': brand } : {}, bizbar: !!brand, title: top ? TITLES[top.s] : '', page: top ? TITLES[top.s] : PG[S.tab],
      hello: `${greet}, ${first}`, helloLine: loading === 'skel' || loading === 'fail' ? '' : need.length ? things(need.filter((x) => !x.practice).length) : "Here's where things stand.", here: { ...badge(place), name: NAMES[place] }, tabHide: top ? 'is-hidden' : '', fabRing: ring.msg, swRing: ring.sw,
      needs: { on: need.length > 0, none: !need.length, list: need }, stat: { on: st.length > 0 && !cardOn, list: st.slice(0, 3) }, latest: { on: !!UPD[place], ok: !S.badLatest, bad: S.badLatest, t: upd[0].t, at: upd[0].at, retry: () => this.work('latest', 900, () => this.put({ badLatest: false })) }, updates: upd, bizs: bizList,
      tasks: { list: mine, left: left ? `${left} left` : 'All done' }, tipSteps: { on: S.tip && !T.on, hide: put({ tip: false }) }, steps: { list: [['Paperwork', 'Done', 'Your LLC and insurance forms are in.'], ['Insurance', 'Happening now', 'I wait on your certificate, then I add it to the site.'], ['Trucks on the road', 'Coming up', 'Your page goes live with your DOT number on it.']].map(([t, s, l], i) => ({ t, c: i === 0 ? 'is-done' : i === 1 ? 'is-done is-now' : '', open: S.stepOpen === i, tap: put({ stepOpen: S.stepOpen === i ? -1 : i }) })), open: S.stepOpen >= 0, panel: S.stepOpen >= 0 ? [{ t: 'Paperwork', s: 'Done', l: 'Your forms are in.' }, { t: 'Insurance', s: 'Happening now', l: 'Once your certificate is in, I add it to the site.' }, { t: 'Trucks on the road', s: 'Coming up', l: 'Your page goes live with your DOT number on it.' }][S.stepOpen] : {} },
      call: { h: place === 'tt' ? 'Our next call' : 'Our next call', cal: () => this.say('Added to your calendar.') },
      alerts: { word: S.al.phone ? 'On' : 'Off', phone: flip('phone'), more: S.al.phone && !sharon, posts: flip('posts'), day: flip('day'), ideas: flip('ideas') },
      prints: { list: PRINTS.map(([t, p], i) => ({ t, p: `$${p} each`, n: String(S.qty[i]), less: () => { S.qty = S.qty.map((q, k) => (k === i ? Math.max(0, q - 1) : q)); this.put({}); }, moreq: () => { S.qty = S.qty.map((q, k) => (k === i ? q + 1 : q)); this.put({}); } })), verb: tq ? `Order, ${money(tq)}` : 'Order', off: !tq, send: () => { this.put({ qty: [0, 0, 0, 0, 0] }); this.finish('Got your order.', 'I send you a payment link next. Then I print it.'); } },
      refer: { copy: () => this.say('Copied. Send it to anyone.'), share: () => this.say('This opens your share menu.') },
      stars: { list: [1, 2, 3, 4, 5].map((n) => ({ l: `${n} star${n > 1 ? 's' : ''}`, on: S.star === n, c: n <= S.star ? 'is-on' : '', tap: put({ star: n }) })), v: S.starT, set: set('starT'), ok: S.starOk, flip: () => this.put({ starOk: !S.starOk }), off: !S.star, send: () => this.finish('Thank you, ' + first + '.', 'That helps more than you know.') },
      sh: { pay: S.sheet === 'pay', msg: S.sheet === 'msg', change: S.sheet === 'change', plchange: S.sheet === 'plchange', idea: S.sheet === 'idea', addtask: S.sheet === 'addtask', views: S.sheet === 'views', switch: S.sheet === 'switch' }, sheetPractice: running && T.ph !== 'done', closeSheet: put({ sheet: null }), sheetBack: (e) => { if (e.target === e.currentTarget) this.put({ sheet: null }); },
      md: { on: !!S.md, ...mdv, close: put({ md: null }) }, views: [['list', 'List'], ['month', 'Month'], ['feed', 'Feed']].map(([k, t]) => ({ t, on: S.calView === k, tap: put({ calView: k, sheet: null }) })),
      sw: { list: [{ ...badge('all'), n: false, on: place === 'all', c: place === 'all' ? 'is-on' : '', tap: () => this.toPlace('all') }, ...['lt', 'tt'].map((p, i) => ({ ...badge(p), n: bizList[i].n, on: place === p, c: place === p ? 'is-on' : '', tap: () => this.toPlace(p) }))] },
      bar: { review: scr === 'review' && R.m === 'ask', ok: scr === 'review' && R.m === 'ok', changed: scr === 'review' && R.m === 'changed' && !R.prac, appr: scr === 'approval', ask: () => { if (scr === 'approval') { this.put({ sheet: 'change', area: 0 }); return; } this.put({ sheet: 'plchange' }); }, yes: () => { if (scr === 'approval') this.put({ md: 'yes' }); else yes(); }, next: goNext, nextT: R.i + 1 < R.ids.length ? `Next post, ${R.ids.length - R.i - 1} left` : 'Finish', save: () => this.say('Saved to your photos.') },
      sk: { home: S.tab === 'home', posts: S.tab === 'posts', rows: ['project', 'money', 'files'].includes(S.tab), slow: S.slow }, skTap: () => { if (S.start === 'loading' && S.load === 'skel' && !S.seen.x) { S.seen.x = 1; this.put({ load: null, slow: false }); } }, retry: () => this.work('retry', 1100, () => this.put({ load: null, net: 'good' })),
      demo: { times: chip([[null, 'Right now'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']], 'part'), nets: chip([['good', 'Good'], ['slow', 'Slow'], ['none', 'None'], ['one', 'One part fails']], 'net'), go: () => this.launch() },
      busyPay: busy('pay'), busySend: busy('send'), busyDoor: busy('door'), busyRetry: busy('retry'), busyLatest: busy('latest'), busyYes: busy('yes'), toast: { c: S.sheet ? 'tsts--top' : focusBar || (top && running) ? 'tsts--bar' : top ? 'tsts--low' : '', on: !!S.toast, t: S.toast, x: put({ toast: '' }) },
      side: { st: S.rail ? 'rail' : 'open', l: S.rail ? 'Open the menu' : 'Close the menu', tap: put({ rail: !S.rail }) }
    };
  }
}
