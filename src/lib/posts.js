/* Content Planner posts: the pure logic the shell and the screens read.
 * The documents come from /api/admin/posts (api/_routes/posts.js); nothing
 * here fetches, exactly like lib/projects.js and lib/reviews.js.
 */
import { POST_STATUS_IDS } from '../shared/semantics.js';
import { slidesOf } from '../shared/slides.js';

const H = 3600e3;
/** Words that read as dangling when a caption is cut short. */
const FILLER = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'and', 'for', 'with', 'at', 'to', 'from', 'is', 'are', 'this', 'that', 'our', 'your', 'my', 'we', 'it']);
/** How far back a client action still counts as news worth a notification. */
export const RECENT_ACTION_H = 48;

/* Every read path goes through this: a post written today carries a
 * `platforms` array, one written before carries a single `platform` string,
 * and one written by something older still carries neither. Nothing reads
 * post.platform directly any more. */
export function platformsOf(post) {
  const many = post?.platforms;
  if (Array.isArray(many) && many.length) return many;
  return post?.platform ? [post.platform] : ['instagram'];
}

/** The post's format, with the pre-format default every old post reads as. */
export const formatOf = (post) => (post?.format === 'story' ? 'story' : post?.format === 'video' ? 'video' : 'portrait');
/** A post the client shares, or an ad Rob runs (planner dashboard). Missing means post. */
export const kindOf = (post) => (post?.kind === 'ad' ? 'ad' : 'post');
export const isAd = (post) => kindOf(post) === 'ad';

/** The hashtags on a post as tokens, for counting and for display. */
export const hashtagsOf = (post) => String(post?.hashtags || '').split(/\s+/).filter(t => t.startsWith('#') && t.length > 1);

/* What a post still needs before it can go out for approval. A portrait post
 * is a feed post: it needs something to look at, words, and tags. A story is
 * a picture that vanishes in a day, so the picture is the whole requirement
 * and a caption on one is optional. Returns the missing pieces in the order
 * a sentence would name them. */
export function missingForReview(post) {
  const missing = [];
  if (formatOf(post) === 'video') {
    /* A planned video needs its concept (or the file) before the client is asked to approve the idea; an ad needs a name too. */
    if (!post?.video?.url && !String(post?.concept || '').trim()) missing.push('a concept or the video');
    if (isAd(post) && !String(post?.ad?.name || '').trim()) missing.push('an ad name');
    return missing;
  }
  if (!slidesOf(post).length) missing.push('an image'); // a carousel's cover or a single picture (carousel job)
  if (isAd(post)) { if (!String(post?.ad?.name || '').trim()) missing.push('an ad name'); return missing; }
  if (formatOf(post) === 'portrait') {
    if (!String(post?.caption || '').trim()) missing.push('a caption');
    if (!hashtagsOf(post).length) missing.push('hashtags');
  }
  return missing;
}
export const readyForReview = (post) => missingForReview(post).length === 0;

