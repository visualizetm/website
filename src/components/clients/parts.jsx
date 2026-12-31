import { Icon, Pill, StageBar } from '../../ui';
import { COPY } from '../../shared/copy';
import { money } from '../../shared/format';
import { parseDate, dayKey } from '../../shared/dates';
import { RED_DAYS } from '../../lib/clientStanding';
import { safeHref } from '../../lib/safeUrl';

/* The lines a client is made of on the cards, the rows, the table, the quick look and the record (desktop job, Part 4). Every value is
 * already in `clientFacts`; nothing here works a number out. */
const C = COPY.clients;
export const LEVEL_TONE = { fine: 'booked', yellow: 'new', red: 'danger' };

/** Something Rob has not set yet, in yellow with its own mark, so the color is never the only sign. */
export const WarnLine = ({ text }) => <span className="cl-line is-warn"><Icon icon="AlertTriangle" size={14} /><span>{text}</span></span>;

const dueWord = (iso, now) => {
  const d = parseDate(iso); if (!d) return '';
  const days = Math.round((new Date(`${dayKey(d)}T12:00:00`) - new Date(`${dayKey(new Date(now))}T12:00:00`)) / 864e5);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).replace(' ', '\u00a0'); // never parted over two lines
};
/** "Send the first design, today", "Send the first design, late since Dec 25" or the yellow "No next step set". */
export function NextLine({ next, now = Date.now() }) {
  if (!next) return <WarnLine text={C.noNext} />;
  return <span className={`cl-line${next.late ? ' is-late' : ''}`}><Icon icon="ArrowRight" size={14} /><span>{next.label}{next.dueAt && <>, <span className="cl-due">{next.late ? 'late since ' : ''}{dueWord(next.dueAt, now)}</span></>}</span></span>;
}
/** "Site Care, $100 a month" or the yellow "Set what they pay". */
export const PayLine = ({ monthly }) => (monthly.unset ? <WarnLine text={C.setPay} /> : <span className="cl-pay">{monthly.label}, <b>{C.aMonth(money(monthly.amount))}</b></span>);
export const SocialTag = () => <Pill tone="progress" label={C.social} size="sm" icon={false} />;
/** "$600, late" or nothing owed. */
export const owesText = (owes) => (owes.amount > 0 ? `${money(owes.amount)}${owes.late ? ', late' : ''}` : 'Nothing');
export const MoneyLine = ({ owes }) => <p className={owes.amount > 0 ? `cl-money${owes.late ? ' is-late' : ''}` : 'cl-none'}>{owes.amount > 0 ? <>Owes <b>{owesText(owes)}</b></> : C.owesNothing}</p>;
export const OwesValue = ({ owes }) => <span className={owes.amount > 0 ? (owes.late ? 'cl-owes is-late' : 'cl-owes') : 'cl-none'}>{owesText(owes)}</span>;
export const lastText = (f) => f.last?.text.replace(/ (\d+)$/, '\u00a0$1') || C.never; // the month and its day never part

/** How long since they talked: the words and a bar that is full at 90 days, in the level's color. */
export function QuietMeter({ quiet }) {
  const share = quiet.days === null ? 1 : Math.min(1, quiet.days / RED_DAYS);
  return (
    <span className="cl-quiet" data-level={quiet.level} style={{ '--cl-level': `var(--v-status-${LEVEL_TONE[quiet.level]}-solid)` }}>
      <span className="cl-quiet-text">{quiet.text}</span>
      <span className="cl-quiet-bar" aria-hidden="true"><span style={{ width: `${Math.max(4, Math.round(share * 100))}%` }} /></span>
    </span>
  );
}
/** Up to four pictures of their posts. */
export const PostPics = ({ posts }) => (posts.show.length ? <span className="cl-posts-pics" aria-hidden="true">{posts.show.map(p => <span key={p._id} className="cl-posts-pic img-fit"><img src={safeHref(p.imageUrl)} alt="" loading="lazy" decoding="async" width={48} height={60} /></span>)}</span> : null);
/** The pictures and how many wait on them and are approved. */
export function PostsLine({ posts }) {
  if (!posts.waiting && !posts.approved) return null;
  return (
    <span className="cl-posts">
      <PostPics posts={posts} />
      <span className="cl-posts-n">{C.postCounts(posts.waiting, posts.approved)}</span>
    </span>
  );
}
/** The job open now with its stage bar, or the last one. */
export const JobLine = ({ f }) => (f.job ? <><p className="cl-jobname">{f.job.name}</p><StageBar n={f.job.n} of={f.job.of} text={f.job.text} /></> : <p className="cl-none">{f.lastJob ? C.lastJob(f.lastJob) : C.noLastJob}</p>);
/** One labelled fact: a small name over its value. */
export const Fact = ({ label, children }) => <div className="cl-fact"><dt>{label}</dt><dd>{children}</dd></div>;
