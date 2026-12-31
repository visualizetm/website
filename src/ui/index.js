/* The Visualize component kit. Screens import from '../ui' only.
 * uiStyles is the single stylesheet: tokens + every component, injected once
 * by each app shell (AdminApp, AdminCalls) via <style>{uiStyles}</style>. */
import { tokenStyles } from './tokens';
import PageShell, { pageShellStyles } from './PageShell';
import ScrollArea, { scrollAreaStyles } from './ScrollArea';
import StickyFooterBar, { stickyFooterBarStyles } from './StickyFooterBar';
import Stack, { stackStyles } from './Stack';
import Row, { rowStyles } from './Row';
import Grid, { gridStyles } from './Grid';
import Section, { sectionStyles } from './Section';
import Divider, { dividerStyles } from './Divider';
import Card, { cardStyles } from './Card';
import StatCard, { statCardStyles } from './StatCard';
import IconTile, { iconTileStyles } from './IconTile';
import Pill, { pillStyles } from './Pill';
import Badge, { badgeStyles } from './Badge';
import Avatar, { avatarStyles, initialsOf } from './Avatar';
import EmptyState, { emptyStateStyles } from './EmptyState';
import NoResults from './NoResults';
import SwipeRow, { swipeRowStyles } from './SwipeRow';
import TaskRow, { taskRowStyles } from './TaskRow';
import ErrorState, { errorStateStyles, useRetry } from './ErrorState';
import ErrorBoundary, { errorBoundaryStyles } from './ErrorBoundary';
import useOnline from './useOnline';
import ListRow, { listRowStyles } from './ListRow';
import Button, { buttonStyles } from './Button';
import IconButton, { iconButtonStyles } from './IconButton';
import CollapsiblePane, { collapsiblePaneStyles } from './CollapsiblePane';
import WorkspaceSwitcher, { workspaceSwitcherStyles } from './WorkspaceSwitcher';
import OverviewStrip, { overviewStripStyles } from './OverviewStrip';
import PageHeader, { pageHeaderStyles } from './PageHeader';
import FunnelBar, { funnelBarStyles } from './FunnelBar';
import BarChart, { chartStyles } from './BarChart';
import LineChart from './LineChart';
import DonutChart from './DonutChart';
import QrCode, { qrCodeStyles } from './QrCode';
import Chip, { ChipGroup, chipStyles } from './Chip';
import FieldShell, { fieldShellStyles } from './FieldShell';
import Input from './Input';
import Textarea from './Textarea';
import Select, { selectStyles } from './Select';
import InlineEdit, { inlineEditStyles } from './InlineEdit';
import Toggle, { toggleStyles } from './Toggle';
import Checkbox, { checkboxStyles } from './Checkbox';
import RoundCheck, { roundCheckStyles } from './RoundCheck';
import SegmentedControl, { segmentedControlStyles } from './SegmentedControl';
import Tabs, { tabsStyles } from './Tabs';
import Table, { tableStyles } from './Table';
import { leadCardStyles } from './leadCard.styles';
import { leadHistoryStyles, leadNotesStyles, playbookStyles, leadFormStyles, leadDetailStyles, clientStyles } from './lead.styles';
import Collapsible, { collapsibleStyles } from './Collapsible';
import Sheet, { sheetStyles } from './Sheet';
import Modal, { modalStyles } from './Modal';
import ConfirmDialog, { useConfirm } from './ConfirmDialog';
import ToastProvider, { ToastHost, useToast, toastStyles } from './Toast';
import Tooltip, { tooltipStyles } from './Tooltip';
import Popover, { popoverStyles } from './Popover';
import Menu, { menuStyles } from './Menu';
import SkeletonBlock, { SkeletonText, SkeletonCircle, skeletonStyles } from './Skeleton';
import Stagger, { staggerStyles } from './Stagger';
import Reveal, { revealStyles } from './Reveal';
import ProgressRing, { progressRingStyles } from './ProgressRing';
import ProgressBar, { progressBarStyles } from './ProgressBar';
import Spinner, { spinnerStyles } from './Spinner';
import Fab, { fabStyles } from './Fab';
import FilterSheet, { filterSheetStyles, filterCount } from './FilterSheet';
import HoldMenu, { holdMenuStyles } from './HoldMenu';
import ListBar, { listBarStyles } from './ListBar';
import LogoTile, { logoTileStyles } from './LogoTile';
import FilterBar, { filterBarStyles } from './FilterBar';
import StageBar, { stageBarStyles } from './StageBar';
import QuickLook, { quickLookStyles, LOOK_INLINE, PANE_INLINE } from './QuickLook';
import Logo, { logoStyles } from './Logo';
import { logoSrc, logoSize, LOGO_VARIANTS } from './logo.data';
import LogoSpinner from './LogoSpinner';
import RecordSkeleton, { recordSkeletonStyles } from './RecordSkeleton';
import { durationMs, motionReduced } from './motion';
import useDelayedLoading from './useDelayedLoading';
import useOptimisticPatch from './useOptimisticPatch';
import useMediaQuery, { DESKTOP_QUERY, HOVER_QUERY } from './useMediaQuery';
import useFocusTrap from './useFocusTrap';
import useScrollLock from './useScrollLock';
import { Icon, iconFor, addIcons, loadIcons } from './Icon';
import { ICONS } from './icons';
import { entryOf, toneOf, resolveSemantic, addSemantics, TONES } from './semantic';

