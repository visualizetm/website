import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useHead } from '../marketing/useHead';
import { COPY } from '../shared/copy';
import { tokenStyles } from '../ui/tokens';
import useMediaQuery from '../ui/useMediaQuery';
import { TopBar, TabBar, Toast, Skeleton, ErrorBox } from '../components/planner/parts';
import { plannerStyles } from '../components/planner/styles';
import HomeScreen from '../components/planner/Home';
import CalendarView from '../components/planner/Calendar';
import IdeasScreen, { IdeaSheet } from '../components/planner/Ideas';
import ReviewScreen, { reviewStyles } from '../components/planner/Review';
import PostPage from '../components/planner/PostPage';
import { screenStyles } from '../components/planner/screenStyles';
import AlertsSheet, { alertsStyles } from '../components/planner/Alerts';
import { lcStyles } from '../components/planner/lc.styles';
import usePosts from '../clientapp/posts/usePosts';
import Settings01 from '@untitled-ui/icons-react/build/esm/Settings01';

/* The client's planner on its own (Planner v2), for a client with no portal, and for Rob's preview of it. A client with a portal has
 * the same screens as the Posts page of that portal (src/clientapp/posts/). It looks and works like Rob's CRM, tailored to content:
 * the --v-* token set (dark only), a top bar and the floating glass tab bar.
 *
 * This file keeps the routing and the shell; the screens are in src/components/planner/, the one read and the one write in
 * src/clientapp/posts/usePosts.js and their pure logic in src/lib/plannerView.js.
 *
 * Less Clutter: three tabs (Home, Review, Calendar) and the + (Suggest an idea, a sheet). Review is a focused screen, so its tab
 * opens it; Ads are a segment of Calendar; Alerts and Your ideas are reached from Settings (the gear on Home).
 *   ?tab=home|calendar         the two tab roots (?tab=plan and ?tab=posts open Calendar, ?tab=ads Calendar on Ads,
 *                              ?tab=ideas Your ideas)
 *   ?seg=ads                   Calendar on its Ads segment
 *   ?review=1&at=<id>          Review, focused: one post at a time, from that post
 *   ?post=<id>                 a post page, focused, whatever month it is in
 *   ?ideas=1                   Your ideas, focused
 *   ?day=YYYY-MM-DD            Calendar on that day
 *
 * A focused screen is pushed as a real history entry, so the phone's Back
 * and the top bar's Back are the same step; a cold open of one (a link, a
 * reload) backs to its tab root instead of leaving the page.
 *
 * api/planner.js cannot tell a planner that was switched off from one that never was: both are the same 404, so this page has one
 * dead end and never implies a link was ever good. Everything here is a read plus four writes: approve, ask for a change, I posted
 * it, and an idea. The copy speaks as Rob. */

/* The client app (client app job): the page reads and writes its own client's door, /api/planner, which finds the client by
 * the vz_client cookie, never by a token in the URL. `api` is that door; a 401 means this device is not signed in, and
 * onSignIn takes the client to the sign in. `back` is the panel's home when the client has a portal too. */
/* readOnly: Rob's read only preview on the admin host: the same screens from the same answer with no write control (no bell, no
 * approve or change bar, no Post it, no idea composer). */
