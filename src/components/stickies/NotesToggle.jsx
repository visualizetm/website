import { IconButton } from '../../ui';
import { pinnedOf } from '../../lib/stickies';
import { COPY } from '../../shared/copy';
import { setNotesHidden, useScreen } from './screen';

/* The one control that hides every note on a computer's screen and brings them back (desktop job, part 6), in the top bar beside quick
 * add, there only while a note is pinned; Ctrl Shift H is the same. While they are hidden it says how many. Under 1100px the bar has no
 * room for it (it would push the counts onto a second line and the page down), so there it is the note's own menu and the tab on the
 * edge that brings them back, as on a phone (.skn in stickies.styles.js). */
export default function NotesToggle({ api }) {
  const { hidden } = useScreen();
  const n = pinnedOf(api?.items).length;
  if (!n) return null;
  const label = hidden ? `${COPY.stickies.showAll}, ${COPY.stickies.hidden(n)}` : COPY.stickies.hideAll;
  return <IconButton icon="StickerSquare" label={label} title={`${hidden ? COPY.stickies.showAll : COPY.stickies.hideAll} (Ctrl Shift H)`} onClick={() => setNotesHidden(!hidden)} badge={hidden ? n : undefined} tooltip={false} className="skn" data-sticky="toggle" />;
}