/** "an image, a caption and hashtags", the way a person would say it. */
export function listPhrase(items) {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/* Whether an image's real shape matches the format it is set to. Used to
 * tell Rob, never the client: he may have meant it, so it is a note rather
 * than a block. The tolerance is generous on purpose, since a 1080x1350
 * export and a 4:5 crop are the same intent. */
const FORMAT_RATIO = { portrait: 4 / 5, story: 9 / 16 };
export function aspectNote(format, w, h) {
  if (!w || !h) return '';
  const want = FORMAT_RATIO[format] || FORMAT_RATIO.portrait;
  const got = w / h;
  if (Math.abs(got - want) / want < 0.12) return '';
  const label = format === 'story' ? 'Story' : 'Portrait post';
  return `This image is ${describeRatio(got)} but the post is set to ${label}.`;
}
/** The nearest familiar name for a ratio, for a sentence a person reads. */
export function describeRatio(r) {
  const known = [[1, '1:1'], [4 / 5, '4:5'], [9 / 16, '9:16'], [16 / 9, '16:9'], [3 / 4, '3:4'], [4 / 3, '4:3'], [3 / 2, '3:2'], [2 / 3, '2:3']];
  let best = known[0];
  for (const k of known) if (Math.abs(k[0] - r) < Math.abs(best[0] - r)) best = k;
  return Math.abs(best[0] - r) / best[0] < 0.08 ? best[1] : `${r.toFixed(2)} to 1`;
}

/** Live posts only: not soft deleted, not archived. */
export const livePosts = (posts = []) => posts.filter(p => !p.deleted && !p.archived);

/** One client's live posts, newest month first is NOT applied: they arrive sorted by date. */
export const postsOf = (posts = [], leadId) => livePosts(posts).filter(p => String(p.leadId) === String(leadId));

/** The month a date string falls in, "YYYY-MM". */
export const monthOf = (date) => String(date || '').slice(0, 7);

/* Delivered, for a retainer month: approved, posted, live and finished count. Posts count toward the Content Kit, ads
 * toward Ad Creatives, and Growth counts both (src/shared/pricing.js names the plans). */
export const DONE_STATUSES = ['approved', 'posted', 'live', 'finished'];
export const isDone = (post) => DONE_STATUSES.includes(post?.status);
export const PLAN_COUNTS = { 'content-kit': ['post'], 'ad-creatives': ['ad'], growth: ['post', 'ad'], 'site-social': ['post'], 'site-social-ads': ['post', 'ad'] };
export function deliveredFor(posts = [], leadId, month, planId) {
  const kinds = PLAN_COUNTS[planId] || ['post', 'ad'];
  const mine = postsOf(posts, leadId).filter(p => p.month === month && isDone(p));
  return { posts: mine.filter(p => kindOf(p) === 'post').length, ads: mine.filter(p => kindOf(p) === 'ad').length, counted: mine.filter(p => kinds.includes(kindOf(p))).length, kinds };
}

/** Posts sitting with clients right now, across every client. The nav badge. */
export const postsInReview = (posts = []) => livePosts(posts).filter(p => p.status === 'review').length;

/** Is this a status the enums know? Guards a document written before an enum changed. */
export const knownStatus = (s) => POST_STATUS_IDS.includes(s);

/** A short, human date for a post: "Sep 24". */
export function postDateLabel(date) {
  const [y, m, d] = String(date || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** How to name one post inside a sentence: the first few words of its
 *  caption ("the peach dumpling post"), or its date when there is no
 *  caption yet ("the Sep 24 post"). */
/** The item in a sentence, by kind: "the October interior offer ad", or the post's own label. */
export const itemLabel = (post) => (kindOf(post) === 'ad' ? `${post?.ad?.name ? `${post.ad.name} ` : ''}ad` : postLabel(post));

export function postLabel(post) {
  const caption = String(post?.caption || '').trim().replace(/\s+/g, ' ');
  if (caption) {
    // The first clause reads like a name; the whole first line does not.
    // Trailing filler is trimmed too, so five words of "Behind the counter
    // on a Saturday" is "Behind the counter post", not "on a post".
    const clause = caption.split(/[,.!?;:]/)[0].trim() || caption;
    const words = clause.split(' ').slice(0, 5);
    while (words.length > 1 && FILLER.has(words[words.length - 1].toLowerCase())) words.pop();
    return `${words.join(' ')} post`;
  }
  const d = postDateLabel(post?.date);
  return d ? `${d} post` : 'post';
}

/**
 * Client actions from the last `hours`, newest first: an approval, or a
 * change request. Both are computed from the post's own stamps rather than a
 * separate log, so nothing has to be written twice.
 * @returns {Array<{ id, kind: 'approved'|'change', post, lead, at }>}
 */
export function recentClientActions(posts = [], leads = [], hours = RECENT_ACTION_H, now = Date.now()) {
  const byId = new Map(leads.map(l => [String(l._id), l]));
  const out = [];
  for (const p of livePosts(posts)) {
    const lead = byId.get(String(p.leadId));
    if (!lead) continue;
    const approvedAt = Date.parse(p.approvedAt || '') || 0;
    if (p.status === 'approved' && approvedAt && now - approvedAt < hours * H) {
      out.push({ id: `post-ok:${p._id}`, kind: 'approved', post: p, lead, at: approvedAt });
    }
    const noteAt = Date.parse(p.clientNoteAt || '') || 0;
    /* A change request leaves the post back in `making` with the note on it.
     * Once Rob has put it up for review again the note stays as history, so
     * the status check is what stops an old note reappearing as news. */
    if (p.status === 'making' && p.clientNote && noteAt && now - noteAt < hours * H) {
      out.push({ id: `post-change:${p._id}`, kind: 'change', post: p, lead, at: noteAt });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}