export default function Planner({ api = '/api/planner', onSignIn, back: panelHome = '', settingsHref = '', readOnly = false, textRob = '' }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const C = COPY.planner;
  const wide = useMediaQuery('(min-width: 1024px)');

  /* Old links land on the screen they became: plan and posts are Calendar, ads is Calendar on Ads, ideas is Your ideas. */
  const rawTab = params.get('tab');
  const tab = ['plan', 'posts', 'ads', 'calendar'].includes(rawTab) ? 'calendar' : 'home';
  const seg = rawTab === 'ads' || params.get('seg') === 'ads' ? 'ads' : 'posts';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') || '') ? params.get('day') : '';
  const postId = params.get('post') || '';
  const reviewing = params.get('review') === '1';
  const ideasOpen = params.get('ideas') === '1' || rawTab === 'ideas';
  const focused = reviewing || !!postId || ideasOpen;

  const [signedOut, setSignedOut] = useState(false);
  const [toast, setToast] = useState('');
  const posts = usePosts({ api, readOnly, post: postId, onSignIn: onSignIn || (() => setSignedOut(true)) });
  const { client, all, queue, today, ui, setUi, setMonth } = posts;
  const opened = useRef(false);
  const [pos, setPos] = useState(null); // Review mode's "2 of 3", reported by the screen
  const [alertsOpen, setAlertsOpen] = useState(false); // Settings (the gear)
  const [ideaOpen, setIdeaOpen] = useState(false); // the + (Suggest an idea)
  const portal = panelHome;

  useHead({ title: 'Your planner | Visualize.', description: 'Your posts, ads and ideas for the month.', noindex: true });

  /* A link to a day opens the Calendar's month on it. */
  useEffect(() => { if (day) { setMonth(day.slice(0, 7)); setUi({ day, view: 'month' }); } }, [day, setMonth, setUi]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  /* Navigation. A tab is a replace (tabs are siblings); a focused screen is a push, carrying state.pl so Back knows it can step back. */
  const openReviewRef = useRef(null);
  const pickTab = useCallback((t) => {
    if (t === 'review') { openReviewRef.current?.(); return; }
    setParams(t === 'home' ? {} : { tab: t }, { replace: true });
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { /* old browsers */ }
  }, [setParams]);
  const rootParams = useCallback(() => ({ ...(tab !== 'home' ? { tab } : {}), ...(seg === 'ads' ? { seg } : {}) }), [tab, seg]);
  const push = useCallback((extra) => {
    setParams({ ...rootParams(), ...extra }, { state: { pl: true } });
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { /* old browsers */ }
  }, [setParams, rootParams]);
  const openPost = useCallback((item) => push({ post: item.id }), [push]);
  const openReview = useCallback(() => push({ review: '1' }), [push]);
  const reviewOne = useCallback((item) => push({ review: '1', at: item.id }), [push]);
  openReviewRef.current = openReview;
  const openIdeas = useCallback(() => push({ ideas: '1' }), [push]);
  const onUi = useCallback((patch) => {
    setUi(patch);
    if (patch.seg) setParams(patch.seg === 'ads' ? { tab: 'calendar', seg: 'ads' } : { tab: 'calendar' }, { replace: true });
  }, [setUi, setParams]);
  const back = useCallback(() => {
    if (location.state?.pl) navigate(-1);
    else setParams(rootParams(), { replace: true });
  }, [location.state, navigate, setParams, rootParams]);
  const home = useCallback(() => setParams({}, { replace: true }), [setParams]);

  /* Escape on a computer is Back on a focused screen (a sheet takes Escape first and stops it). */
  useEffect(() => {
    if (!focused) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focused, back]);

  const suggest = useCallback(async (fields) => {
    const r = await posts.suggest(fields);
    if (r === true) setToast(C.toast.ideaSent);
    return r;
  }, [posts, C]);
  const openIdea = () => setIdeaOpen(true);
  const onTick = (id) => setUi({ ticks: { ...ui.ticks, [postId]: { ...ui.ticks?.[postId], [id]: true } } });

  if (posts.state === 'dead' || signedOut) {
    return (
      <div className="pl lay-root" data-v-type="crm" data-chrome="focused">
        <div className="pl-main">
          <div className="pl-dead pl-screen">
            <h1 className="pl-h1">{C.dead.title}</h1>
            <p className="pl-lead">{C.dead.body} <a href={`mailto:${C.dead.email}`}>{C.dead.email}</a></p>
          </div>
        </div>
        <style>{tokenStyles + plannerStyles + screenStyles}</style>
      </div>
    );
  }

  const ready = posts.state === 'ready';
  const item = posts.item;
  /* What the top bar says on a focused screen. */
  const focusTitle = reviewing ? C.review.title : ideasOpen ? C.settings.ideas : item?.kind === 'ad' ? (item.ad?.name || C.kinds.ad) : C.post.title;
  /* Review opened on older memory with nothing waiting asks before it says so; once it is open it stays open to its end. */
  if (!reviewing) opened.current = false;
  else if (ready && (queue.length > 0 || posts.fresh)) opened.current = true;
  const reviewReady = ready && opened.current;
  const waitingPost = !!postId && !reviewing && posts.itemState === 'loading';
  const skeleton = reviewing ? (posts.state === 'loading' || (ready && !reviewReady)) && 'review' : waitingPost ? 'post' : posts.state === 'loading' && (tab === 'home' ? 'home' : 'list');

  return (
    <div className="pl lay-root" data-v-type="crm" data-chrome={focused ? 'focused' : 'tabs'} data-bar={reviewing && ready ? '1' : undefined}>
      <TopBar client={client} focused={focused} title={reviewing && ready && pos ? C.review.of(pos.i, pos.n) : focusTitle} onBack={back} portal={portal} close={reviewing}
        right={!focused && ready && !readOnly && tab === 'home' ? <button type="button" className="pl-iconbtn pl-gear" onClick={() => setAlertsOpen(true)} aria-label={C.settingsOpen} aria-haspopup="dialog"><Settings01 width={20} height={20} aria-hidden="true" /></button> : null} />
      <div className="pl-main" id="pl-main">
        {skeleton && <Skeleton kind={skeleton} />}
        {posts.state === 'error' && <ErrorBox onRetry={posts.retry} />}
        {reviewReady && reviewing && (
          <ReviewScreen key="review" items={all} client={client} decide={readOnly ? null : posts.decide} onDone={home} onEmpty={home} onPos={setPos} toast={setToast} today={today} remind={client?.alerts?.today !== false} startAt={params.get('at') || ''} />
        )}
        {ready && !reviewing && postId && !waitingPost && (
          item
            ? <PostPage key={postId} item={item} client={client} today={today} decide={readOnly ? null : posts.decide} toast={setToast} onReview={reviewOne} ticks={ui.ticks?.[postId]} onTick={onTick} />
            : <div className="pl-screen">{posts.itemState === 'gone' ? <ErrorBox title={C.toast.stale} body={C.empty.gone} onRetry={back} action={C.back} /> : <ErrorBox title={C.fail.title} body={C.fail.body} onRetry={posts.retry} />}</div>
        )}
        {ready && ideasOpen && !reviewing && !postId && <div className="pl-screen" key="ideas"><IdeasScreen suggestions={posts.suggestions} onAdd={readOnly ? null : openIdea} /></div>}
        {ready && !focused && (
          <div className="pl-screen" key={tab}>
            {tab === 'home' && <HomeScreen client={client} items={all} queue={queue} today={today} day={ui.weekDay || ''} onDay={(weekDay) => setUi({ weekDay })} onReview={openReview} onOpen={openPost} />}
            {tab === 'calendar' && <CalendarView heading="h1" items={posts.items} month={posts.month} monthState={posts.monthState} today={today} wide={wide} ui={{ ...ui, seg }} onUi={onUi} onShift={posts.shift} onOpen={openPost} onRetry={posts.retry} />}
          </div>
        )}
      </div>
      <TabBar tab={tab} onPick={pickTab} needs={queue.length} hidden={focused || !ready} onAdd={readOnly ? null : () => setIdeaOpen(true)} />
      {ideaOpen && ready && !readOnly && <IdeaSheet onSend={suggest} onClose={() => setIdeaOpen(false)} />}
      <Toast text={toast} />
      {alertsOpen && ready && <AlertsSheet alerts={client?.alerts || { review: true, today: true, ideas: true }} send={posts.write} onClose={() => setAlertsOpen(false)} settingsHref={settingsHref} onIdeas={openIdeas} textRob={textRob} onAlerts={posts.setAlerts} />}
      <style>{tokenStyles + plannerStyles + screenStyles + reviewStyles + alertsStyles + lcStyles}</style>
    </div>
  );
}
