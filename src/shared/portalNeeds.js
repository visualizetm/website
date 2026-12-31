/* What needs them (portal next, docs/portal-approved/SPEC.md sections 3 and 4): one list, one order and one set of words, for
 * every Home, All businesses included, and for the server that counts. Mirrored byte for byte in api/_lib/portalNeeds.js (a
 * serverless function cannot import src/); scripts/portal-app-test.mjs asserts it and holds every sentence below.
 *
 * Pure: no imports and no clock. Today is handed in as a New York day key ('YYYY-MM-DD'), so the server and the phone agree.
 *
 * One item is { kind, due, pastDue, sentAt, ...facts }:
 *   kind     'pay', 'form', 'ask', 'posts', 'putup', 'approval', 'task' or 'review'
 *   due      a New York day key, or ''. A stamp with a time is read as the day it falls on in New York, so 10 PM is still today
 *   pastDue  that day is behind them
 *   sentAt   the ISO stamp it was sent, or '' when nobody stamped it (no task has one)
 * The facts needWords() reads. One that is not known is left out of the words, never guessed:
 *   label    Rob's own words for it: an invoice's label, a form's title, an ask's question, an approval's label, a task's text
 *   pay      amountText "$200"; n and of on a payment plan
 *   form     answered, total, estimateMin
 *   posts    count
 *   putup    count: approved posts whose day is today, for them to put up
 *   why      an approval's or a task's reason, when there is one
 *   review   site (their site is live) or delivered (their project is done) */

const str = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const count = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
const cap = (t) => t.replace(/^[a-z](?=[a-z\s])/, c => c.toUpperCase()); // "iPhone" keeps its small i
const join = (...parts) => parts.filter(Boolean).join(' · ');

