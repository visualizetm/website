/* The kit's stylesheet for the client app (src/clientapp/): the tokens and only the parts a client's screens draw, in the order
 * ./index.js puts them, so the cascade is the same. uiStyles carries the lead cards, the tables and the charts too, about 16 KB a
 * phone would wait for and never use (docs/PORTAL-NEXT-PLAN-OPENING.md).
 *
 * A screen under src/clientapp/ that starts drawing another part of the kit adds that part's styles here, in the same place it has in
 * uiStyles. scripts/client-styles-test.mjs fails when one is missing, and names it. */
import { tokenStyles } from './tokens';
import { scrollAreaStyles } from './ScrollArea'; // the layout contract: .lay-card (every Card), .lay-overlay (every dialog), .lay-title
import { stackStyles } from './Stack';
import { skeletonStyles } from './Skeleton';
import { cardStyles } from './Card';
import { pillStyles } from './Pill';
import { badgeStyles } from './Badge';
import { avatarStyles } from './Avatar';
import { emptyStateStyles } from './EmptyState';
import { errorStateStyles } from './ErrorState';
import { errorBoundaryStyles } from './ErrorBoundary';
import { spinnerStyles } from './Spinner';
import { logoStyles } from './Logo';
import { buttonStyles } from './Button';
import { iconButtonStyles } from './IconButton';
import { fabStyles } from './Fab';
import { chipStyles } from './Chip';
import { fieldShellStyles } from './FieldShell';
import { toggleStyles } from './Toggle';
import { checkboxStyles } from './Checkbox';
import { segmentedControlStyles } from './SegmentedControl';
import { sheetStyles } from './Sheet';
import { modalStyles } from './Modal';
import { toastStyles } from './Toast';
import { tooltipStyles } from './Tooltip';
import { popoverStyles } from './Popover';
import { revealStyles } from './Reveal';
import { progressBarStyles } from './ProgressBar';

export const appUiStyles = [
  tokenStyles, scrollAreaStyles, stackStyles, skeletonStyles, cardStyles, pillStyles, badgeStyles, avatarStyles,
  emptyStateStyles, errorStateStyles, errorBoundaryStyles, spinnerStyles, logoStyles, buttonStyles, iconButtonStyles, fabStyles,
  chipStyles, fieldShellStyles, toggleStyles, checkboxStyles, segmentedControlStyles, sheetStyles, modalStyles, toastStyles,
  tooltipStyles, popoverStyles, revealStyles, progressBarStyles,
].join('\n');
