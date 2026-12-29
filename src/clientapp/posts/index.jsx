import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import MessageTextSquare01 from '@untitled-ui/icons-react/build/esm/MessageTextSquare01';
import { Card, ErrorState, Sheet, useMediaQuery } from '../../ui';
import { COPY } from '../../shared/copy';
import { CLIENT_COPY } from '../../shared/clientCopy';
import { memo } from '../memory';
import { usePortal } from '../portal/parts';
import DoneScreen from '../portal/DoneScreen';
import ScreenBar from '../portal/ScreenBar';
import { PlaceCtx, Skeleton, ErrorBox } from '../../components/planner/parts';
import { ReviewButton, ReadyToPost, ThisWeek, FromMe, OnTheWay } from '../../components/planner/Home';
import CalendarView from '../../components/planner/Calendar';
import IdeasScreen, { IdeaSheet, SuggestButton } from '../../components/planner/Ideas';
import ReviewScreen, { reviewStyles } from '../../components/planner/Review';
import PostPage from '../../components/planner/PostPage';
import { plannerStyles } from '../../components/planner/styles';
import { screenStyles } from '../../components/planner/screenStyles';
import { lcStyles } from '../../components/planner/lc.styles';
import { toPostToday } from '../../lib/plannerView';
import { postsStyles } from './posts.styles';
import { PRACTICE, WORDS as TOUR, practicePosts } from '../tour/practice';
import usePosts, { doorOf } from './usePosts';

/*
 * Posts, the planner as a page of the portal (portal next, milestone 3; docs/PORTAL-NEXT-DECISIONS.md 53 to 63). Four screens:
 *
 *   /posts           what needs their yes, what is ready to post, this week, their ideas, the calendar, and my welcome last
 *   /posts/review    the waiting posts one after another (focused)
 *   /posts/<id>      one post (focused)
 *   /posts/ideas     what they sent me and where each one is (focused)
 *   /posts/practice  the walkthrough's two practice posts, on the review's own screen (focused)
 *
 * The screens are the planner's own (src/components/planner/), the same ones the standalone page draws; this file gives them the
 * portal's frame: its page column, its toast, its sheet, its bar at the bottom, its Back and its paths. The shell draws the title,
 * so each screen only says it: setTitle(title, line), the line where the page has one. Everything is read and written through
 * usePosts, which keeps the month, the segment and the ticks while the shell swaps pages. Its own lazy chunk.
 */
const C = () => COPY.planner;

/** The door of this business's posts: the shell's `plannerApi`, else the portal's own address with the planner in its place. */
const plannerOf = (api) => String(api || '').replace('/api/portal', '/api/planner').replace('view=portal', 'view=planner');
const bizOf = (api) => decodeURIComponent((/[?&]biz=([^&]+)/.exec(String(api || '')) || [])[1] || '');

/** The kit's sheet behind the planner's sheet props. While a send is on its way it stays open. */
function PaSheet({ title, onClose, children, foot = null, busy = false, className = '' }) {
  return <Sheet open title={title} onClose={() => { if (!busy) onClose(); }} footer={foot} className={`pa-sheet po-sheet ${className}`.trim()}>{children}</Sheet>;
}
const PLACE = { Bar: ScreenBar, Sheet: PaSheet };

/** Tells the shell this screen's title and its one line, and takes them back when it leaves. */
function useTitle(title, line = '') {
  const { setTitle } = usePortal();
  const say = useRef(null);
  say.current = setTitle;
  useEffect(() => { say.current?.(title, line); }, [title, line]);
  useEffect(() => () => say.current?.('', ''), []);
}

const Failed = ({ onRetry }) => <ErrorState title={C().fail.title} description={C().fail.body} onRetry={onRetry} className="pa-error" />;

