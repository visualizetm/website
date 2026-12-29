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
 *             n pixels. The first one that is not there makes the screen "not built yet", with the name of what is missing.
 *   from      starts where another screen ended (its key), in the same page when it was just measured. A walk is one visit.
 *   account   damian or sharon (scripts/portal-accounts.mjs)
 *   serve     what scripts/portal-serve.mjs is asked for: tour false (they never saw the walkthrough), delay [[ms, /which/]],
 *             fail [[/which/, status]], signedOut, data(stores) to change the sample data before the page asks
 *   wait      words this screen has and what came before it lacks: until they are there it is "not built yet"
 *   hold      words of a screen that leaves by itself: measured the moment they are there, with motion on
 *   motion    with motion on (a skeleton is drawn plain without it); every other screen is opened with Reduce motion
 *   hour      the hour on the phone's own clock (the server's stays 5:30 PM)
 *   sameAs    the same page further down, or the same moment twice: what the other one already said is counted, not repeated
 *   demo      the design's own screen, not part of the app (SPEC.md 0)
 *
 * WHERE AN ADDRESS COMES FROM: SPEC.md names /posts, /posts/review, /posts/<id>, /posts/ideas and /needs; the app has /forms/<id>,
 * /project, /money, /files, /you and /b/<business> today. What opens over Home (an approval, a task, Our call, Latest from me) and
 * You's own screens have no address yet (docs/PORTAL-NEXT-DECISIONS.md 66), so they are reached by tapping, as a client would. */
import { ACCOUNTS } from './portal-accounts.mjs';

const tap = (name) => ({ role: 'button|link|menuitem|menuitemradio|tab', name }); const tick = (name) => ({ role: 'checkbox', name }); const pick = (name) => ({ role: 'radio|button|menuitemradio', name });
const type = (label, text) => ({ type: label, text }); const down = (n) => ({ scroll: n }); const bottom = { scroll: 'end' };
const screen = (folder, width) => (id, milestone, at, taps = [], more = {}) => ({ id, key: `${folder}/${id}`, pic: `${folder}/${id}.png`, width, account: 'damian', at, taps, milestone, ...more });
const phone = screen('phone', 390); const computer = screen('computer', 1440);
const { damian, sharon } = ACCOUNTS; const P4 = `/posts/${damian.lead.slice(0, 2)}${(0xa4).toString(16).padStart(22, '0')}`; const TRUCKS = `/b/${sharon.linked}`;
const first = { tour: false }; const READ = /^\/api\/portal(\?(?!view=)|$)/;

/* Nothing waiting: paid, sent, approved and done, in the shapes the routes write. */
const at = '2026-12-28T16:00:00.000Z';
const nothingWaiting = (stores) => {
  for (const p of stores.projects) if (p.leadId === damian.lead) for (const v of p.invoices) if (v.dueAt.slice(0, 10) <= '2026-12-28' && v.status !== 'paid') Object.assign(v, { status: 'paid', paidAt: at });
  for (const f of stores.forms) if (f.leadId === damian.lead && f.mode === 'collect') f.status = 'answered'; for (const r of stores.form_responses) if (r.leadId === damian.lead && r.draft) Object.assign(r, { draft: false, submittedAt: at });
  for (const p of stores.posts) if (p.leadId === damian.lead && p.status === 'review') Object.assign(p, { status: 'approved', approvedAt: at, decidedAt: at });
  for (const l of stores.call_leads) if (l._id === damian.lead) { l.portal.lastPaidSeenAt = at; for (const a of l.portal.approvals) if (a.status === 'pending') Object.assign(a, { status: 'approved', respondedAt: at }); for (const c of l.checklists) if (c.id === 'photos') for (const t of c.items) Object.assign(t, { done: true, doneAt: at }); }
};
const noCode = (stores) => { for (const l of stores.call_leads) if (l._id === damian.lead) delete l.portal.code; };
/* The payment lands while they are in the app: it reads as paid from the moment they tick their own task, which is what makes the app read the door again. */
const paidLater = (stores) => {
  const went = () => stores.call_leads.some(l => l._id === damian.lead && l.checklists.some(c => c.items.some(t => t.id === 'm1' && t.done)));
  for (const p of stores.projects) if (p.leadId === damian.lead) for (const v of p.invoices) if (v.label === 'Payment 3 of 6') { const was = v.status; Object.defineProperties(v, { status: { enumerable: true, get: () => (went() ? 'paid' : was) }, paidAt: { enumerable: true, get: () => (went() ? at : '') } }); }
};

