/* The old planner's addresses (portal next, docs/PORTAL-NEXT-DECISIONS.md, "Old links"). The planner had its own page, /planner, and
 * said where to open in the query; Posts is part of the portal now and says it in the path. A push already on a phone, a text Rob
 * sent last month and a saved bookmark still hold the old address, so this turns one into the other. Pure, no import, so
 * scripts/forms-link-lib-test.mjs loads it in node.
 *
 * It runs before the next path is remembered: safeNext keeps a path only, so a query is lost at sign in and the screen has to be in
 * the path by then. It never decides who may read a post; the door does that. */
const OLD = /^\/planner(?:\/[^/]+)?\/?$/;
const POST_ID = /^[a-f0-9]{24}$/;

/** The Posts path an old planner address opens, or null when the path is not one.
 *  pathname is the app's own path (relOf's answer), search its query. /planner/:token is the door first, then this same answer.
 *  Every query the old page ever read, in the order it read them: review, post, ideas, tab. tab=home, plan, posts, calendar and ads,
 *  seg=ads, day= and from=portal are all Posts itself; at= (the post a review starts on) has no path of its own. */
export function postsPathFor(pathname, search = '') {
  if (typeof pathname !== 'string' || !OLD.test(pathname)) return null;
  const q = new URLSearchParams(typeof search === 'string' ? search : '');
  if (q.get('review') === '1') return '/posts/review';
  const post = q.get('post') || '';
  if (POST_ID.test(post)) return `/posts/${post}`;
  if (q.get('ideas') === '1' || q.get('tab') === 'ideas') return '/posts/ideas';
  return '/posts';
}

/** What the old address had picked on its calendar: 'ads', or '' for posts. A path can not carry it, so a signed in client's comes along
 *  as the page opens and is dropped at sign in, where the calendar opens on posts. */
export function oldSegOf(search = '') {
  const q = new URLSearchParams(typeof search === 'string' ? search : '');
  return q.get('tab') === 'ads' || q.get('seg') === 'ads' ? 'ads' : '';
}

/** Everything a path can not carry, for the page that opens: the ads, the month of a day, the post a review starts on. Null when there
 *  is nothing. */
export function oldPickOf(search = '') {
  const q = new URLSearchParams(typeof search === 'string' ? search : '');
  const day = q.get('day') || ''; const at = q.get('at') || ''; const seg = oldSegOf(search);
  const pick = { ...(seg ? { seg } : {}), ...(/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(day) ? { month: day.slice(0, 7) } : {}), ...(q.get('review') === '1' && POST_ID.test(at) ? { startAt: at } : {}) };
  return Object.keys(pick).length ? pick : null;
}