/** The page itself. */
function PostsPage({ posts, onSuggest }) {
  const { go, tour } = usePortal();
  const P = C().posts;
  const { all, queue, today, ui, setUi } = posts;
  /* An old link to the ads, or to a day, opens the calendar on them, once: what they pick after that stays. */
  const { key, state: from } = useLocation();
  const { setMonth } = posts;
  const seg = from?.seg === 'ads' ? 'ads' : ''; const month = from?.month || '';
  const picks = !!(seg || month) && ui.pickedFrom !== key;
  useLayoutEffect(() => { if (picks) { setUi({ pickedFrom: key, ...(seg ? { seg } : {}) }); if (month) setMonth(month); } }, [picks, key, seg, month, setUi, setMonth]);
  const wide = useMediaQuery('(min-width: 1024px)');
  const n = queue.length;
  const mine = toPostToday(all, today);
  useTitle(P.title, n ? P.needLine(n) : mine ? P.todayLine(mine) : P.noneLine);
  const open = (item) => go(`/posts/${item.id}`);
  const review = () => { setUi({ startAt: '' }); go('/posts/review'); };
  return (
    <div className="po-grid">
      <div className="po-l">
        <ReviewButton n={n} onReview={review} quiet={!!tour?.filled} />
        {!all.length && posts.monthState !== 'loading' && <OnTheWay />}
        <ReadyToPost items={all} today={today} onOpen={open} />
        {all.length > 0 && <ThisWeek items={all} today={today} day={ui.weekDay || ''} onDay={(weekDay) => setUi({ weekDay })} onOpen={open} />}
        <div className="po-idea">
          <SuggestButton onClick={onSuggest} />
          <button type="button" className="pa-row" data-row="ideas" onClick={() => go('/posts/ideas')}>
            <span className="pa-ftile" aria-hidden="true"><MessageTextSquare01 width={18} height={18} /></span>
            <span className="pa-row-text"><span className="pa-row-title">{P.ideas}</span><span className="pa-row-line">{P.ideasSent(posts.suggestions.length)}</span></span>
            <ChevronRight width={18} height={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="po-r">
        <Card as="section" className="pa-sec po-cal" aria-label={C().calendar.card}>
          <CalendarView items={posts.items} month={posts.month} monthState={posts.monthState} today={today} wide={wide} ui={ui} onUi={setUi} onShift={posts.shift} onOpen={open} onRetry={posts.retry} />
        </Card>
      </div>
      {posts.client?.welcome && <div className="po-wide"><FromMe text={posts.client.welcome} /></div>}
    </div>
  );
}

/** Review, one at a time. Nothing waiting goes back to Posts; the last one ends on the portal's own Done screen, like every other yes:
 *  how it went, the next thing that needs them, Back to Home, and the one ask about pings. */
function ReviewPage({ posts, toast, remind, typed }) {
  const { go } = usePortal();
  const { state: from } = useLocation(); // an old link names the post its review starts on
  const [pos, setPos] = useState(null);
  const begun = useRef(false); if (pos) begun.current = true;
  useTitle(pos ? C().review.of(pos.i, pos.n) : begun.current ? CLIENT_COPY.clientApp.now.done : C().review.title);
  const root = useCallback(() => go('/posts', { replace: true }), [go]);
  /* The post a post's page asked to start on is for this review only: the next one, from Home or from here, starts at the first. */
  const { setUi } = posts;
  useEffect(() => { setUi({ startAt: '' }); }, [setUi]);
  const note = (id) => typed(`post-change|${id}`);
  const decide = async (it, action, extra) => {
    const r = await posts.decide(it, action, extra);
    if (r === 'ok' && action === 'request-change') note(it.id).sent();
    return r;
  };
  const end = ({ approved, changed }) => <DoneScreen title={C().review.doneTitle} line={approved || changed ? C().review.doneLine(approved, changed) : C().review.doneNone} ask={approved + changed > 0} />;
  return <ReviewScreen items={posts.all} client={posts.client} decide={decide} onEmpty={root} onPos={setPos} toast={toast} today={posts.today} remind={remind} startAt={from?.startAt || posts.ui.startAt || ''} end={end} drafts={{ get: (id) => note(id).draft, set: (id, v) => note(id).onDraft(v) }} />;
}

/** The walkthrough's review: its two practice posts on the very same screen. An answer to one never leaves the browser (the first line
 *  of usePosts' write), and after the second the walkthrough itself goes on, so there is no end here. */
function PracticeReview({ posts, toast, remind }) {
  const { client, data, goApp, tour } = usePortal();
  useTitle(TOUR.page.title);
  const [items] = useState(() => practicePosts(posts.today));
  const look = tour?.look;
  const onPos = useCallback((p) => { if (p) look?.(p.i); }, [look]);
  const home = useCallback(() => goApp('/', { replace: true }), [goApp]);
  const who = posts.client || { displayName: data?.look?.short || client.business || '', logoUrl: data?.look?.logo || client.logoUrl || '' };
  return <ReviewScreen items={items} client={who} decide={posts.decide} onDone={home} onEmpty={home} onPos={onPos} toast={toast} today={posts.today} remind={remind} />;
}

/** One post. */
function OnePost({ posts, id, toast }) {
  const { go } = usePortal();
  const { item, ui, setUi } = posts;
  useTitle(item?.kind === 'ad' ? C().kinds.ad : C().post.title);
  if (posts.itemState === 'loading') return <Skeleton kind="post" />;
  if (posts.itemState === 'error') return <Failed onRetry={posts.retry} />;
  if (!item) return <ErrorBox title={C().toast.stale} body={C().empty.gone} onRetry={() => go('/posts', { replace: true })} action={C().review.backPosts} />;
  const ticks = ui.ticks?.[id];
  return (
    <PostPage key={id} item={item} client={posts.client} today={posts.today} decide={posts.decide} toast={toast} ticks={ticks}
      onTick={(step) => setUi(was => ({ ticks: { ...was.ticks, [id]: { ...was.ticks?.[id], [step]: true } } }))} onReview={(it) => { setUi({ startAt: it.id }); go('/posts/review'); }} />
  );
}

/** Your ideas. */
function IdeasPage({ posts, onSuggest }) {
  useTitle(C().posts.ideas);
  return <IdeasScreen suggestions={posts.suggestions} onAdd={onSuggest} />;
}

const LOADING = { posts: 'posts', 'posts-review': 'review', post: 'post', 'posts-ideas': 'ideas' };

/**
 * @param {object} p
 * @param {'posts'|'posts-review'|'post'|'posts-ideas'|'posts-practice'} [p.screen]
 * @param {string} [p.id] the post, for the 'post' screen
 */
export default function PostsScreens({ screen = 'posts', id = '' }) {
  const { api, plannerApi, bizId, readOnly = false, inert, toast: kit, reload, signIn, byId, pulls = 0, tour } = usePortal();
  const [suggesting, setSuggesting] = useState(''); // '' | 'real' | 'practice', said the moment the sheet opens
  const toast = useCallback((text, tone = '') => (tone === 'error' ? kit.error : tone === 'info' ? kit.info : kit.success)(text), [kit]);
  /* A decision landed: the count in the menu and on Home follow, quietly. */
  const posts = usePosts({ api: plannerApi || plannerOf(api), biz: bizId || bizOf(api), readOnly, inert, onSignIn: signIn || reload, onChange: reload, post: screen === 'post' ? id : '' });
  /* A pull on the page reads the posts again too, not only the portal around them. */
  const pulled = useRef(pulls); const { load } = posts;
  useEffect(() => { if (pulled.current !== pulls) { pulled.current = pulls; load(); } }, [pulls, load]);
  /* "I'll remind you when it's time" is said only while a ping would really come: alerts on for this account, and that switch on. */
  const remind = posts.client?.alerts?.today !== false && Number(byId?.notifications?.devices) > 0;
  /* What they typed in a sheet here is kept until it is sent, like the portal's own sheets (map row X22): one draft per business, and
     for a change one per post. */
  const door = doorOf(plannerApi || plannerOf(api), bizId || bizOf(api));
  const typed = (name) => { const key = `${door}|${name}`; const m = memo('typed'); return { draft: m.get(key) || null, onDraft: (v) => { m.set(key, v); }, sent: () => { m.delete(key); } }; };
  const practice = suggesting === 'practice';
  const idea = typed('idea');
  const suggest = async (fields) => {
    const r = await posts.suggest(practice ? { ...fields, id: PRACTICE.idea } : fields);
    if (r === 'practice') return true; // the walkthrough says what it was for
    if (r === true) { idea.sent(); toast(C().toast.ideaSent); }
    return r;
  };
  const styles = useMemo(() => plannerStyles + screenStyles + reviewStyles + lcStyles + postsStyles, []);
  /* Review opened on older memory with nothing waiting asks before it says so; once it is open it stays open to its end. */
  const opened = useRef(false);
  if (posts.state === 'ready' && (posts.queue.length > 0 || posts.fresh)) opened.current = true;
  const ready = posts.state === 'ready' && (screen !== 'posts-review' || opened.current);
  const props = { posts, toast, remind, id, typed, onSuggest: () => setSuggesting(tour?.opens('idea') ? 'practice' : 'real') };
  let body;
  if (screen === 'posts-practice') body = <PracticeReview {...props} />; // its posts are here already
  else if (posts.state === 'error' || posts.state === 'dead') body = <Failed onRetry={posts.retry} />;
  else if (!ready) body = <Skeleton kind={LOADING[screen] || 'posts'} />;
  else if (screen === 'posts-review') body = <ReviewPage {...props} />;
  else if (screen === 'post') body = <OnePost key={id} {...props} />;
  else if (screen === 'posts-ideas') body = <div className="pl-screen"><IdeasPage {...props} /></div>;
  else body = <PostsPage {...props} />;
  return (
    <PlaceCtx.Provider value={PLACE}>
      <div className="pl pl-in" data-page="posts" data-screen={screen} data-state={posts.state}>{body}</div>
      {suggesting && <IdeaSheet onSend={suggest} onClose={() => setSuggesting('')} practice={practice} onPhotos={readOnly ? () => inert?.('upload') : null} draft={practice ? null : idea.draft} onDraft={practice ? null : idea.onDraft} />}
      <style>{styles}</style>
    </PlaceCtx.Provider>
  );
}
