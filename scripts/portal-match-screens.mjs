/* How scripts/portal-match.mjs reaches each of the 93 approved pictures in the build, and the differences that are allowed.
 *
 * A later milestone corrects an ADDRESS, a TAP or what the server is asked to do here. It never touches a measurement: those are
 * scripts/portal-match-approved.json, from the design.
 *
 *   phone(id, milestone, at, taps, more)      the picture docs/portal-approved/phone/<id>.png, 390 x 844, Damian's account
 *   computer(id, milestone, at, taps, more)   docs/portal-approved/computer/<id>.png, 1440 x 900
 *   at        the address inside the client app ('/' is /app here). Opening it has to stay there, or the screen is "not built yet".
 *   taps      tap(name) a button or a link by the name a screen reader hears (all of it, else how it starts); tick(name) a box;
 *             pick(name) one of several; type(label, text) into the field with that label; bottom the end of the page; down(n)
 *             n pixels; left(words) waits until a message has left by itself. The first one that is not there makes the screen
 *             "not built yet", with the name of what is missing.
 *   from      starts where another screen ended (its key), in the same page when it was just measured. A walk is one visit.
 *   account   damian or sharon (scripts/portal-accounts.mjs)
 *   serve     what scripts/portal-serve.mjs is asked for: tour false (they never saw the walkthrough), delay [[ms, /which/]],
 *             fail [[/which/, status]], signedOut, data(stores) to change the sample data before the page asks
 *   wait      words this screen has and what came before it lacks: until they are there it is "not built yet"
 *   hold      words of a screen that leaves by itself: measured the moment they are there, with motion on
 *   motion    with motion on (a skeleton is drawn plain without it); every other screen is opened with Reduce motion
 *   browser   a function run in the page before the app, for what this browser cannot do itself (pings: scripts/push-ui-test.mjs)
 *   hour      the hour on the phone's own clock (the server's stays 5:30 PM)
 *   sameAs    the same page further down, or the same moment twice: what the other one already said is counted, not repeated
 *   demo      the design's own screen, not part of the app (SPEC.md 0)
 *
 * WHERE AN ADDRESS COMES FROM: SPEC.md names /posts, /posts/review, /posts/<id>, /posts/ideas and /needs; the app has /forms/<id>,
 * /project, /money, /files, /you and /b/<business> today. What opens over Home (an approval, a task, Our call, Latest from me) and
 * You's own screens have no address yet (docs/PORTAL-NEXT-DECISIONS.md 66), so they are reached by tapping, as a client would. */
import { ACCOUNTS } from './portal-accounts.mjs';

const tap = (name) => ({ role: 'button|link|menuitem|menuitemradio|tab', name }); const tick = (name) => ({ role: 'checkbox', name }); const pick = (name) => ({ role: 'radio|button|menuitemradio', name });
const type = (label, text) => ({ type: label, text }); const left = (words) => ({ left: words }); const down = (n) => ({ scroll: n }); const bottom = { scroll: 'end' };
const screen = (folder, width) => (id, milestone, at, taps = [], more = {}) => ({ id, key: `${folder}/${id}`, pic: `${folder}/${id}.png`, width, account: 'damian', at, taps, milestone, ...more });
const phone = screen('phone', 390); const computer = screen('computer', 1440);
const { damian, sharon } = ACCOUNTS; const P4 = `/posts/${damian.lead.slice(0, 2)}${(0xa4).toString(16).padStart(22, '0')}`; const TRUCKS = `/b/${sharon.linked}`;
const READ = /^\/api\/portal(\?(?!view=)|$)/;

/* Nothing waiting: paid, sent, approved and done, in the shapes the routes write. */
const at = '2026-12-28T16:00:00.000Z';
const nothingWaiting = (stores) => {
  for (const p of stores.projects) if (p.leadId === damian.lead) for (const v of p.invoices) if (v.dueAt.slice(0, 10) <= '2026-12-28' && v.status !== 'paid') Object.assign(v, { status: 'paid', paidAt: at });
  for (const f of stores.forms) if (f.leadId === damian.lead && f.mode === 'collect') f.status = 'answered'; for (const r of stores.form_responses) if (r.leadId === damian.lead && r.draft) Object.assign(r, { draft: false, submittedAt: at });
  for (const p of stores.posts) if (p.leadId === damian.lead && p.status === 'review') Object.assign(p, { status: 'approved', approvedAt: at, decidedAt: at });
  for (const p of stores.posts) if (p.leadId === damian.lead && p.status === 'approved' && p.date === '2026-12-28') Object.assign(p, { status: 'posted', postedAt: at }); // the one that goes up today is up
  for (const l of stores.call_leads) if (l._id === damian.lead) { l.portal.lastPaidSeenAt = at; for (const a of l.portal.approvals) if (a.status === 'pending') Object.assign(a, { status: 'approved', respondedAt: at }); for (const c of l.checklists) if (c.id === 'photos') for (const t of c.items) Object.assign(t, { done: true, doneAt: at }); }
};
const ringing = (stores) => { for (const l of stores.call_leads) if (l._id === damian.lead) l.portal.pushDevices = 1; }; // a device with alerts on, as the push action counts it
/* A phone that has been in before keeps their name, the business's look and the menu's words (src/clientapp/open.js), which is what a
 * loading page and the welcome are drawn from. The welcome is held still for the picture; everywhere else it has been already. */