/* ── Days. A key is read at noon and in UTC, so no zone and no clock change ever moves it; the names are always English. ── */
const DAY_MS = 864e5;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const keyOf = (t) => new Date(t).toISOString().slice(0, 10);
const noonOf = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d, 12); };
/** The day a moment falls on in New York, 'YYYY-MM-DD', on a server in UTC and on a phone anywhere. */
export function newYorkDay(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day}`;
}
/** The day of a value: a day key as it is, a stamp by its day in New York, '' when it is not a real day (February 31 is not). */
function dayOf(v) {
  const s = String(v || '').trim();
  const m = /^\d{4}-\d{2}-\d{2}/.exec(s);
  if (!m || keyOf(noonOf(m[0])) !== m[0]) return '';
  const at = /^T.+(Z|[+-]\d{2}:?\d{2})$/i.test(s.slice(10)) ? Date.parse(s) : NaN;
  return Number.isFinite(at) ? newYorkDay(at) : m[0];
}
/** "Sun, Dec 20". */
const fullDay = (key) => { const d = new Date(noonOf(key)); return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
/** "today", "tomorrow", "Wed" inside the week, then "Wed, Jan 13", because a weekday alone would mean two days. */
function dayWord(key, today) {
  const n = today ? Math.round((noonOf(key) - noonOf(today)) / DAY_MS) : NaN;
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n > 1 && n < 7 ? fullDay(key).slice(0, 3) : fullDay(key);
}
/** The week that holds a day, Monday to Sunday: { fromKey, toKey }, or null. */
export function weekOf(todayKey) {
  const key = dayOf(todayKey);
  if (!key) return null;
  const monday = noonOf(key) - ((new Date(noonOf(key)).getUTCDay() + 6) % 7) * DAY_MS;
  return { fromKey: keyOf(monday), toKey: keyOf(monday + 6 * DAY_MS) };
}

/* ── The one order ── */
const UNKNOWN = Number.MAX_SAFE_INTEGER; // a stamp nobody made comes after every stamp there is
const sentMs = (v) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : UNKNOWN; };
const groupOf = (it) => (it.kind === 'review' ? 4 : it.pastDue ? 0 : dayOf(it.due) ? 1 : it.kind === 'posts' || it.kind === 'approval' ? 2 : 3);
/** Everything waiting on them, most urgent first: past due (the oldest due first), then whatever has a day (the soonest first),
 *  then posts and approvals, then the rest, and the review ask always last, even when it carries a day. Ties go by when each was
 *  sent, an unknown time last, then the order given. A new list: the one handed in is left alone. */
export function orderNeeds(items) {
  return (Array.isArray(items) ? items : []).filter(Boolean)
    .map((it, i) => { const group = groupOf(it); return { it, i, group, due: group < 2 ? dayOf(it.due) || '9999' : '', sent: sentMs(it.sentAt) }; })
    .sort((a, b) => a.group - b.group || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || a.sent - b.sent || a.i - b.i)
    .map(r => r.it);
}

/* ── Rob's labels inside a sentence ──
 * "Business card" is "your business card", and "SS Guns", "LLC" and "Legacy Therapy" stay as he typed them. A capital is only
 * lowered on an everyday word from this list, and only when no name stands in the same run of capitals ("Home Depot sign"), so a
 * word nobody listed keeps its capital: a stray capital reads better than a client's name without one. */
const EVERYDAY = new Set((`a about access account ad ads agreement all alternate an and answers app appointment apron artwork at back badge bag balance banner
  banners black blog blue booking bottle box branded branding brand brief brochure brochures build bumper business by calendar campaign car card
  cards caption captions change changes chat check checklist client clients clothing color colors colour colours company concept concepts contact content contract copy
  cover coupon cup customer customers dark deck decal decals delivery deposit design designs details direction domain door draft drafts
  driver drivers email envelope event extra facebook favicon fee feedback few file files final first five flyer flyers follow font fonts footer for form
  forms four from front full gallery gift graphic graphics guide guidelines half hanger hangers hat hats header hero hiring home homepage hoodie
  hoodies hosting hours icon icons idea ideas image images in info information inside intake invoice invoices job kickoff kids kit label labels
  landing last launch layout letterhead light link links list location locations logo logos magnet magnets main map media men menu menus mini merch mockup mockups
  monthly names needed new newsletter next notes number numbers of on onboarding one online opening option or order orders our outside owner packaging page pages
  palette paperwork patient patients payment payments phone photo photos picture pictures plan plans popup post postcard postcards poster
  posters price prices pricing print printed product products profile project promo quick proof proposal question questionnaire questions
  quote quotes receipt red redesign reel reels referral remaining renewal request requests retainer review reviews revised round rounds rush sale
  sales schedule second service services set setup sheet shirt shirts shop side sign signage signature signs simple site sketch slide slides
  social spring staff sticker stickers store stories story summer survey swag t-shirt t-shirts tagline tap team template templates
  testimonial testimonials text thank the their theme these third this three ticket tickets to trailer trailers truck trucks two uniform
  uniforms unit up update updated updates van vehicle vehicles version video videos vinyl wall web website websites weekly welcome what white who why
  window windows winter with women wrap wraps yard your`).split(/\s+/));
const bare = (w) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
const everyday = (w) => EVERYDAY.has(w.toLowerCase().replace(/['\u2019]s$/, ''));
const PLAIN_PAGE = /^(home|landing|front|main|web|new|first|second|last|sales|one|two|three|four|five|extra)$/i;
/** Rob's words with the everyday capitals lowered: "Business Card" is "business card", "LLC Paperwork" is "LLC paperwork". A label
 *  typed all in capitals loses them the same way, "NFC CARD" is "NFC card". */
function lowered(text) {
  const words = text.split(' ');
  const cores = words.map(bare);
  const out = words.slice();
  if (!/[a-z]/.test(text)) return words.map((w, i) => (cores[i].length > 1 && everyday(cores[i]) ? w.toLowerCase() : w)).join(' ');
  for (let i = 0; i < words.length; i += 1) {
    if (!/^[A-Z]/.test(cores[i])) continue;
    let end = i;
    while (end + 1 < words.length && /^[A-Z]/.test(cores[end + 1]) && !/[,:;.)]$/.test(words[end])) end += 1;
    const run = cores.slice(i, end + 1);
    if (run.every(w => everyday(w) || /^[A-Z0-9]+$/.test(w))) {
      for (let k = i; k <= end; k += 1) {
        const pageName = /^pages?$/i.test(cores[k + 1] || '') && !PLAIN_PAGE.test(cores[k]); // "the Services page" is a page's name
        if (/^[A-Z][a-z]/.test(cores[k]) && !pageName) out[k] = words[k].replace(/[A-Z]/, c => c.toLowerCase());
      }
    }
    i = end;
  }
  return out.join(' ');
}
const tidy = (v) => str(v).replace(/[\s.:;,!]+$/, '');
/* "Damian's card" is his by name, so it never takes "your"; "Driver's license" is not a name. */
const NAMED = /^(\S+)['\u2019]s\s/i;
const named = (t) => { const m = NAMED.exec(t); return !!m && /^[^a-z]/.test(m[1]) && !everyday(m[1]); };

const THING = '(your|the|this|these|those|a|an|my|our)';
const FOLLOWS = `(me|us|${THING}|that|it|how|what|which|who|where|when|if|any|some|all|(up|out|over|through|at|in)\\s(for\\s)?${THING})`; // "Sign up for the list", never "Sign up form"
const ORDERS = /^(tell|send|pick|choose|give|describe|upload|write|confirm|let|approve|answer|fill|add|share|explain|bring|let['\u2019]s)\s/i;
const MAYBE_ORDERS = new RegExp(`^(ask|book|build|call|change|check|design|email|finish|fix|get|go|help|keep|leave|list|look|make|name|order|pay|plan|post|print|put|rate|read|reply|review|see|set|show|sign|start|take|test|text|try|turn|update|use|view)\\s${FOLLOWS}\\b`, 'i');
const OPEN_QUESTION = /^(what|how|who|why|where|when|which)\s+(do|does|did|is|are|was|were|can|could|should|would|will|have|has)\b/i;
/** Whether the words already say what to do or ask it outright ("Tell me about the trucks", "Pay the setup fee", "What do you
 *  haul?"), so they stand alone as they are. */
const speaks = (t) => ORDERS.test(t) || MAYBE_ORDERS.test(t) || OPEN_QUESTION.test(t) || /\?$/.test(t);
const SUBJECT = /^(what|how|who|why|where|when|which|about)\b/i;
const CLAUSE = /^(for|from|if|i|we|you|it|here|there)\b/i;
const NUMBERED = /^(version|option|draft|round|concept|direction|idea|page|proof)\s+#?(\d+|[A-Z]|one|two|three|four)\b/i;
const lowFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);

/** A thing Rob made or billed, as it reads after "Approve" or "Pay for": "your business card", "the homepage", "option B",
 *  "the front of the card", "Damian's card". */
function theirs(t) {
  const owned = /^your\s+(.+)$/i.exec(t);
  if (owned) return `your ${lowered(owned[1])}`;
  const told = /^(the|an?|this|these|those|my|our|both|all|every|each)\s+(.+)$/i.exec(t);
  if (told) return `${told[1].toLowerCase()} ${lowered(told[2])}`;
  if ((SUBJECT.test(t) || CLAUSE.test(t)) && !/^about\s+(us|page)\b/i.test(t)) return `"${t}"`;
  if (NUMBERED.test(t) || named(t)) return lowered(t);
  if (/^\S+(\s\S+)?\s+of\s/i.test(t)) return `the ${lowered(t)}`;
  return `your ${lowered(t)}`;
}

/* ── A form's title inside a sentence ──
 * Most titles read after "your": "Business questions" is "Finish your business questions". The ones that do not take the first of
 * these that fits, and what is left is quoted, because a name in quotes is good English whatever it says:
 *   it already tells or asks          Tell me about the trucks         as it is
 *   it opens with Questions           Questions about your brand       Answer my questions about your brand
 *   it opens with a subject           What drivers say, About you      Answer the questions about what drivers say
 *   it names things they send         Photos and files needed          Send me your photos and files
 *   its noun is a form's own          Brand intake, Print order        Start your brand intake
 *   it is one of their things         Your brand                       Answer the questions about your brand
 *   anything else                     Services page                    Start "Services page" */
const heads = (nouns) => new RegExp(`\\b(${nouns})($|\\s+(for|about|on|from|before|of|to|in|with|and)\\b)`, 'i');
const THEY_SEND = heads('files?|photos?|pictures?|images?|videos?|logos?|testimonials?|reviews|quotes|feedback|documents?|paperwork|receipts?|content|hours|numbers|links|logins?|ideas');
const FORM_NOUN = heads('questions?|questionnaire|intake|requests?|orders?|forms?|details|info|information|survey|checklist|brief|application|answers|changes|signup|onboarding');
function formTitle(label, going) {
  const go = going ? 'Finish' : 'Start';
  const typed = tidy(label);
  const need = /^(?:i\s+)?need\s+(?=(your|the|some|a few)\s)(.+)$/i.exec(typed); // "Need your logo"
  const t = need && THEY_SEND.test(need[2]) ? need[2] : typed;
  if (!t || /^untitled form$/i.test(t)) return `${go} your form`;
  if (speaks(t)) return cap(t);
  const led = /^(your|the|my|our|a few|some|an?)\s+(.+)$/i.exec(t);
  const lead = led ? led[1].toLowerCase() : '';
  const wanted = /^(?!things?\b|stuff\b|what\b|everything\b)(.+?)\s+(needed|i need)(\s+from you)?(\s+(by|before|for)\s.+)?$/i.exec(led ? led[2] : t);
  const thing = wanted ? `${wanted[1]}${wanted[4] || ''}` : led ? led[2] : t;
  const said = lowered(thing);
  if (/^questions?\b/i.test(thing)) return `${going ? 'Finish' : 'Answer'} my ${said}`;
  if (SUBJECT.test(t) && !/^about\s+(us|page)\b/i.test(t)) return `${going ? 'Finish' : 'Answer'} the questions about ${lowFirst(lowered(t)).replace(/^about\s+/, '')}`;
  if (CLAUSE.test(t) || /^need\b/i.test(t)) return `${go} "${t}"`;
  const own = /^(the|my|our)$/.test(lead) ? `${lead} ` : '';
  const twice = /\byour\b/i.test(thing) || named(thing); // "your photos of your work" says it twice, and so does "your Zoe's photos"
  if (wanted || THEY_SEND.test(thing)) return `Send me ${own || (twice ? '' : 'your ')}${said}`;
  if (FORM_NOUN.test(thing)) return `${go} ${own || (named(thing) ? '' : twice ? 'the ' : 'your ')}${said}`;
  if (/^(your|the|my|our|an?)$/.test(lead)) return `${going ? 'Finish' : 'Answer'} the questions about ${lead} ${said}`;
  return `${go} "${t}"`;
}

/* ── A payment's title ── A plan and a label that names a payment say when ("Final payment is due today"). A label that names what
 * was bought is what they pay for ("Pay for your stickers, 50 pack"), with the amount on the line. */
const BILL_NOUN = /\b((payment|balance|fee|invoice|installment|half|inv)([\s-]+#?(\d+|one|two|three|four))?|(month|round)\s+#?\d+|up\s?front)(,?\s\(?(after|less|minus)\s.+)?$/i;
const PLAN_LABEL = /\b(?:month|payment|installment)\s+(\d+)\s*(?:of|\/)\s*(\d+)$/i;
const DEPOSIT = /\bdeposit\b/i;
const NOT_DEPOSIT = /\b(after|balance|remaining|remainder|rest|final|less|minus)\b.*\bdeposit\b/i; // "Balance after deposit" is the other half, "Deposit, rest at launch" is the deposit
const MONTH_NAME = /^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
/** What a payment is called on its own: "Deposit", "Payment 3 of 6", else its label, else "Invoice". A count that cannot be, 7 of 6,
 *  or that says nothing, 1 of 1, is just "Payment". */
export function payName(pay) {
  const label = tidy(pay?.label);
  if (DEPOSIT.test(label) && !NOT_DEPOSIT.test(label)) return 'Deposit';
  const read = PLAN_LABEL.exec(label);
  for (const [n, of] of [[count(pay?.n), count(pay?.of)], [count(read?.[1]), count(read?.[2])]]) if (n && n <= of && of > 1) return `Payment ${n} of ${of}`;
  if (read) return 'Payment';
  if (/^final$/i.test(label)) return 'Final payment';
  return cap(BILL_NOUN.test(label) || !/[a-z]/.test(label) ? lowered(label) : label) || 'Invoice';
}
function payWords(it, { due, today, late }) {
  const label = tidy(it.label);
  const name = payName(it);
  const amount = str(it.amountText);
  const verb = amount ? `Pay ${amount}` : 'Pay';
  const wasDue = late ? lateLine(due, today) : '';
  if (name === 'Deposit') return { title: `Pay the ${amount ? `${amount} ` : ''}deposit`, line: wasDue || (late ? 'Past due' : dueLine(due, today)), verb };
  const bill = /^(Invoice|Payment)$/.test(name) ? `Your ${name.toLowerCase()}` : /^Payment \d+ of \d+$/.test(name) || (BILL_NOUN.test(name) && !speaks(name)) ? name : '';
  if (bill) return { title: `${bill} is ${late ? 'past due' : due ? `due ${dayWord(due, today)}` : 'ready to pay'}`, line: join(amount, wasDue), verb };
  const title = speaks(label) ? cap(label) : `Pay for ${MONTH_NAME.test(label) ? label : theirs(label)}`;
  return { title, line: join(amount, wasDue || (late ? 'Past due' : dueLine(due, today))), verb };
}

const dueLine = (due, today) => (due ? `Due ${dayWord(due, today)}` : '');
/* A day behind them is said whole ("Was due Sun, Dec 20"), and a time that passed today is "Was due today". '' with no day. */
const lateLine = (due, today) => (due ? `Was due ${due === today ? 'today' : fullDay(due)}` : '');
/* The day decides what is late. The flag decides on the day itself, and when no day is known. */
const isLate = (it, due, today) => (due && today && due !== today ? due < today : !!it.pastDue);

/** What a row and the next thing card say: { title, line, verb, late }. todayKey is New York's day. place is the business's short
 *  name when the list holds more than one business, and goes in front of the line: "Legacy Therapy · Was due Sun, Dec 20". */
export function needWords(item, { todayKey = '', place = '' } = {}) {
  const it = item && typeof item === 'object' ? item : {};
  const today = dayOf(todayKey);
  const due = dayOf(it.due);
  const late = isLate(it, due, today);
  const when = late ? lateLine(due, today) || 'Past due' : dueLine(due, today);
  const why = tidy(it.why);
  const out = (title, line, verb, isPast = late) => ({ title, line: join(str(place), line), verb, late: isPast });
  switch (it.kind) {
    case 'pay': { const w = payWords(it, { due, today, late }); return out(w.title, w.line, w.verb); }
    case 'form': {
      const total = count(it.total); const answered = total ? Math.min(count(it.answered), total) : count(it.answered); const min = count(it.estimateMin);
      const far = answered ? `${answered}${total ? ` of ${total}` : ''} answered` : join(total ? `${total} question${total === 1 ? '' : 's'}` : '', min ? `About ${min} min` : '');
      return out(formTitle(it.label, answered > 0), join(far, when), answered ? 'Continue' : 'Start');
    }
    case 'ask': return out(str(it.label) || 'I have a question for you', when, 'Answer it');
    case 'posts': {
      const n = count(it.count);
      return out(n ? `Review ${n} post${n === 1 ? '' : 's'}` : 'Review your posts', 'Nothing goes out without your yes', n === 1 ? 'Review it' : n ? `Review ${n} posts` : 'Review them', false);
    }
    case 'putup': {
      const n = count(it.count);
      return n > 1 ? out(`Put up ${n} posts today`, 'Each one takes 4 taps', 'Open them', false) : out("Put up today's post", 'It takes 4 taps', 'Open it', false);
    }
    case 'approval': {
      const t = tidy(it.label).replace(/^(for\s+)?(approve|approval)(\s?:|\s[\u2013\u2014-]\s)\s*/i, ''); // "Approve: logo" says it already
      return out(!t ? 'Approve what I made' : speaks(t) ? cap(t) : `Approve ${theirs(t)}`, late ? when : why || when, 'Take a look');
    }
    case 'review': return out('How did I do?', it.site === true ? 'Your site is live' : it.delivered === true ? 'Your project is done' : '', 'Leave a review', false);
    default: return out(str(it.label) || 'I need something from you', late ? when : why || when, 'Open it');
  }
}

/** The line under the greeting: "5 things need you.", "1 thing needs you.", or "Here's where things stand." */
export const needsLine = (n) => { const c = count(n); return c === 0 ? "Here's where things stand." : c === 1 ? '1 thing needs you.' : `${c} things need you.`; };
/** The way into the list from the next thing, for the rows that are left: "4 more things", "1 more thing", '' with none. */
export const moreLine = (n) => { const c = count(n); return c === 0 ? '' : c === 1 ? '1 more thing' : `${c} more things`; };

/* ── Posts ── The counts behind "Review 3 posts", "Put up today's post" and "3 going out". */
const live = (posts) => (Array.isArray(posts) ? posts : []).filter(p => p && !p.deleted && !p.archived);
/** How long a post waits for a yes after its own day. Past that it is no use to them any more, so it leaves their app: Home, the
 *  counts, the pushes and Review, all together. Rob still sees it on his board. */
export const STALE_DAYS = 7;
/** Whether a post still waits for their yes on this New York day: status review, and its day (an ad's is the day it starts) is not
 *  more than seven days behind. One with no day, or with no today to compare to, waits for as long as it takes. */
export function stillWaiting(post, todayKey = '') {
  if (!post || post.status !== 'review') return false;
  const day = dayOf(post.kind === 'ad' ? post.ad?.startDate || post.date : post.date); const today = dayOf(todayKey);
  return !day || !today || noonOf(today) - noonOf(day) <= STALE_DAYS * DAY_MS;
}
/** The other half of the same rule, for the door: a post that waited too long and is in nothing the client reads. */
export const staleReview = (post, todayKey) => post?.status === 'review' && !stillWaiting(post, todayKey);
/** How many wait for their yes: exactly what the review queue holds (reviewQueue in src/lib/plannerView.js, over what the planner's
 *  door sends), so the number and the screen it opens agree. Any month, a day up to a week behind them included, and an ad too,
 *  because Review shows all of those. */
export const postsWaiting = (posts, todayKey = '') => live(posts).filter(p => stillWaiting(p, todayKey)).length;
/** The posts they put up today: approved, never an ad (I run those), its day is today and nobody has said it is up. */
export const postsToPutUp = (posts, todayKey) => { const today = dayOf(todayKey); return today ? live(posts).filter(p => p.kind !== 'ad' && p.status === 'approved' && dayOf(p.date) === today) : []; };
/** How many go out from one day to another, both included: approved posts, never an ad (I run those). */
export const postsGoingOut = (posts, { fromKey = '', toKey = '' } = {}) => {
  const from = dayOf(fromKey); const to = dayOf(toKey);
  return from && to ? live(posts).filter(p => { const d = dayOf(p.date); return p.kind !== 'ad' && p.status === 'approved' && d && d >= from && d <= to; }).length : 0;
};

/** Whether a payment waits on them now. A plan's next payment is on the pay card the moment the last one is paid, so it only waits
 *  from a week before its day (or "Pay" would never leave Home); anything else I sent waits from the day I sent it. */
export function payOwed(pay, todayKey) {
  if (!pay || pay.locked || !/[1-9]/.test(str(pay.amountText))) return false; // nothing owed, "$0" included
  const due = dayOf(pay.due); const today = dayOf(todayKey);
  if (!pay.plan || pay.pastDue || !due || !today) return true;
  return noonOf(due) - noonOf(today) <= 7 * DAY_MS;
}