export const uiStyles = [
  tokenStyles, pageShellStyles, scrollAreaStyles, stickyFooterBarStyles,
  stackStyles, rowStyles, gridStyles, sectionStyles, dividerStyles,
  skeletonStyles, cardStyles, statCardStyles, iconTileStyles, pillStyles, badgeStyles, avatarStyles,
  emptyStateStyles, swipeRowStyles, taskRowStyles, errorStateStyles, errorBoundaryStyles, listRowStyles,
  spinnerStyles, logoStyles, buttonStyles, iconButtonStyles, fabStyles, filterSheetStyles, holdMenuStyles, listBarStyles, logoTileStyles, filterBarStyles, stageBarStyles, collapsiblePaneStyles, workspaceSwitcherStyles, overviewStripStyles, pageHeaderStyles, funnelBarStyles, chartStyles, qrCodeStyles, chipStyles, fieldShellStyles, selectStyles, inlineEditStyles,
  toggleStyles, checkboxStyles, roundCheckStyles, segmentedControlStyles, tabsStyles, tableStyles,
  sheetStyles, quickLookStyles, modalStyles, toastStyles, tooltipStyles, popoverStyles, menuStyles,
  staggerStyles, revealStyles, progressRingStyles, progressBarStyles, recordSkeletonStyles, leadCardStyles, leadHistoryStyles, leadNotesStyles, playbookStyles, leadFormStyles, leadDetailStyles, clientStyles, collapsibleStyles,
].join('\n');

export {
  PageShell, ScrollArea, StickyFooterBar, Stack, Row, Grid, Section, Divider, CollapsiblePane, WorkspaceSwitcher, OverviewStrip, PageHeader, FunnelBar, BarChart, LineChart, DonutChart, QrCode,
  Card, StatCard, IconTile, Pill, Badge, Avatar, initialsOf, EmptyState, NoResults, SwipeRow, TaskRow, ErrorState, ErrorBoundary, ListRow,
  Button, IconButton, Fab, Chip, ChipGroup, FieldShell, Input, Textarea, Select, InlineEdit, Toggle, Checkbox, RoundCheck, SegmentedControl, Tabs, Table, Collapsible,
  Sheet, FilterSheet, filterCount, HoldMenu, ListBar, LogoTile, FilterBar, StageBar, QuickLook, LOOK_INLINE, PANE_INLINE, Modal, ConfirmDialog, useConfirm, ToastProvider, ToastHost, useToast, Tooltip, Popover, Menu,
  SkeletonBlock, SkeletonText, SkeletonCircle, RecordSkeleton, Stagger, Reveal, ProgressRing, ProgressBar, Spinner, Logo, LogoSpinner, logoSrc, logoSize, LOGO_VARIANTS, durationMs, motionReduced,
  useDelayedLoading, useOptimisticPatch, useMediaQuery, DESKTOP_QUERY, HOVER_QUERY, useFocusTrap, useScrollLock, useRetry, useOnline,
  Icon, ICONS, iconFor, addIcons, loadIcons, entryOf, toneOf, resolveSemantic, addSemantics, TONES,
};