const keeps = () => { const f = { v: 1, first: 'Damian', place: 'Northside Detailing', initials: 'ND', color: '#1d4ed8', light: false, brand: '', main: false, own: false, tabs: ['Home', 'Posts', 'Project', 'Money', 'Files'] }; localStorage.setItem('vz_app_frame', JSON.stringify(f)); };
const beenIn = `(${keeps})();{const d=new Date();localStorage.setItem('vz_app_part',d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()+(d.getHours()<12?' morning':d.getHours()<17?' afternoon':' evening'))}`;
const held = `(${keeps})();localStorage.removeItem('vz_app_part');document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.vz-wel{animation:none!important}';document.head.append(s)});`;
/* Latest from me breaks on its own: its newest line comes back with a day nothing can read. */
const oneBroken = `(${keeps})();{const f=window.fetch;window.fetch=async(u,o)=>{const r=await f(u,o);if(!/\\/api\\/portal(\\?(?!view=)|$)/.test(String(u))||(o&&o.method==='POST'))return r;const d=await r.json();for(const c of d.cards||[])if(c.id==='home')c.feed=[{text:'x',at:{toString:null,valueOf:null}}];return new Response(JSON.stringify(d),{status:r.status,headers:{'Content-Type':'application/json'}})}}`;
const noCode = (stores) => { for (const l of stores.call_leads) if (l._id === damian.lead) delete l.portal.code; };
/* The payment lands while they are in the app: it reads as paid from the moment they tick their own task, which is what makes the app read the door again. */
const paidLater = (stores) => {
  const went = () => stores.call_leads.some(l => l._id === damian.lead && l.checklists.some(c => c.items.some(t => t.id === 'm1' && t.done)));
  for (const p of stores.projects) if (p.leadId === damian.lead) for (const v of p.invoices) if (v.label === 'Payment 3 of 6') { const was = v.status; Object.defineProperties(v, { status: { enumerable: true, get: () => (went() ? 'paid' : was) }, paidAt: { enumerable: true, get: () => (went() ? at : '') } }); }
};

/* You with Leave a review on it: that row is there once the newest project is delivered, so here the logo project is the newest. */
const delivered = { data: (stores) => { for (const p of stores.projects) if (p.leadId === damian.lead && p.stage === 'delivered') p.createdAt = new Date('2026-12-02T15:00:00Z'); } };
/* The files in the picture are the finished logo project's, all open. The door sends every project's, each locked until it is paid (decision 103), so here the
 * website, which is not paid yet, has none. */
const logoFiles = { data: (stores) => { for (const p of stores.projects) if (p.leadId === damian.lead && p.stage !== 'delivered') p.deliverables = []; } };
/* The walkthrough: they never saw it. One visit from beginning to end, so it is served once, with what its pictures of Files and of an approved post are drawn
 * from: the files above, and a phone that gets pings (the reminder line is true only there). */
const first = { tour: false, data: (stores) => { logoFiles.data(stores); ringing(stores); } };
/* A phone that can get pings, asked and answered yes, the way scripts/push-ui-test.mjs gives its page one. */
const canPing = () => {
  let sub = null; const mk = () => ({ endpoint: 'https://push.example/this-phone', unsubscribe: async () => { sub = null; return true; }, toJSON: () => ({ endpoint: 'https://push.example/this-phone', keys: { p256dh: 'k', auth: 'a' } }) });
  const reg = { pushManager: { getSubscription: async () => sub, subscribe: async () => { sub = mk(); return sub; } } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(reg), register: async () => reg, addEventListener() {}, controller: null } });
  window.PushManager = window.PushManager || function PushManager() {}; window.Notification = Object.assign(function Notification() {}, { permission: 'default', requestPermission: async () => 'granted' });
};

