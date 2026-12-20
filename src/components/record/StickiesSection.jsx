import StickerSquare from '@untitled-ui/icons-react/build/esm/StickerSquare';
import { ListRow, Button, Row } from '../../ui';
import { COPY } from '../../shared/copy';
import { fmtDate } from '../../shared/dates';
import { stickiesOf, colorOf, previewText, titleOf, attachedLine, stickyCount } from '../../lib/stickies';

/* Stickies on the record (stickies job, milestone 3): Rob's private notes on this lead or client. The section is listed only when the
 * record has one (law 3, empty facts do not render: no tab, no row and no empty state without a note); Add a sticky lives in the
 * record's overflow menu. Rows read the one list at the shell (`shell.stickiesApi`), the ones on a meeting first, each newest first
 * (stickiesOf), and a tap opens the one composer on that note. StickyRows is shared with the Meeting section and the Calendar. */

export const STICKY_ICON = StickerSquare;

/** The meeting half of attachedLine with the business taken off: "Wed, Dec 23 call", or "From the call on Dec 23" once that meeting
 *  moved, was cancelled or passed; '' for a note on no meeting. One rule, the one attachedLine keeps. */
export function meetingLine(s, lead, now = Date.now()) {
  if (!s?.meetingAt) return '';
  const t = attachedLine(s, lead, now);
  const i = t.indexOf(' · ');
  const rest = i < 0 ? '' : t.slice(i + 3);
  return rest ? rest[0].toUpperCase() + rest.slice(1) : '';
}

const notesOf = (rec) => stickiesOf(rec.shell?.stickiesApi?.items, rec.lead?._id);
export const stickiesSummary = (rec) => {
  const list = notesOf(rec);
  return list.length ? `${stickyCount(list.length)}, ${titleOf(list[0])}` : '';
};

/** The rows: a colour edge, the first line of the note and, on a meeting, which call. One real control per row (ListRow's stretched button). */
export function StickyRows({ notes, lead, onOpen, now = Date.now(), className = '' }) {
  if (!notes?.length) return null;
  return (
    <>
      <ul className={`rc-stk-list${className ? ` ${className}` : ''}`}>
        {notes.map(s => {
          const line = meetingLine(s, lead, now);
          const edited = fmtDate(s.updatedAt || s.createdAt);
          return (
            <li key={s._id}>
              <ListRow data-sticky-id={String(s._id)} data-color={colorOf(s)} className="rc-stk-row" chevron={false}
                title={previewText(s, 140) || COPY.stickies.emptyNote} subtitle={line || (edited ? `Edited ${edited}` : '')}
                aria-label={`Open note: ${titleOf(s)}`} onClick={() => onOpen(s)} />
            </li>
          );
        })}
      </ul>
      <style>{stickyRowsStyles}</style>
    </>
  );
}

export default function StickiesSection({ rec }) {
  const { lead, readOnly, shell } = rec;
  const api = shell?.stickiesApi;
  const notes = notesOf(rec);
  return (
    <div className="rc-group rc-stk" data-section="stickies">
      <StickyRows notes={notes} lead={lead} onOpen={(s) => api?.openSticky?.({ id: s._id })} />
      {!readOnly && api?.openSticky && <Row gap={1}><Button variant="ghost" size="md" icon={StickerSquare} onClick={() => api.openSticky({ leadId: lead._id })} className="rc-stk-add" data-sticky="add-record">{COPY.stickies.addSticky}</Button></Row>}
    </div>
  );
}

export const stickyRowsStyles = `
  .rc-stk-list { display: flex; flex-direction: column; gap: var(--v-space-2); width: 100%; margin: 0; padding: 0; list-style: none; }
  .rc-stk-row.v-lrow { border-left: 4px solid var(--v-sticky-yellow); }
  .rc-stk-row[data-color="pink"] { border-left-color: var(--v-sticky-pink); }
  .rc-stk-row[data-color="blue"] { border-left-color: var(--v-sticky-blue); }
  .rc-stk-row[data-color="green"] { border-left-color: var(--v-sticky-green); }
  .rc-stk-row[data-color="gray"] { border-left-color: var(--v-sticky-gray); }
`;