export const SCREENS = [
  /* Home and what opens over it (milestone 4). */
  phone('3a-Home', 4, '/'),
  phone('3c-Pay', 4, '/', [tap('Pay $200')], { from: 'phone/3a-Home' }),
  phone('3a-Home-scrolled', 4, '/', [bottom], { sameAs: 'phone/3a-Home' }),
  phone('state-latest-from-me', 4, '/', [tap('See all')]),
  phone('state-our-call', 4, '/', [tap('Our call')]),
  phone('state-one-card-failed', 4, '/', [bottom], { serve: { fail: [[/^\/api\/(portal|planner).*(feed|updates|news)/, 500]] }, wait: "This part didn't load" }), // which read Latest from me has is milestone 4's
  phone('3b-Needs', 4, '/needs'),
  phone('3d-Approve', 4, '/needs', [tap('Approve your business card')], { from: 'phone/3b-Needs' }),
  phone('state-approve-change-sheet', 4, '/needs', [tap('Ask for a change')], { from: 'phone/3d-Approve' }),
  phone('state-approve-confirm', 4, '/needs', [tap('Approve your business card'), tap('Approve')]),
  phone('3e-Questions', 4, `/forms/${damian.form}`),
  phone('3e-Questions-scrolled', 4, `/forms/${damian.form}`, [bottom], { from: 'phone/3e-Questions', sameAs: 'phone/3e-Questions' }),
  phone('3f-Finished', 4, '/', [tap('Pay $200'), tap('Pay with card or Apple Pay'), tap('Close'), tap('4 more things'), tick('Pick a photo for the About page'), tap('Back')], { serve: { data: paidLater } }), // the card's page opens in its own tab; the read that says it landed opens Done (decision 65)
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
  phone('state-posts-views-sheet', 3, '/posts', [tap('Other views')], { from: 'phone/4a-Posts' }),
  phone('4a-Posts-scrolled', 3, '/posts', [bottom], { sameAs: 'phone/4a-Posts' }),
  phone('state-posts-month-scrolled', 3, '/posts', [tap('Other views'), pick('Month'), bottom]),
  phone('4e-Idea', 3, '/posts', [tap('Suggest an idea')]),
  phone('state-your-ideas', 3, '/posts/ideas'),
  phone('4b-Review', 3, '/posts/review'),
  phone('4c-Change', 3, '/posts/review', [tap('Ask for a change')], { from: 'phone/4b-Review' }),
  phone('state-post-sent-back', 3, '/posts/review', [pick('The words'), tap('Send to Rob')], { from: 'phone/4c-Change' }),
  phone('state-post-approved', 3, '/posts/review', [tap('Approve')]),
  phone('4d-PostPage', 3, P4),

  /* The other pages (milestone 5). */
  phone('5a-Project', 5, '/project'),
  phone('5a-Project-scrolled', 5, '/project', [bottom], { from: 'phone/5a-Project', sameAs: 'phone/5a-Project' }),
  phone('5b-Money', 5, '/money'),
  phone('5b-Money-scrolled', 5, '/money', [bottom], { from: 'phone/5b-Money', sameAs: 'phone/5b-Money' }),
  phone('5c-Files', 5, '/files'),
  phone('state-files-folder-open', 5, '/files', [tap('Brand kit'), down(27)], { from: 'phone/5c-Files' }),
  phone('5d-You', 5, '/you'),
  phone('state-you-prints', 5, '/you', [tap('Order more prints')], { from: 'phone/5d-You' }),
  phone('state-you-refer', 5, '/you', [tap('Refer someone')]),
  phone('state-you-review', 5, '/you', [tap('Leave a review')]),
  phone('state-you-settings', 5, '/you', [tap('Settings')]),
  phone('5e-Alerts', 5, '/you', [tap('Alerts'), { role: 'switch', name: 'Pings on this phone' }]), // drawn with this phone's pings on: the test browser has no push, so milestone 5 gives it one here

  /* Opening the app (milestone 6). */
  phone('1b-Code', 6, `/c/${damian.token}`, [], { serve: { signedOut: true, data: noCode } }),
  phone('2a-Morning', 6, '/', [], { hour: 9, hold: 'Good morning' }),
  phone('2b-Afternoon', 6, '/', [], { hour: 14, hold: 'Good afternoon' }),
  phone('2c-Evening', 6, '/', [], { hour: 18, hold: 'Good evening' }),
  phone('2d-RealSpeed', 6, '/', [], { demo: "the demo's own controls" }),
  phone('2e-Loading', 6, '/', [], { serve: { delay: [[12000, READ]] }, wait: 'Still loading', motion: true }),
  phone('2f-Failed', 6, '/', [], { serve: { fail: [[READ, 500]] }, wait: "I couldn't load this page" }),

  /* The walkthrough, one visit from the first open to the end (milestone 7). */
  phone('1a-Main', 7, '/', [], { serve: first, wait: 'Show me around' }),
  phone('1c-Walk', 7, '/', [tap("I'll look around first")], { serve: first, from: 'phone/1a-Main' }),
  phone('walk-01-needs-home', 7, '/', [tap('Start')], { serve: first, from: 'phone/1c-Walk' }),
  phone('walk-02-needs-item', 7, '/', [tap('Open it')], { serve: first, from: 'phone/walk-01-needs-home' }),
  phone('walk-03-needs-learned', 7, '/', [tap('Got it')], { serve: first, from: 'phone/walk-02-needs-item' }),
  phone('walk-04-tasks-add', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-03-needs-learned' }),
  phone('walk-05-tasks-sheet', 7, '/', [tap('Add a task'), type('What needs doing?', 'Send Rob my logo')], { serve: first, from: 'phone/walk-04-tasks-add' }),
  phone('walk-06-tasks-tick', 7, '/', [tap('Add task')], { serve: first, from: 'phone/walk-05-tasks-sheet' }),
  phone('walk-07-tasks-learned', 7, '/', [tick('Send Rob my logo')], { serve: first, from: 'phone/walk-06-tasks-tick' }),
  phone('walk-08-post-approve', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-07-tasks-learned' }),
  phone('1d-Coach', 7, '/', [], { serve: first, from: 'phone/walk-08-post-approve', sameAs: 'phone/walk-08-post-approve' }),
  phone('walk-09-post-approved', 7, '/', [tap('Approve')], { serve: first, from: 'phone/1d-Coach' }),
  phone('walk-10-post-change', 7, '/', [tap('Next post, 1 left')], { serve: first, from: 'phone/walk-09-post-approved' }),
  phone('walk-11-post-change-sheet', 7, '/', [tap('Ask for a change'), pick('The words')], { serve: first, from: 'phone/walk-10-post-change' }),
  phone('walk-12-post-learned', 7, '/', [tap('Send to Rob')], { serve: first, from: 'phone/walk-11-post-change-sheet' }),
  phone('walk-13-idea', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-12-post-learned' }),
  phone('walk-14-idea-sheet', 7, '/', [tap('Suggest an idea'), type('Your idea', 'A before and after'), down(190)], { serve: first, from: 'phone/walk-13-idea' }),
  phone('walk-15-idea-learned', 7, '/', [tap('Send to Rob'), down(192)], { serve: first, from: 'phone/walk-14-idea-sheet' }),
  phone('walk-16-money', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-15-idea-learned' }),
  phone('walk-17-files-learned', 7, '/', [tap('Files')], { serve: first, from: 'phone/walk-16-money' }),
  phone('walk-18-message', 7, '/', [tap('Next step')], { serve: first, from: 'phone/walk-17-files-learned' }),
  phone('walk-19-message-sheet', 7, '/', [tap('Message Rob'), type('Your message', 'Hi Rob')], { serve: first, from: 'phone/walk-18-message' }),
  phone('walk-20-message-learned', 7, '/', [tap('Send')], { serve: first, from: 'phone/walk-19-message-sheet' }),
  phone('walk-21-all-set', 7, '/', [tap('Finish')], { serve: first, from: 'phone/walk-20-message-learned' }),
  phone('1e-AllSet', 7, '/', [], { serve: first, from: 'phone/walk-21-all-set', sameAs: 'phone/walk-21-all-set' }),
  phone('walk-skip-confirm', 7, '/', [down(252), tap('Skip the walkthrough')], { serve: first, from: 'phone/1c-Walk' }),

  /* On a computer (milestone 8). */
  computer('1a-Computer', 8, '/'),
  computer('state-pay', 8, '/', [tap('Pay $200')], { from: 'computer/1a-Computer' }),
  computer('state-menu-folded', 8, '/', [tap('Close the menu')]),
  computer('1b-ComputerPosts', 8, '/posts'),
  computer('state-review', 8, '/posts', [tap('Review 3 posts')], { from: 'computer/1b-ComputerPosts' }),
  computer('state-project', 8, '/project'),
  computer('state-money', 8, '/money'),
  computer('state-files', 8, '/files'),
  computer('2b-ComputerTwo', 8, '/', [], { account: 'sharon' }),
  computer('state-switcher', 8, '/', [tap('All businesses')], { account: 'sharon', from: 'computer/2b-ComputerTwo' }),
  computer('state-built-page', 8, TRUCKS, [], { account: 'sharon' }),
  computer('2a-ComputerFirst', 8, '/', [], { serve: first, wait: 'Show me around' }),
  computer('walk-1-needs', 8, '/', [tap('Show me around')], { serve: first, from: 'computer/2a-ComputerFirst' }),
  computer('walk-2-tasks', 8, '/', [tap('Open it'), tap('Got it'), tap('Next step')], { serve: first, from: 'computer/walk-1-needs' }),
  computer('walk-3-sheet', 8, '/', [tap('Add a task'), type('What needs doing?', 'Send Rob my logo')], { serve: first, from: 'computer/walk-2-tasks' }),
  computer('walk-4-post', 8, '/', [tap('Add task'), tick('Send Rob my logo'), tap('Next step')], { serve: first, from: 'computer/walk-3-sheet' }),
];

/* The two reasons, and the parts that only moved because of one of the lines above them. */
const SENT = 'the server does not send it'; const STAYS = 'behavior that had to stay';
const POSTS_UP = 'when I put posts up is stored and not sent, so Latest from me starts with the approval I sent (docs/PORTAL-NEXT-DECISIONS.md, Left out of Latest from me)';
const homeOf = [
  { screen: ['3a-Home', '1a-Computer'], part: '"I put 3 new posts up for you to look at."', kind: ['words', 'box'], why: SENT, note: POSTS_UP },
  { screen: '3g-CaughtUp', part: /I put 3 new posts up|You approved your business card/, kind: ['missing', 'extra', 'words', 'box'], why: SENT, note: `${POSTS_UP}; with nothing waiting it is their own yes, on the day they gave it` },
  { screen: '3g-CaughtUp', part: '"Dec 27"', kind: 'words', why: SENT, note: 'the day of that line' },
  { screen: '3g-CaughtUp', part: /^(button |icon in )?"(Your tasks|1 left)/, kind: 'extra', why: STAYS, note: 'decision 20: with nothing waiting the card still leads to their own list' },
  { screen: '3g-CaughtUp', part: /You're all caught up|Project|Revisions|Step 3 of 6|Our call|Thu, 3:00 PM|Dec 31|Posts|going out|This week|Latest from me|See all|Dec 27/, kind: 'box', why: STAYS, note: 'lower by the row to their own list (decision 20); 3a measures the same cards in their places' },
  { screen: ['3c-Pay', 'state-pay'], part: 'in the note so I can match it.', kind: ['words', 'box'], why: SENT, note: 'the note says the business by its full name; a short name for it is not sent (it is said when the page has one)' },
  { screen: 'state-our-call', part: '"Join opens 10 minutes before."', kind: 'extra', why: STAYS, note: 'decision 28: why there is no Join yet' },
  { screen: 'state-our-call', part: /"Our next call"|"Add to calendar"|"Need another time\? Message me"/, kind: 'box', why: STAYS, note: 'lower by that line' },
  { screen: '3b-Needs', part: /"Then I print it"|"To finish your Services page"/, kind: 'missing', why: SENT, note: 'why it waits is not sent (decision 74)' },
  { screen: '3b-Needs', part: /Payment 3 of 6 is due today|Approve your business card|Send me the photos|Your tasks|1 left|Your own list|Pick a photo|Due Wed, Dec 30|Tell the crew|Add a task/, kind: 'box', why: SENT, note: 'higher by the two lines that are not sent' },
  { screen: '3d-Approve', part: /^"Check the name and number/, kind: 'missing', why: SENT, note: 'what happens after a yes is not sent (decision 74)' },
  { screen: '3d-Approve', part: /after "Check the name and number|"Front"|"Back"/, kind: 'box', why: SENT, note: 'higher by that line' },
  { screen: 'state-latest-from-me', part: /I finished your logo files|I got your payment of \$100|I started your website|Nov 28|is delivered|for your OK|You approved your logo|Dec 11/, kind: ['missing', 'extra'], why: SENT, note: 'five lines are sent, newest first; files have no day of their own, so older lines are the ones left out' },
  { screen: 'state-latest-from-me', part: /I put 3 new posts up|You approved the home page design|Dec (15|18)/, kind: ['words', 'box'], why: SENT, note: POSTS_UP },
];

/* THE DIFFERENCES THAT ARE ALLOWED, printed on every run. One line each:
 *   { screen: '4a' (or ['4a', '1b-ComputerPosts'], or '*'), part: 'words of the part' (or a pattern), kind: 'missing' (or a list, or left out
 *     for any), why: 'the server does not send it' or 'behavior that had to stay', note: 'which fact, or which behavior' }
 * Any other reason, or none, fails the run. A line nothing needed says so, and goes. What the server does not send is listed in the
 * header of scripts/portal-accounts.mjs (a post's title, an approval's why, a file's type and date, an idea's planned day).
 * A line is added by the milestone that built the screen and can say why: Home and what opens over it is homeOf, above. */
const COUNTS = 'an open form always waits on them, so Thomas Trucking counts its questions too (SPEC section 3, needsOf): 2 there and 4 in all, where logic.js left the form out and said 1 and 3';
const TWO = ['6a-TwoBusinesses', '2b-ComputerTwo'];
const BUILT = ['6c-BuiltPage', 'state-built-form-open', 'state-built-page'];
export const EXCEPT = [
  ...homeOf,
  /* All businesses, the pages Rob built, forms and asks. */
  { screen: TWO, part: 'things need you.', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: TWO, part: 'more things', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: TWO, part: '1 thing for you', kind: ['words', 'box'], why: 'behavior that had to stay', note: `${COUNTS}; "2 things" is a letter longer, so its pill is wider` },
  { screen: BUILT, part: '1 thing needs you.', kind: 'words', why: 'behavior that had to stay', note: COUNTS },
  { screen: ['6b-Switch', '2b-ComputerTwo', 'state-built-page'], part: /^"1"$/, kind: 'words', why: 'behavior that had to stay', note: `${COUNTS}; the same count in the switcher and the side menu` },
  { screen: '3e-Questions', part: '5 of 12 answered', kind: ['words', 'box'], why: 'behavior that had to stay', note: 'the day it is due stays on the form (the map, Q14), beside the count, so the line is longer' },
  { screen: 'state-built-form-open', part: 'Open full screen', kind: 'extra', why: 'behavior that had to stay', note: 'the way to the full screen stays at the foot of an open form, beside Close (decision 52)' },
  { screen: 'state-built-form-open', part: 'Close', kind: 'box', why: 'behavior that had to stay', note: 'Close shares its row with Open full screen (decision 52)' },
  { screen: 'state-built-form-open', part: 'Skip any you are not sure of.', kind: 'words', why: 'behavior that had to stay', note: "Rob's own line on that form (logic.js, FORMS.truck.line), the same words on the row, the open form and the full screen; the picture wrote another" },
];