export const SCREENS = [
  /* Home and what opens over it (milestone 4). */
  phone('3a-Home', 4, '/'),
  phone('3c-Pay', 4, '/', [tap('Pay $200')], { from: 'phone/3a-Home' }),
  phone('3a-Home-scrolled', 4, '/', [bottom], { sameAs: 'phone/3a-Home' }),
  phone('state-latest-from-me', 4, '/', [tap('See all')]),
  phone('state-our-call', 4, '/', [tap('Our call')]),
  phone('state-one-card-failed', 4, '/', [bottom], { wait: "This part didn't load", browser: { content: oneBroken } }),
  phone('3b-Needs', 4, '/needs'),
  phone('3d-Approve', 4, '/needs', [tap('Approve your business card')], { from: 'phone/3b-Needs' }),
  phone('state-approve-change-sheet', 4, '/needs', [tap('Ask for a change')], { from: 'phone/3d-Approve' }),
  phone('state-approve-confirm', 4, '/needs', [tap('Approve your business card'), tap('Approve')]),
  phone('3e-Questions', 4, `/forms/${damian.form}`),
  phone('3e-Questions-scrolled', 4, `/forms/${damian.form}`, [bottom], { from: 'phone/3e-Questions', sameAs: 'phone/3e-Questions' }),
  phone('3f-Finished', 4, '/', [tap('Pay $200'), tap('Pay with card or Apple Pay'), tap('Close'), tap('4 more things'), tick('Pick a photo for the About page'), tap('Back'), left('Done: Pick a photo')], { serve: { data: paidLater } }), // the card's page opens in its own tab; the read that says it landed opens Done (decision 65)
  phone('3g-CaughtUp', 4, '/', [], { serve: { data: nothingWaiting }, wait: "You're all caught up" }),
  phone('5f-Message', 4, '/', [tap('Message Rob')]),
  phone('6a-TwoBusinesses', 4, '/', [], { account: 'sharon' }),
  phone('6b-Switch', 4, '/', [tap('All businesses')], { account: 'sharon', from: 'phone/6a-TwoBusinesses' }),
  phone('6a-TwoBusinesses-scrolled', 4, '/', [bottom], { account: 'sharon', sameAs: 'phone/6a-TwoBusinesses' }),
  phone('6c-BuiltPage', 4, TRUCKS, [], { account: 'sharon' }),
  phone('state-built-form-open', 4, TRUCKS, [tap('Tell me about the trucks'), down(508)], { account: 'sharon', from: 'phone/6c-BuiltPage' }),
  phone('6c-BuiltPage-scrolled', 4, TRUCKS, [bottom], { account: 'sharon', sameAs: 'phone/6c-BuiltPage' }),

  /* Posts (milestone 3). */
  phone('4a-Posts', 3, '/posts'),
  phone('state-posts-views-sheet', 3, '/posts', [down(342), tap('Other views')], { from: 'phone/4a-Posts' }), // scrolled to it first: a tap that scrolls by itself leaves the page gliding under the picture
  phone('4a-Posts-scrolled', 3, '/posts', [bottom], { sameAs: 'phone/4a-Posts' }),
  phone('state-posts-month-scrolled', 3, '/posts', [tap('Other views'), pick('Month'), bottom]),
  phone('4e-Idea', 3, '/posts', [tap('Suggest an idea')]),
  phone('state-your-ideas', 3, '/posts/ideas'),
  phone('4b-Review', 3, '/posts/review'),
  phone('4c-Change', 3, '/posts/review', [tap('Ask for a change')], { from: 'phone/4b-Review' }),
  phone('state-post-sent-back', 3, '/posts/review', [pick('The words'), tap('Send to Rob')], { from: 'phone/4c-Change' }),
  phone('state-post-approved', 3, '/posts/review', [tap('Approve')], { serve: { data: ringing } }), // the picture's reminder line is true only on a phone that gets pings
  phone('4d-PostPage', 3, P4),

  /* The other pages (milestone 5). */
  phone('5a-Project', 5, '/project'),
  phone('5a-Project-scrolled', 5, '/project', [bottom], { from: 'phone/5a-Project', sameAs: 'phone/5a-Project' }),
  phone('5b-Money', 5, '/money'),
  phone('5b-Money-scrolled', 5, '/money', [bottom], { from: 'phone/5b-Money', sameAs: 'phone/5b-Money' }),
  phone('5c-Files', 5, '/files', [], { serve: logoFiles }),
  phone('state-files-folder-open', 5, '/files', [tap('Brand kit'), down(27)], { from: 'phone/5c-Files' }),
  phone('5d-You', 5, '/you', [], { serve: delivered }),
  phone('state-you-prints', 5, '/you', [tap('Order more prints')], { from: 'phone/5d-You' }),
  phone('state-you-refer', 5, '/you', [tap('Refer someone')]),
  phone('state-you-review', 5, '/you', [tap('Leave a review')], { serve: delivered }),
  phone('state-you-settings', 5, '/you', [tap('Settings')]),
  phone('5e-Alerts', 5, '/you', [tap('Alerts'), { role: 'switch', name: 'Pings on this phone' }], { browser: canPing }), // drawn with this phone's pings on

  /* Opening the app (milestone 6). */
  phone('1b-Code', 6, `/c/${damian.token}`, [], { serve: { signedOut: true, data: noCode } }),
  phone('2a-Morning', 6, '/', [], { hour: 9, hold: '5 things need you.', browser: { content: held } }),
  phone('2b-Afternoon', 6, '/', [], { hour: 14, hold: '5 things need you.', browser: { content: held } }),
  phone('2c-Evening', 6, '/', [], { hour: 18, hold: '5 things need you.', browser: { content: held } }),
  phone('2d-RealSpeed', 6, '/', [], { demo: "the demo's own controls" }),
  phone('2e-Loading', 6, '/', [], { serve: { delay: [[20000, READ]] }, wait: 'Still loading', motion: true, browser: { content: beenIn } }),
  phone('2f-Failed', 6, '/', [], { serve: { fail: [[READ, 500]] }, wait: "I couldn't load this page", browser: { content: beenIn } }),

  /* The walkthrough, one visit from the first open to the end (milestone 7). */
  phone('1a-Main', 7, '/', [], { serve: first, wait: 'Show me around' }),
  phone('1c-Walk', 7, '/', [tap("I'll look around first")], { serve: first, from: 'phone/1a-Main' }),
  phone('walk-01-needs-home', 7, '/', [tap('Start')], { serve: first, from: 'phone/1c-Walk' }),
  phone('walk-02-needs-item', 7, '/', [tap('Open it')], { serve: first, from: 'phone/walk-01-needs-home' }),
  phone('walk-03-needs-learned', 7, '/', [tap('Got it')], { serve: first, from: 'phone/walk-02-needs-item' }),
  phone('walk-04-tasks-add', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-03-needs-learned' }),
  phone('walk-05-tasks-sheet', 7, '/', [tap('Add a task'), type('What needs doing?', 'Send Rob my logo')], { serve: first, from: 'phone/walk-04-tasks-add' }),
  phone('walk-06-tasks-tick', 7, '/', [tap('Add task'), bottom], { serve: first, from: 'phone/walk-05-tasks-sheet' }),
  phone('walk-07-tasks-learned', 7, '/', [tick('Send Rob my logo'), bottom], { serve: first, from: 'phone/walk-06-tasks-tick' }),
  phone('walk-08-post-approve', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-07-tasks-learned' }),
  phone('1d-Coach', 7, '/', [], { serve: first, from: 'phone/walk-08-post-approve', sameAs: 'phone/walk-08-post-approve' }),
  phone('walk-09-post-approved', 7, '/', [tap('Approve')], { serve: first, from: 'phone/1d-Coach' }),
  phone('walk-10-post-change', 7, '/', [tap('Next post, 1 left')], { serve: first, from: 'phone/walk-09-post-approved' }),
  phone('walk-11-post-change-sheet', 7, '/', [tap('Ask for a change'), pick('The words')], { serve: first, from: 'phone/walk-10-post-change' }),
  phone('walk-12-post-learned', 7, '/', [tap('Send to Rob')], { serve: first, from: 'phone/walk-11-post-change-sheet' }),
  phone('walk-13-idea', 7, '/', [tap('Next step'), down(260)], { serve: first, from: 'phone/walk-12-post-learned' }),
  phone('walk-14-idea-sheet', 7, '/', [tap('Suggest an idea'), type('Your idea', 'A before and after'), down(192)], { serve: first, from: 'phone/walk-13-idea' }),
  phone('walk-15-idea-learned', 7, '/', [tap('Send to Rob'), down(192)], { serve: first, from: 'phone/walk-14-idea-sheet' }),
  phone('walk-16-money', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-15-idea-learned' }),
  phone('walk-17-files-learned', 7, '/', [tap('Files')], { serve: first, from: 'phone/walk-16-money' }),
  phone('walk-18-message', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-17-files-learned' }),
  phone('walk-19-message-sheet', 7, '/', [tap('Message Rob'), type('Your message', 'Hi Rob')], { serve: first, from: 'phone/walk-18-message' }),
  phone('walk-20-message-learned', 7, '/', [tap('Send')], { serve: first, from: 'phone/walk-19-message-sheet' }),
  phone('walk-21-all-set', 7, '/', [tap('Finish')], { serve: first, from: 'phone/walk-20-message-learned' }),
  phone('1e-AllSet', 7, '/', [], { serve: first, from: 'phone/walk-21-all-set', sameAs: 'phone/walk-21-all-set' }),
  phone('walk-skip-confirm', 7, '/', [down(254), tap('Skip the walkthrough')], { serve: first, from: 'phone/1c-Walk' }),

  /* On a computer (milestone 8). */
  computer('1a-Computer', 8, '/'),
  computer('state-pay', 8, '/', [tap('Pay $200')], { from: 'computer/1a-Computer' }),
  computer('state-menu-folded', 8, '/', [tap('Close the menu')]),
  computer('1b-ComputerPosts', 8, '/posts'),
  computer('state-review', 8, '/posts', [tap('Review 3 posts')], { from: 'computer/1b-ComputerPosts' }),
  computer('state-project', 8, '/project'),
  computer('state-money', 8, '/money'),
  computer('state-files', 8, '/files', [], { serve: logoFiles }),
  computer('2b-ComputerTwo', 8, '/', [], { account: 'sharon' }),
  computer('state-switcher', 8, '/', [tap('All businesses')], { account: 'sharon', from: 'computer/2b-ComputerTwo' }),
  computer('state-built-page', 8, TRUCKS, [], { account: 'sharon' }),
  computer('2a-ComputerFirst', 8, '/', [], { serve: first, wait: 'Show me around' }),
  computer('walk-1-needs', 8, '/', [tap('Show me around')], { serve: first, from: 'computer/2a-ComputerFirst' }),
  computer('walk-2-tasks', 8, '/', [tap('Open it'), tap('Got it'), tap('Next step'), down(2)], { serve: first, from: 'computer/walk-1-needs' }),
  computer('walk-3-sheet', 8, '/', [tap('Add a task'), type('What needs doing?', 'Send Rob my logo')], { serve: first, from: 'computer/walk-2-tasks' }),
  computer('walk-4-post', 8, '/', [tap('Add task'), tick('Send Rob my logo'), tap('Next step')], { serve: first, from: 'computer/walk-3-sheet' }),
];

/* The two reasons, and the parts that only moved because of one of the lines above them. */
const SENT = 'the server does not send it'; const STAYS = 'behavior that had to stay';
const POSTS_UP = 'when I put posts up is stored and not sent, so Latest from me starts with the approval I sent (docs/PORTAL-NEXT-DECISIONS.md, Left out of Latest from me)';
/* The pages the walkthrough stands on are the same pages, so a line about one of them names them here too. */
const ON_HOME = ['1c-Walk', 'walk-01', 'walk-03', 'walk-18', 'walk-20', 'walk-1-needs']; const ON_TASKS = ['walk-04', 'walk-06', 'walk-07', 'walk-2-tasks'];
const ON_POSTS = ['walk-13', 'walk-15']; const ON_POST = ['walk-08', '1d-Coach', 'walk-10', 'walk-4-post'];
const homeOf = [
  { screen: ['3a-Home', '1a-Computer', 'state-menu-folded', ...ON_HOME], part: '"I put 3 new posts up for you to look at."', kind: ['words', 'box'], why: SENT, note: POSTS_UP },
  { screen: 'state-menu-folded', part: /^button in "\d"$/, kind: 'words', why: STAYS, note: 'every icon button has a name: the drawing has none on the folded menu\'s You' },
  { screen: 'state-menu-folded', part: 'button "Message Rob"', kind: ['border', 'padding'], why: STAYS, note: 'the drawing leaves room for the words it hides, so its icon sits 4px off the middle; the button is the same size and its icon is centred' },
  { screen: '3g-CaughtUp', part: /I put 3 new posts up|You approved your business card/, kind: ['missing', 'extra', 'words', 'box'], why: SENT, note: `${POSTS_UP}; with nothing waiting it is their own yes, on the day they gave it` },
  { screen: '3g-CaughtUp', part: '"Dec 27"', kind: 'words', why: SENT, note: 'the day of that line' },
  { screen: '3g-CaughtUp', part: /^(button |icon in )?"(Your tasks|1 on your own list)/, kind: 'extra', why: STAYS, note: 'decision 20: with nothing waiting the card still leads to their own list' },
  { screen: '3g-CaughtUp', part: /You're all caught up|Project|Revisions|Step 3 of 6|Our call|Thu, 3:00 PM|Dec 31|Posts|going out|This week|Latest from me|See all|Dec 27/, kind: 'box', why: STAYS, note: 'lower by the row to their own list (decision 20); 3a measures the same cards in their places' },
  { screen: ['3c-Pay', 'state-pay'], part: 'in the note so I can match it.', kind: ['words', 'box'], why: SENT, note: 'the note says the business by its full name; a short name for it is not sent (it is said when the page has one)' },
  { screen: 'state-our-call', part: '"The Join button shows up 10 minutes before."', kind: 'extra', why: STAYS, note: 'decision 28: why there is no Join yet, on two lines at 390' },
  { screen: 'state-our-call', part: /"Our next call"|"Add to calendar"|"Need another time\? Message me"/, kind: 'box', why: STAYS, note: 'lower by that line' },
  { screen: ['3b-Needs', ...ON_TASKS], part: /^"(Then I print it|To finish your Services page)"$/, kind: 'missing', why: SENT, note: 'why it waits is not sent (decision 74)' },
  { screen: ['3b-Needs', ...ON_TASKS], part: /Payment 3 of 6 is due today|Approve your business card|Send me the photos|Your tasks|1 left|Your own list|Pick a photo|Due Wed, Dec 30|Tell the crew|Add a task/, kind: 'box', why: SENT, note: 'higher by the two lines that are not sent' },
  { screen: '3d-Approve', part: /^"Check the name and number/, kind: 'missing', why: SENT, note: 'what happens after a yes is not sent (decision 74)' },
  { screen: '3d-Approve', part: /after "Check the name and number|"Front"|"Back"/, kind: 'box', why: SENT, note: 'higher by that line' },
  { screen: 'state-latest-from-me', part: /I finished your logo files|I got your payment of \$100|I started your website|Nov 28|is delivered|for your OK|You approved your logo|Dec 11/, kind: ['missing', 'extra', 'words'], why: SENT, note: 'five lines are sent, newest first; files have no day of their own (a delivery is said by its project\'s name) and a Site Care payment is not among the updates, so older lines are the ones that differ' },
  { screen: 'state-latest-from-me', part: /I put 3 new posts up|Dec (15|18)/, kind: ['missing', 'words', 'box'], why: SENT, note: POSTS_UP },
  { screen: 'state-latest-from-me', part: '"What\'s new, from Rob."', kind: 'extra', why: STAYS, note: 'decision 155: whose news it is; someone who saw this page for five seconds asked who "me" is' },
  { screen: 'state-latest-from-me', part: /I got your payment|I started your website|Nov 28|Dec (22|27)/, kind: 'box', why: STAYS, note: 'lower by that line' },
  { screen: 'state-approve-change-sheet', part: '"This starts round 2 of 2.', kind: ['missing', 'extra'], why: STAYS, note: 'decision 157: the same line, and after it what a round is and that this one is the last included; he closed the sheet over it' },
  { screen: 'state-approve-change-sheet', part: /^box "Ask for a change"$|"Send changes"$/, kind: 'box', why: STAYS, note: 'taller, and lower, by those two lines' },
  { screen: 'state-latest-from-me', part: /You approved the home page design/, kind: ['words', 'box'], why: STAYS, note: 'an update says a thing by the name its ask gave it, "Approve your home page design" (feedWords)' },
];

/* THE DIFFERENCES THAT ARE ALLOWED, printed on every run. One line each:
 *   { screen: '4a' (or ['4a', '1b-ComputerPosts'], or '*'), part: 'words of the part' (or a pattern), kind: 'missing' (or a list, or left out
 *     for any), why: 'the server does not send it' or 'behavior that had to stay', note: 'which fact, or which behavior' }
 * Any other reason, or none, fails the run. A line nothing needed says so, and goes. What the server does not send is listed in the
 * header of scripts/portal-accounts.mjs (a post's title, an approval's why, a file's type and date, an idea's planned day).
 * A line is added by the milestone that built the screen and can say why: Home and what opens over it is homeOf, above; All businesses,
 * the pages Rob built and the forms builtOf; Posts postsOf; Project to Alerts pagesOf. */
const COUNTS = 'an open form always waits on them, so Thomas Trucking counts its questions too (SPEC section 3, needsOf): 2 there and 4 in all, where logic.js left the form out and said 1 and 3';
const TWO = ['6a-TwoBusinesses', '2b-ComputerTwo'];
const BUILT = ['6c-BuiltPage', 'state-built-form-open', 'state-built-page'];
const builtOf = [
  /* All businesses, the pages Rob built, forms and asks. */
  { screen: TWO, part: 'things need you.', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: TWO, part: 'more things', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: TWO, part: '1 thing for you', kind: ['words', 'box'], why: 'behavior that had to stay', note: `${COUNTS}; "2 things" is a letter longer, so its pill is wider` },
  { screen: BUILT, part: '1 thing needs you.', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: ['6b-Switch', '2b-ComputerTwo', 'state-switcher', 'state-built-page'], part: /^"1"$/, kind: 'words', why: 'behavior that had to stay', note: `${COUNTS}; the same count in the switcher and the side menu` },
  { screen: '3e-Questions', part: '5 of 12 answered', kind: ['words', 'box'], why: 'behavior that had to stay', note: 'the day it is due stays on the form (the map, Q14), beside the count, so the line is longer' },
  { screen: 'state-built-form-open', part: 'Open full screen', kind: 'extra', why: 'behavior that had to stay', note: 'the way to the full screen stays at the foot of an open form, beside Close (decision 52)' },
  { screen: 'state-built-form-open', part: 'Close', kind: 'box', why: 'behavior that had to stay', note: 'Close shares its row with Open full screen (decision 52)' },
  { screen: 'state-built-form-open', part: 'Skip any you are not sure of.', kind: 'words', why: 'behavior that had to stay', note: "Rob's own line on that form (logic.js, FORMS.truck.line), the same words on the row, the open form and the full screen; the picture wrote another" },
];
const postsOf = [
  /* Posts. A post has no title of its own, so its first words stand in for one; the row under them says them too. */
  { screen: ['4a', 'state-posts-month', '4d', '1b-ComputerPosts', ...ON_POSTS], part: /Before and after, same truck|Saturday slots are open|60 seconds on the black truck|Salt season is here/, kind: ['words', 'box'], why: 'the server does not send it', note: 'a post has no title: the first line of its caption is its name, cut where the row ends' },
  { screen: ['4a', 'state-posts-month', '1b-ComputerPosts', ...ON_POSTS], part: /^"(7|2|3 need your yes|3 approved)"$|^mark in "December 2026"$/, kind: ['words', 'box'], why: 'behavior that had to stay', note: 'the calendar counts the month it shows, as today; the picture counts every month' },
  { screen: ['4b', 'state-review', ...ON_POST], part: '"northsidedetailing"', kind: ['words', 'box'], why: 'the server does not send it', note: 'their Instagram name: the business name is there' },
  { screen: 'state-post-approved', part: /^"HASHTAGS"$|^"#winterwash #delaware"$|Copy/, kind: 'extra', why: 'behavior that had to stay', note: 'row J11 and decision 60: the hashtags are a second box with their own Copy' },
  { screen: '4e', part: 'box in "Your idea"', kind: ['border', 'ring'], why: 'behavior that had to stay', note: 'the sheet opens with the cursor in the box, as today, so the box is lit' },
  { screen: 'state-your-ideas', part: "Yes. It's in the plan for Sat, Jan 9.", kind: ['words', 'box'], why: 'the server does not send it', note: 'an idea has no planned day' },
  { screen: 'state-your-ideas', part: '"A video, Show my work"', kind: 'extra', why: 'behavior that had to stay', note: 'what an older idea was for stays said (row U1); the sheet does not ask any more' },
  { screen: 'state-your-ideas', part: /A video of the ceramic coat going on|Suggest an idea/, kind: 'box', why: 'behavior that had to stay', note: 'one line taller, and lower, by that line' },
];
const NOT_SENT = SENT;
const pagesOf = [
  /* Project. What happens next is the next stage's own line (stageNotes); the picture's sentence belongs to no field. It is one line shorter, so what follows sits 24px higher. */
  { screen: ['5a', 'state-project'], part: /^"I (make your round 1 changes|put the real pages together)/, kind: ['missing', 'extra'], why: NOT_SENT, note: "no field for what is next; the next stage's own line says it" },
  { screen: ['5a', 'state-project'], part: /^box "(Where we are|What happens next)"$/, kind: 'box', why: NOT_SENT, note: 'one line of words, not two' },
  { screen: '5a', part: /"(Your requests|Make the logo bigger|Your feedback, Dec 26|I need more info|I asked:|Bigger on phones only, or on computers too\?|Your answer|Send my answer|Make the tagline shorter|Done|What you get|3 of 6 done|Logo, full color|Logo, one color|Home page|Services page|Contact page|Launch|Your website|northsidedetailing\.example|Visit site|Request a change|Things you approved( 2)?|2)"$/, kind: 'box', why: NOT_SENT, note: 'the 24px above' },
  /* Money. Site Care's months are on a retainer project, which the invoices card leaves out, so the list is four rows, not five of seven. */
  { screen: ['5b', 'state-money', 'walk-16'], part: /"(Paid|Site Care, (December|November)|Dec 15|Nov 15|\$100|Payment 2 of 6|Show all 7)"$/, kind: 'missing', why: NOT_SENT, note: "Site Care's months; without them the list is under six rows, so nothing is behind Show all" },
  { screen: ['5b', 'state-money', 'walk-16'], part: /"(Business cards, 250|Oct 9|\$35)"$/, kind: 'extra', why: NOT_SENT, note: "the fifth place in the picture is behind Site Care's months" },
  { screen: ['5b', 'state-money', 'walk-16'], part: '$480 paid of $1,280. $800 left, due before launch.', kind: 'extra', why: STAYS, note: 'decision 36: the one place the whole amount is said' },
  { screen: ['5b', 'state-money', 'walk-16'], part: /^box "(Your payment plan|Paid)"$/, kind: 'box', why: NOT_SENT, note: 'the shorter line, and four rows for six' },
  { screen: ['5b', 'state-money', 'walk-16'], part: /"(Paid|Payment [12] of 6|Nov 28|Oct 28|\$200|Stickers, 50 pack|Oct 20|\$45|Every month|Site Care: \$100 a month|Renews on the 15th\. Cancel with 30 days notice\.)"$/, kind: 'box', why: NOT_SENT, note: "what follows the shorter line and the months that are not sent" },
  { screen: 'state-money', part: 'the page', kind: 'foot', why: NOT_SENT, note: 'the list ends before the window does' },
  /* Files. A deliverable has no date and no type, and the folders are 01 to 04, so there is no Social posts folder and its two files are in Brand kit. */
  { screen: ['5c', 'state-files', 'walk-17'], part: /"(Social post templates|Brand guide|Added Dec (22|18|11))"$/, kind: ['words', 'icon', 'box'], why: NOT_SENT, note: 'only a document has the day it was added: the logo is first, with its folder for a day, and the newest after it are documents, so the card holds other files than the picture' },
  { screen: ['5c', 'state-files', 'walk-17'], part: /"(Social posts( 2)?|2)"$/, kind: 'missing', why: NOT_SENT, note: 'no such folder' },
  { screen: ['5c', 'state-files', 'walk-17'], part: /^"5"$/, kind: 'words', why: NOT_SENT, note: 'Brand kit holds the two files of Social posts' },
  { screen: ['5c', 'state-files', 'walk-17'], part: 'Everything is yours. Keep a copy somewhere safe.', kind: 'extra', why: STAYS, note: 'line L4 of the decisions: the last line on Files, under both columns on a computer' },
  { screen: ['5c', 'state-files', 'walk-17'], part: /"(Brand kit|(Print files|Documents)( [23])?|[23]|Everything in one folder( Opens your Google Drive)?|Opens your Google Drive)"$/, kind: 'box', why: NOT_SENT, note: 'one folder fewer above' },
  { screen: 'state-files-folder-open', part: '"PNG and SVG"', kind: 'missing', why: NOT_SENT, note: 'a file is one link, with no type' },
  { screen: 'state-files-folder-open', part: '"Logo, full color"', kind: 'box', why: NOT_SENT, note: 'its name alone in the row, without that second line under it' },
  { screen: 'state-files-folder-open', part: /^"(Your blue|Your dark|Brand color)"$/, kind: ['missing', 'extra'], why: NOT_SENT, note: 'a brand color is a plain hex with no name' },
  { screen: 'state-files-folder-open', part: /"(Social post templates|Profile picture|Open)"$/, kind: 'extra', why: NOT_SENT, note: 'the two files of Social posts, in Brand kit' },
  { screen: 'state-files-folder-open', part: /"(Logo, one color|Open|Copy|#1D4ED8|#0B1020|Inter|Your font)"$/, kind: 'box', why: NOT_SENT, note: 'a row without its type, and the two more files' },
  /* You. */
  { screen: '5d', part: /"(Our call( Thu, Dec 31 at 3:00 PM)?|Thu, Dec 31 at 3:00 PM)"$/, kind: 'extra', why: STAYS, note: 'decisions 29 and 131: the call keeps a row on You, by its name' },
  { screen: '5d', part: /"(Alerts( Off)?|Off|Order more prints( Cards, stickers, vinyl)?|Cards, stickers, vinyl|Refer someone|Leave a review|Show me around again|Settings( Your code, this phone)?|Your code, this phone|Sign out)"$/, kind: 'box', why: STAYS, note: 'the rows under Our call' },
  { screen: '5d', part: 'box "Alerts"', kind: ['background', 'border', 'padding', 'radius'], why: STAYS, note: "the card is named by its first row, which is Our call: this compares the card with the row Alerts" },
  { screen: 'state-you-prints', part: '"$45 each"', kind: 'words', why: NOT_SENT, note: 'src/shared/pricing.js: a sticker pack is $40' },
  { screen: 'state-you-refer', part: 'visualizestudio.org/?ref=northside', kind: ['words', 'box'], why: NOT_SENT, note: 'the word is in the link only once a showcase is published' },
  { screen: 'state-you-review', part: /^button "[1-5] stars?"$/, kind: 'missing', why: STAYS, note: 'the five stars are real radios, one choice for a keyboard and a screen reader; drawn the same' },
];
/* Opening the app (milestone 6). */
const openOf = [
  { screen: ['2a-Morning', '2b-Afternoon', '2c-Evening'], part: /^(button|picture in) "Good (morning|afternoon|evening), Damian 5 things need you\."$|^icon in the cover$/, kind: ['missing', 'extra'], why: STAYS, note: "the welcome is the page's own first markup, there before any button could work: a tap, a key or a scroll anywhere skips it, and its mark is drawn in the page so it waits for no file; pixel for pixel the same" },
  { screen: ['2e-Loading', '2f-Failed'], part: /^picture in the top$|^"ND"$|^box in the top$/, kind: ['missing', 'extra', 'padding'], why: STAYS, note: 'before the portal answers the badge has their initials and color: a phone never keeps a link, and the logo is one' },
  { screen: ['2e-Loading', '2f-Failed'], part: /^(box )?"3"$/, kind: 'missing', why: STAYS, note: 'nor a count: how many posts wait is known when the portal answers' },
  { screen: '1b-Code', part: /^the page$|"(Set your code|Pick four digits you will remember\. This is how you get in\.|YOUR CODE|Your code|Next)"$/, kind: ['start', 'missing', 'extra'], why: STAYS, note: 'the code is a page of its own, with no app under it to cover: the same card, 18px lower as one piece, because the last line in the picture is about the demo; the box is lit, in white (decision 135), because the cursor is in it' },
];
/* The walkthrough (milestone 7). What it stands on is in the lines above; these are its own. */
const DRAWN = 'SPEC 9: a practice post is a neutral shape made from the tokens, so it is drawn on the page and no file is behind it; the same shape in the same place';
const tourOf = [
  { screen: ON_POST, part: /^(box|picture|icon) after "Practice"$/, kind: ['missing', 'extra', 'background'], why: STAYS, note: DRAWN },
  { screen: ['walk-06', 'walk-07'], part: /"(Send Rob my logo|Practice)"$/, kind: 'box', why: SENT, note: 'their practice task, on the page 3b shows: higher by the two lines that are not sent (decision 74)' },
  { screen: ['walk-09', 'walk-12'], part: /^(box|picture|icon) in the page$/, kind: ['missing', 'extra', 'background'], why: STAYS, note: DRAWN },
  { screen: ON_POST, part: /^(box )?"Practice"$/, kind: 'box', why: SENT, note: 'it follows the name, and their Instagram name is 7.5px shorter than the business name' },
  { screen: 'walk-09', part: 'button "Next post, 1 left"', kind: 'ring', why: STAYS, note: 'SPEC 9: the control the bar asks for gets a steady white ring, and here it is this button' },
  { screen: ['walk-03', 'walk-20'], part: /^(button )?"Pay \$200"$/, kind: ['background', 'border', 'color'], why: STAYS, note: 'SPEC 1: one filled button on a screen, and while the bar shows Next step that is the one' },
  { screen: ['4a', 'state-posts-month', '1b-ComputerPosts', ...ON_POSTS], part: '"2"', kind: 'color', why: STAYS, note: 'the count beside Ads as drawn is 3.61:1 on its ground, and a word needs 4.5:1; the one beside Posts is as drawn' },
  { screen: 'walk-15', part: /^(button )?"Review 3 posts"$/, kind: ['background', 'border', 'color'], why: STAYS, note: 'the same: Next step is the filled one' },
  { screen: 'walk-19', part: /^(button |icon in )?"(Text me|Email me)"$/, kind: 'missing', why: STAYS, note: 'a practice message has no way out of the app: a tap on either would open Messages or Mail for real' },
  { screen: 'walk-19', part: /"(Message Rob|Practice, this won't be sent\.|Send)"$/, kind: 'box', why: STAYS, note: 'the sheet is shorter by those two buttons' },
];
/* What four people taking it for the first time changed (docs/PORTAL-NEXT-DECISIONS.md, decisions 123 to 152): each is a word that stopped one of them. */
const TWICE = ['words', 'box'];
const firstTimeOf = [
  { screen: '3d', part: 'button "Open the artwork: Your business card, Front"', kind: 'extra', why: STAYS, note: 'decision 132: the picture opens full size with a tap' },
  { screen: ['4a', 'state-posts-month', '1b-ComputerPosts', ...ON_POSTS], part: '"Ready to post"', kind: TWICE, why: STAYS, note: 'decision 125: one of them thought I post them, so it says they do' },
  { screen: ['state-post-approved', 'walk-09'], part: "\"I'll remind you when it's time\"", kind: TWICE, why: STAYS, note: 'decision 125: who posts it is said first' },
  { screen: '4d', part: 'It lands in your photos.', kind: TWICE, why: STAYS, note: 'the browser that takes these pictures has no share sheet, so its file is a download and it says so; a phone says the words of the picture' },
  { screen: '4d', part: 'I made it. You said yes. It goes out Dec 28.', kind: TWICE, why: STAYS, note: 'decision 125: who posts it, and when it is today' },
  { screen: ['walk-05', 'walk-3-sheet'], part: 'I see the ones for me on my list.', kind: TWICE, why: STAYS, note: 'decisions 127 and 142: all four read "me" and "my" as themselves, one line under a choice called Me' },
  { screen: 'walk-07', part: "That's your own list. Pick Rob when you add one", kind: TWICE, why: STAYS, note: 'decisions 127 and 156: the way back to the list, by the row that leads to it; five of them looked for it' },
  { screen: 'walk-18', part: 'Tap the red button and write me anything.', kind: TWICE, why: STAYS, note: 'decision 127: Pay is red too, right behind it' },
  { screen: ['walk-21', '1e'], part: "That's everything. Two things you can do now, or later", kind: TWICE, why: STAYS, note: 'decisions 127 and 144: where You is' },
  { screen: '3e', part: '"It saves as you type."', kind: 'extra', why: STAYS, note: 'decision 146: both people in the second round stopped at Done for now, not knowing if it keeps their words' },
];
export const EXCEPT = [...homeOf, ...builtOf, ...postsOf, ...pagesOf, ...openOf, ...tourOf, ...firstTimeOf];
