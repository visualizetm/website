/* The client planner's pure logic (Planner v2, part 1). Everything a screen
 * decides about the month lives here, so scripts/planner-view-test.mjs can
 * check it without a browser: the month and week helpers, the dot a day
 * carries, the review queue, the feed order, the idea tracker, the Post it
 * steps and the timeline. No React, no fetch, no clock: the caller passes
 * today as a "YYYY-MM-DD" key in the browser's own zone. */

import { slidesOf } from '../shared/slides.js';

const pad = (n) => String(n).padStart(2, '0');

/* ── Month and day keys (the browser's zone: this is what the client sees on their own calendar) ── */
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const thisMonth = (now = new Date()) => monthKey(now);
export const todayKey = (now = new Date()) => dayKey(now);
export function shiftMonth(m, by) {
  const [y, mo] = String(m).split('-').map(Number);
  return monthKey(new Date(y, mo - 1 + by, 1));
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = MONTHS.map(m => m.slice(0, 3));
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** "December" for "2026-12". */
export function monthName(m) {
  const mo = Number(String(m).split('-')[1]);
  return MONTHS[mo - 1] || '';
}
/** "Dec 16" for "2026-12-16", or '' when it is not a date. */
export function shortDate(key) {
  const [y, mo, d] = String(key || '').split('-').map(Number);
  if (!y || !mo || !d) return '';
  return `${SHORT[mo - 1]} ${d}`;
}
const fromKey = (key) => { const [y, m, d] = String(key).split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const d = fromKey(key); d.setDate(d.getDate() + n); return dayKey(d); };
/** Monday first: 0 for a Monday, 6 for a Sunday. */
export const dowIndex = (key) => (fromKey(key).getDay() + 6) % 7;

/** The month as weeks of day keys, Monday first; a cell outside the month is ''. */
export function weeksOf(month) {
  const [y, m] = String(month).split('-').map(Number);
  if (!y || !m) return [];
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells = [...Array(lead).fill(''), ...Array.from({ length: days }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push('');
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/* ── What an item is ── */
export const kindOf = (item) => (item?.kind === 'ad' ? 'ad' : 'post');
/** The day an item lands on: an ad's start, else its date. */
export const whenOf = (item) => (kindOf(item) === 'ad' ? (item?.ad?.startDate || item?.date || '') : (item?.date || ''));
export const byWhen = (a, b) => (whenOf(a) || '9999').localeCompare(whenOf(b) || '9999') || String(a.time || '').localeCompare(String(b.time || ''));

/** The status in the planner's own terms (Planner v2 design rules): needs (review, red), approved (blue), done (posted or live, green),
 *  changes (making with their change request, amber), making (neutral; a planned ad is making too), finished (neutral). */
export function statusKey(item) {
  const s = item?.status || 'making';
  if (s === 'review') return 'needs';
  if (s === 'approved') return 'approved';
  if (s === 'posted' || s === 'live') return 'done';
  if (s === 'finished') return 'finished';
  return item?.clientNote ? 'changes' : 'making';
}
/** The --v-status-* tone each status key reads. */
export const STATUS_TONE = { needs: 'won', approved: 'booked', done: 'booked', changes: 'new', making: 'neutral', finished: 'neutral' };

/** The dot a day carries for one item (Home's week and the Plan calendar): red needs you, blue an ad, green posted, white a post. */
export function dotOf(item) {
  if (item?.status === 'review') return 'needs';
  if (kindOf(item) === 'ad') return 'ad';
  if (item?.status === 'posted') return 'posted';
  return 'post';
}
export const DOT_MAX = 4;
/** The dots on one day, in the order the items fall, at most four. */
export const dotsFor = (items, key) => items.filter(i => whenOf(i) === key).sort(byWhen).map(dotOf).slice(0, DOT_MAX);

/** The week that holds today, Monday to Sunday, each day with its dots. */
export function weekDots(items, today) {
  const monday = addDays(today, -dowIndex(today));
  return DOW.map((dow, i) => {
    const key = addDays(monday, i);
    return { key, dow, day: Number(key.slice(-2)), dots: dotsFor(items, key), isToday: key === today };
  });
}

/** What needs them: every item in review, in the order of its date. */
export const reviewQueue = (items) => items.filter(i => i.status === 'review').sort(byWhen);

/** Post today: approved posts (kind post) dated today, in time order. */
export const postToday = (items, today) => items.filter(i => kindOf(i) === 'post' && i.status === 'approved' && i.date === today).sort(byWhen);

/** The month so far: posts ready (approved or posted) out of the plan, and how many are up. Ads are Rob's to run and do not count. */
export function monthProgress(items, postsPerMonth = 8) {
  const posts = items.filter(i => kindOf(i) === 'post');
  const ready = posts.filter(i => i.status === 'approved' || i.status === 'posted').length;
  const posted = posts.filter(i => i.status === 'posted').length;
  const of = Math.max(1, Number(postsPerMonth) || 8);
  return { ready, posted, of, pct: Math.min(100, Math.round((ready / of) * 100)) };
}

/** The live ad, the first one running. */
export const liveAd = (items) => items.filter(i => kindOf(i) === 'ad' && i.status === 'live').sort(byWhen)[0] || null;

const num = (n) => Number(n || 0).toLocaleString('en-US');
/** One plain sentence from an ad's results: "3,280 people saw it and 24 asked for a quote." '' when nothing is in yet. */
export function adSentence(ad) {
  const r = ad?.results;
  if (!r) return '';
  const reach = Number(r.reach) || 0; const clicks = Number(r.clicks) || 0; const msgs = Number(r.messages) || 0;
  const second = msgs ? `${num(msgs)} asked for a quote` : clicks ? `${num(clicks)} tapped it` : '';
  if (reach && second) return `${num(reach)} people saw it and ${second}.`;
  if (reach) return `${num(reach)} people saw it.`;
  if (msgs) return `${num(msgs)} people asked for a quote.`;
  if (clicks) return `${num(clicks)} people tapped it.`;
  return '';
}
/** The stat tiles (Ads): people saw it, tapped, messaged or asked for a quote; a tile with no number does not render. */
export function adTiles(ad) {
  const r = ad?.results || {};
  return [
    { id: 'reach', label: 'People saw it', value: Number(r.reach) || 0 },
    { id: 'clicks', label: 'Tapped', value: Number(r.clicks) || 0 },
    { id: 'messages', label: 'Messaged or asked for a quote', value: Number(r.messages) || 0 },
  ].filter(t => t.value > 0).map(t => ({ ...t, text: num(t.value) }));
}
/** The spend bar: spent out of the budget, only when Rob shows the budget (the read carries budget only then). */
export function adSpend(ad) {
  if (ad?.budget == null || !(Number(ad.budget) > 0)) return null;
  const spent = Number(ad.results?.spend) || 0;
  return { budget: Number(ad.budget), spent, pct: Math.min(100, Math.round((spent / Number(ad.budget)) * 100)) };
}
/** Ads in three groups: the live ones, coming up (planned, in review, approved) and finished. */
export function adGroups(items) {
  const ads = items.filter(i => kindOf(i) === 'ad').sort(byWhen);
  return { live: ads.filter(a => a.status === 'live'), coming: ads.filter(a => ['making', 'review', 'approved'].includes(a.status || 'making')), finished: ads.filter(a => a.status === 'finished') };
}

/** The Feed (Plan): how their profile will look. Posts only, never ads; the month's posts still to go up, newest first, then up to six
 *  already posted ones, newest first. Only the loaded month is known, so the posted ones are this month's. */
export const FEED_POSTED_MAX = 6;
export function feedOrder(items) {
  const posts = items.filter(i => kindOf(i) === 'post');
  const desc = (a, b) => (!whenOf(a) - !whenOf(b)) || byWhen(b, a); // newest first, an undated post last
  const upcoming = posts.filter(p => p.status !== 'posted').sort(desc);
  const posted = posts.filter(p => p.status === 'posted').sort(desc).slice(0, FEED_POSTED_MAX);
  return [...upcoming, ...posted];
}

/** List (Plan): the month grouped by week, Monday first; anything without a date last. */
export function groupByWeek(items, month) {
  const weeks = weeksOf(month);
  const groups = weeks.map((w) => ({ key: w.find(Boolean), items: [] }));
  const undated = [];
  for (const it of [...items].sort(byWhen)) {
    const k = whenOf(it);
    const i = k ? weeks.findIndex(w => w.includes(k)) : -1;
    if (i < 0) undated.push(it); else groups[i].items.push(it);
  }
  const out = groups.filter(g => g.items.length).map(g => ({ key: g.key, label: `Week of ${shortDate(addDays(g.key, -dowIndex(g.key)))}`, items: g.items }));
  if (undated.length) out.push({ key: 'undated', label: 'No date yet', items: undated });
  return out;
}

/** The idea tracker (Ideas): Sent, Seen, In the plan, Made, and how far along it is. A declined idea stops after Seen. */
export const IDEA_STEPS = ['sent', 'seen', 'plan', 'made'];
export function ideaProgress(s) {
  const status = s?.status || 'new';
  const seen = !!s?.seen || status !== 'new';
  const plan = status === 'planned';
  const made = plan && !!s?.made;
  const reached = made ? 4 : plan ? 3 : seen ? 2 : 1;
  const state = status === 'declined' ? 'declined' : made ? 'made' : plan ? 'plan' : seen ? 'seen' : 'sent';
  return { reached, state, steps: IDEA_STEPS.map((id, i) => ({ id, done: i < reached && !(status === 'declined' && i > 1) })) };
}

/** Can they post it now: an approved post of kind post, dated today or earlier. */
export const canPostIt = (item, today) => kindOf(item) === 'post' && item?.status === 'approved' && !!item?.date && item.date <= today;
/** How many they have to put up today: said on Posts when nothing there needs a yes. */
export const toPostToday = (items, today) => (items || []).filter(i => canPostIt(i, today) && i.date === today).length;
/** The four Post it steps, each with whether it can be done here: Save the picture (a picture or video they may download), Copy the
 *  caption (words to copy), Open Instagram, I posted it. */
export function postItSteps(item) {
  const media = !!(item?.video?.url || slidesOf(item).length || item?.video?.poster);
  return [
    { id: 'save', available: media && item?.allowDownload !== false },
    { id: 'copy', available: !!captionText(item) },
    { id: 'open', available: true },
    { id: 'posted', available: true },
  ];
}
/** The words they paste: the caption, then the hashtags. */
export function captionText(item) {
  return [String(item?.caption || '').trim(), String(item?.hashtags || '').trim()].filter(Boolean).join('\n\n');
}

/** The timeline on a post page: Rob made it; waiting for their yes or they approved it; posted or goes up on its date. */
export function timelineOf(item) {
  const s = item?.status || 'making';
  const asked = s === 'making' && !!item?.clientNote;
  return [
    { id: 'made', done: s !== 'making' || asked },
    { id: s === 'review' || s === 'making' ? 'waiting' : 'approved', done: ['approved', 'posted', 'live', 'finished'].includes(s) },
    { id: s === 'posted' ? 'posted' : 'goesUp', done: s === 'posted', at: s === 'posted' ? String(item?.postedAt || '').slice(0, 10) : (item?.date || '') },
  ];
}

/** Which earlier draft to show (the post page's First draft / New version): the newest version only, as the read carries it. */
export const hasPrevious = (item) => !!(item?.previous && (slidesOf(item.previous).length || item.previous.caption));

/* ── Less Clutter (the planner's own job) ── */
/** About how long a review takes: half a minute a post, at least one minute. */
export const reviewMinutes = (n) => Math.max(1, Math.round(Number(n || 0) * 0.4));
/** The tone of one day in Home's week: red while a post that day needs them, green when everything that day is approved or up, '' when
 *  nothing is planned (or only things still being made). */
export function dayTone(items, key) {
  const day = (items || []).filter(i => whenOf(i) === key);
  if (day.some(i => i.status === 'review')) return 'needs';
  if (day.some(i => ['approved', 'posted', 'live'].includes(i.status))) return 'approved';
  return '';
}
/** Ready to post: approved posts (kind post) due today or next, soonest first, at most `max`. */
export const readyToPost = (items, today, max = 3) => (items || []).filter(i => kindOf(i) === 'post' && i.status === 'approved' && i.date && i.date >= today).sort(byWhen).slice(0, max);
/** The 10px dot a Calendar row carries: red needs them, green approved, grey up already; '' while it is being made. */
export function rowDot(item) {
  const s = item?.status;
  if (s === 'review') return 'needs';
  if (s === 'approved') return 'approved';
  if (s === 'posted' || s === 'live' || s === 'finished') return 'done';
  return '';
}
/** The Calendar's list: the month's posts or ads (`seg`), split into This week (today to Sunday) and Coming up (after), each in date
 *  order; anything dated before today sits in Earlier. Counts for the segment and the dots line come with it. */
export function calendarList(items, today, seg = 'posts') {
  const want = seg === 'ads' ? 'ad' : 'post';
  const list = (items || []).filter(i => kindOf(i) === want).sort(byWhen);
  const sunday = addDays(today, 6 - dowIndex(today));
  const week = list.filter(i => whenOf(i) && whenOf(i) >= today && whenOf(i) <= sunday);
  const later = list.filter(i => !whenOf(i) || whenOf(i) > sunday);
  const earlier = list.filter(i => whenOf(i) && whenOf(i) < today);
  return { week, later, earlier };
}
export const calendarCounts = (items) => {
  const all = items || [];
  return { posts: all.filter(i => kindOf(i) === 'post').length, ads: all.filter(i => kindOf(i) === 'ad').length, needs: all.filter(i => i.status === 'review').length, approved: all.filter(i => i.status === 'approved').length };
};
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "9:00 AM" for "09:00", '' when it is not a time. */
export function timeWords(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  if (!m) return '';
  const h = Number(m[1]); const min = m[2];
  return `${((h + 11) % 12) + 1}:${min} ${h < 12 ? 'AM' : 'PM'}`;
}
/** When it goes out, in words: "Today, Tue Dec 8 at 9:00 AM", "Tomorrow, Wed Dec 9", "Sat Dec 12 at 6:00 PM"; '' with no date. */
export function whenWords(item, today) {
  const key = whenOf(item);
  if (!key) return '';
  const d = fromKey(key);
  const base = `${WEEKDAY[d.getDay()]} ${shortDate(key)}`;
  const lead = key === today ? 'Today, ' : key === addDays(today, 1) ? 'Tomorrow, ' : '';
  const t = timeWords(item?.time);
  return `${lead}${base}${t ? ` at ${t}` : ''}`;
}
/** A short day and time for a row: "Tue 9:00 AM" this week, else "Dec 12, 9:00 AM". */
export function rowWhen(item, today) {
  const key = whenOf(item);
  if (!key) return '';
  const sunday = addDays(today, 6 - dowIndex(today));
  const t = timeWords(item?.time);
  const day = key >= today && key <= sunday ? (key === today ? 'Today' : WEEKDAY[fromKey(key).getDay()]) : shortDate(key);
  return t ? `${day}${key >= today && key <= sunday ? ' ' : ', '}${t}` : day;
}
/** A short title: the caption's first line cut at a word near 40 characters, else the ad's name, else the kind and the day. */
export function shortTitle(item, max = 40) {
  if (kindOf(item) === 'ad') return item?.ad?.name || 'Ad';
  const first = String(item?.caption || '').trim().split('\n')[0].trim();
  if (!first) return shortDate(item?.date) ? `Post, ${shortDate(item.date)}` : 'Post';
  if (first.length <= max) return first;
  const cut = first.slice(0, max); const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,.;:!-]+$/, '')}...`;
}
/** The same title for a row, which cuts it itself where its room ends: longer than the widest row, so a wide one is never cut short. */
export const rowTitle = (item) => shortTitle(item, 100);

/* ── Posts in the portal (portal next, milestone 3; docs/PORTAL-NEXT-DECISIONS.md 53 to 63) ── */
/** One list from many reads (the month on view, near, waiting), each item once, the first list that has it winning. */
export function mergeItems(...lists) {
  const seen = new Map();
  for (const list of lists) for (const it of (Array.isArray(list) ? list : [])) if (it && it.id && !seen.has(it.id)) seen.set(it.id, it);
  return [...seen.values()];
}
/** The items that land on one day, in time order. */
export const itemsOn = (items, key) => (key ? (items || []).filter(i => whenOf(i) === key).sort(byWhen) : []);
/** "Dec 28 to Jan 3": the week that holds today, Monday to Sunday, across a month's or a year's edge. */
export function weekSpan(today) {
  const monday = addDays(today, -dowIndex(today));
  return `${shortDate(monday)} to ${shortDate(addDays(monday, 6))}`;
}
/** "Wed, Dec 30" for "2026-12-30", or '' when it is not a date. */
export function longDate(key) {
  const s = shortDate(key);
  return s ? `${WEEKDAY[fromKey(key).getDay()]}, ${s}` : '';
}
/** The day and time in full: "Today at 6:00 PM", "Tomorrow at 9:00 AM", "Wed, Dec 30 at 9:00 AM"; no time, no "at"; '' with no date. */
export function longWhen(item, today) {
  const key = whenOf(item);
  const date = longDate(key);
  if (!date) return '';
  const t = timeWords(item?.time);
  return `${key === today ? 'Today' : key === addDays(today, 1) ? 'Tomorrow' : date}${t ? ` at ${t}` : ''}`;
}
/** The same inside a sentence: "It's set for today at 6:00 PM", "It's set for Wed, Dec 30 at 9:00 AM". */
export const whenInLine = (item, today) => longWhen(item, today).replace(/^To/, 'to');
/** The Calendar's rows: from today on, then what is behind today (in a month that is not this one there is no behind: one list). An ad
 *  that is running is not behind anybody: it leads the rows, whatever day it started. */
export function calendarRows(items, today, seg = 'posts', month = '') {
  const l = calendarList(items, today, seg);
  if (month && month !== String(today).slice(0, 7)) return { rows: [...l.earlier, ...l.week, ...l.later], earlier: [] };
  const running = l.earlier.filter(i => kindOf(i) === 'ad' && i.status === 'live');
  return { rows: [...running, ...l.week, ...l.later], earlier: l.earlier.filter(i => !running.includes(i)) };
}
/** The dot one item puts on its day in the Calendar's month: red needs them, green approved or up, blue an ad, grey still being made. */
export function monthDot(item) {
  if (item?.status === 'review') return 'needs';
  if (kindOf(item) === 'ad') return 'ad';
  return ['approved', 'posted'].includes(item?.status) ? 'ok' : 'plain';
}
/** The dots under Posts and Ads in the month view: the day's items of that segment, at most four. */
export const monthDots = (items, key, seg = 'posts') => itemsOn(items, key).filter(i => kindOf(i) === (seg === 'ads' ? 'ad' : 'post')).map(monthDot).slice(0, DOT_MAX);
/** The day of a stamp on their own calendar: marked up at 9 PM in New York is that evening, not the next day in London. */
const stampDay = (at) => { const d = new Date(at || NaN); return Number.isNaN(d.getTime()) ? '' : dayKey(d); };
/** What a post's page says at its foot, as one key and the short date when it is one: the words live in COPY.planner.post.foot. */
export function footOf(item, today = '') {
  const s = item?.status || 'making';
  if (kindOf(item) === 'ad' && s !== 'review') return { id: s === 'finished' ? 'adDone' : 'ad', date: '' };
  if (s === 'review') return { id: 'needs', date: '' };
  if (s === 'approved') return { id: 'approved', date: item?.date && item.date <= today ? 'today' : shortDate(item?.date) };
  if (s === 'posted') return { id: 'posted', date: shortDate(stampDay(item?.postedAt)) || shortDate(item?.date) };
  return { id: item?.clientNote ? 'changes' : 'making', date: '' };
}
/** How a review went: how many got a yes and how many went back, from the answers in order. */
export function reviewTally(answers) {
  const all = Array.isArray(answers) ? answers : [];
  return { approved: all.filter(a => a === 'approved').length, changed: all.filter(a => a === 'changed').length };
}
/** The ids one review walks: everything waiting, soonest first, starting at the post they opened it from and coming round to the ones
 *  before it. */
export function reviewIds(items, startAt = '') {
  const ids = reviewQueue(items || []).map(i => i.id);
  const k = ids.indexOf(startAt);
  return k > 0 ? [...ids.slice(k), ...ids.slice(0, k)] : ids;
}
/** What the door calls a post: a 24 character id. Anything else is never asked for on its own. */
export const isPostId = (id) => /^[0-9a-f]{24}$/i.test(String(id || ''));
/** The day a not yet due approved post can be posted: "Sat, Jan 2", '' when they can post it now or never. */
export const postableOn = (item, today) => (kindOf(item) === 'post' && item?.status === 'approved' && item?.date && item.date > today ? longDate(item.date) : '');
