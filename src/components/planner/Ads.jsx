import { COPY } from '../../shared/copy';
import { adSentence, adTiles, adSpend, shortDate, longDate } from '../../lib/plannerView';
import { AD_PLACEMENTS } from '../../shared/semantics';

/* An ad's own facts (Planner v2, part 1 G; portal next, milestone 3), on its page: what it says, where it shows and who sees it, how
 * it is doing, and the budget with its spend bar only when I show the budget. I run every ad; the only thing a client answers is a
 * yes while it waits, and that is Review's. */
const placementNames = (ids = []) => ids.map(id => (AD_PLACEMENTS.find(p => p.id === id) || {}).label).filter(Boolean);

/** When an ad runs, in words: "Running since Dec 20", "Starts Mon, Jan 4", "Ran Dec 1 to Dec 14". */
export function adWhen(item) {
  const A = COPY.planner.ads;
  const ad = item?.ad || {};
  const start = ad.startDate || item?.date || '';
  if (item?.status === 'finished') return A.ran(shortDate(start), shortDate(ad.endDate));
  return item?.status === 'live' ? A.running(shortDate(start)) : A.starts(longDate(start));
}

const Block = ({ title, children }) => <section className="pl-quiet"><h2 className="pl-label">{title}</h2>{children}</section>;

/** The facts under an ad's picture. The words come first, the results next, the budget last. */
export function AdFacts({ item }) {
  const A = COPY.planner.ads;
  const ad = item.ad || {};
  const line = adSentence(ad);
  const tiles = adTiles(ad);
  const spend = adSpend(ad);
  const shown = A.shown(placementNames(ad.placements).join(', '), ad.buttonText);
  const live = item.status === 'live';
  return (
    <>
      {item.caption && <Block title={A.says}><p className="pl-words">{item.caption}</p></Block>}
      {(shown || ad.audience) && <Block title={A.audience}>{ad.audience && <p className="pl-words">{ad.audience}</p>}{shown && <p className="pl-muted">{shown}</p>}</Block>}
      {(tiles.length > 0 || line || live) && (
        <Block title={A.results}>
          {tiles.length > 0 && <div className="pl-tiles">{tiles.map(t => <div key={t.id} className="pl-tile"><span className="pl-tile-n">{t.text}</span><span className="pl-tile-l">{t.label}</span></div>)}</div>}
          {line ? <p className="pl-adline">{line}</p> : <p className="pl-muted">{A.noResults}</p>}
        </Block>
      )}
      {spend && (
        <Block title={A.budgetTitle}>
          <p className="pl-words">{A.budget(spend.budget)}. {A.spent(spend.spent, spend.budget)}.</p>
          <span className="pl-bar" role="progressbar" aria-label={A.spent(spend.spent, spend.budget)} aria-valuemin={0} aria-valuemax={spend.budget} aria-valuenow={Math.min(spend.spent, spend.budget)}><span className="pl-bar-fill" style={{ width: `${spend.pct}%` }} /></span>
        </Block>
      )}
    </>
  );
}
