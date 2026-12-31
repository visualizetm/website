/* The record's pieces (UI simplification, part A). LeadDetail builds its
 * sections by mode from this registry: one component and one summary line
 * per section, all rendering from the same `rec` object. */
import CheckpointsSection, { checkpointsSummary } from './CheckpointsSection';
import MeetingSection, { meetingSummary } from './MeetingSection';
import PricingSection, { pricingSummary } from './PricingSection';
import MoneySection, { moneySummary } from './MoneySection';
import ProjectSection, { projectSummary } from './ProjectSection';
import FilesSection, { filesSummary } from './FilesSection';
import RetainerSection, { retainerSummary } from './RetainerSection';
import PlaybookSection, { playbookSummary } from './PlaybookSection';
import NotesSection, { notesSummary } from './NotesSection';
import HistorySection, { historySummary } from './HistorySection';
import DetailsSection, { detailsSummary } from './DetailsSection';
import TasksSection, { tasksSummary, tasksBar } from './TasksSection';
import ProfileSection, { profileSummary } from './ProfileSection';
import EmailsSection, { emailsSummary } from './EmailsSection';
import FormsSection, { formsSummary } from '../forms/BuilderSection';
import StickiesSection, { stickiesSummary } from './StickiesSection';

export { tasksSummary, tasksBar } from './TasksSection';
export { default as ProfileCard } from './ProfileCard';
export { default as ProfileSection } from './ProfileSection';
export { default as WorkspaceCards } from './WorkspaceCards';
export { default as ClientColumns } from './ClientColumns';
export { default as QuickActions } from './QuickActions';
export { StickyRows, meetingLine, STICKY_ICON } from './StickiesSection';

export { default as RecordHeader } from './RecordHeader';
export { default as NextActionStrip } from './NextActionStrip';
export { default as FactsGrid, AnglePara } from './FactsGrid';
export { default as SectionRows } from './SectionRows';
export { default as SocialsStrip } from './SocialsStrip';
export { checkpointAction, runKeyFor } from './checkpointAction';

export const SECTIONS = {
  checkpoints: { label: 'Checkpoints', Component: CheckpointsSection, summary: checkpointsSummary },
  meeting: { label: 'Meeting', Component: MeetingSection, summary: meetingSummary },
  pricing: { label: 'Pricing', Component: PricingSection, summary: pricingSummary },
  money: { label: 'Money', Component: MoneySection, summary: moneySummary },
  project: { label: 'Project', Component: ProjectSection, summary: projectSummary },
  files: { label: 'Files', Component: FilesSection, summary: filesSummary },
  retainer: { label: 'Retainer', Component: RetainerSection, summary: retainerSummary },
  playbook: { label: 'Playbook', Component: PlaybookSection, summary: playbookSummary },
  tasks: { label: 'Tasks', Component: TasksSection, summary: tasksSummary, bar: tasksBar },
  notes: { label: 'Notes', Component: NotesSection, summary: notesSummary },
  /* Stickies (stickies job): Rob's private notes on this record, listed only when it has one (sectionsFor). */
  stickies: { label: 'Stickies', Component: StickiesSection, summary: stickiesSummary },
  emails: { label: 'Emails', Component: EmailsSection, summary: emailsSummary },
  /* Custom forms: the client's forms and the Open requests card (src/components/forms/). */
  forms: { label: 'Forms', Component: FormsSection, summary: formsSummary },
  history: { label: 'History', Component: HistorySection, summary: historySummary },
  details: { label: 'Details', Component: DetailsSection, summary: detailsSummary },
  /* The client's full profile (client page workspace redesign): a pushed screen on a phone, a side panel on a computer, never a tab or a row. */
  profile: { label: 'Profile', Component: ProfileSection, summary: profileSummary },
};

/* Sections by mode, in tab order. Details is a phone row only; on a computer its facts sit under the header. */
export const SECTIONS_BY_MODE = {
  lead: ['playbook', 'tasks', 'emails', 'notes', 'history', 'details'],
  deal: ['checkpoints', 'meeting', 'pricing', 'money', 'emails', 'tasks', 'playbook', 'notes', 'history', 'details'],
  /* A client (workspace redesign): the facts live in the profile card and the Profile screen, the tasks in the Tasks card; the Tasks tab and row stay as a redirect to the Tasks screen. */
  client: ['project', 'forms', 'money', 'emails', 'files', 'retainer', 'notes', 'history', 'profile'],
};

/* Forms on every record (portal fixes, M2): a client has Forms in its sections; a business linked under an account (portal.homeId)
   gets them too whatever its stage, second after its first section.
   Stickies (stickies job) come in after Notes only when the record has one or more (law 3: empty facts do not render, so no tab, no
   row and no empty state without a note); `stickies` is that count. */
export function sectionsFor(mode, lead, stickies = 0) {
  const base = SECTIONS_BY_MODE[mode] || SECTIONS_BY_MODE.lead;
  const linked = !!(lead?.portal && typeof lead.portal === 'object' && lead.portal.homeId);
  const ids = linked && !base.includes('forms') ? [base[0], 'forms', ...base.slice(1)] : base;
  if (!(stickies > 0)) return ids;
  const at = ids.indexOf('notes');
  return at < 0 ? [...ids, 'stickies'] : [...ids.slice(0, at + 1), 'stickies', ...ids.slice(at + 1)];
}
