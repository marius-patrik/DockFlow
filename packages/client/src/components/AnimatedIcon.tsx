import { cn } from 'cn';
import {
  ArrowDown as StaticArrowDown,
  ArrowUp as StaticArrowUp,
  Bot as StaticBot,
  Brain as StaticBrain,
  Check as StaticCheck,
  ChevronDown as StaticChevronDown,
  ChevronLeft as StaticChevronLeft,
  ChevronRight as StaticChevronRight,
  ChevronsUpDown as StaticChevronsUpDown,
  ChevronUp as StaticChevronUp,
  Clock as StaticClock,
  Copy as StaticCopy,
  CornerDownLeft as StaticCornerDownLeft,
  Database as StaticDatabase,
  Download as StaticDownload,
  Earth as StaticEarth,
  Eye as StaticEye,
  EyeOff as StaticEyeOff,
  FilePenLine as StaticFilePenLine,
  FileText as StaticFileText,
  FolderOpen as StaticFolderOpen,
  FolderPlus as StaticFolderPlus,
  FolderTree as StaticFolderTree,
  GitBranch as StaticGitBranch,
  GitCommitHorizontal as StaticGitCommitHorizontal,
  GitPullRequest as StaticGitPullRequest,
  GripVertical as StaticGripVertical,
  Keyboard as StaticKeyboard,
  LayoutGrid as StaticLayoutGrid,
  List as StaticList,
  Lock as StaticLock,
  LogOut as StaticLogOut,
  MapPin as StaticMapPin,
  Maximize as StaticMaximize,
  Maximize2 as StaticMaximize2,
  MessageSquare as StaticMessageSquare,
  Minimize as StaticMinimize,
  PanelLeftClose as StaticPanelLeftClose,
  PanelLeftOpen as StaticPanelLeftOpen,
  Play as StaticPlay,
  Plus as StaticPlus,
  Redo as StaticRedo,
  RefreshCw as StaticRefreshCw,
  RotateCcw as StaticRotateCcw,
  Search as StaticSearch,
  Send as StaticSend,
  Settings as StaticSettings,
  Sparkles as StaticSparkles,
  SquarePen as StaticSquarePen,
  Terminal as StaticTerminal,
  Undo as StaticUndo,
  Upload as StaticUpload,
  Workflow as StaticWorkflow,
  X as StaticX,
} from 'lucide-react';
import type { ComponentType, CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react';
import { siGithub } from '@/lib/brand-icons';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';
import { lazyAnimatedIcon } from './lazy-animated-icon';

/** lucide-react dropped brand glyphs; static GitHub uses Simple Icons. */
function StaticGithub({ size, className, style }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      data-icon=""
      className={cn(
        !/(?:^|[\s:])(?:size-|[hw]-)/.test(className ?? '') && iconSizeTokenClass(size),
        className,
      )}
      style={{ fill: 'currentColor', ...style }}
      aria-hidden="true"
    >
      <path d={siGithub.path} />
    </svg>
  );
}

export interface AnimatedIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

export interface IconProps {
  size?: number;
  className?: string;
  strokeWidth?: number | string;
  animateOnHover?: boolean;
  'aria-hidden'?: boolean | 'true' | 'false';
  style?: CSSProperties;
}

export type RawAnimatedIcon = ForwardRefExoticComponent<
  {
    size?: number;
    animateOnHover?: boolean;
    className?: string;
  } & RefAttributes<AnimatedIconHandle>
>;

export const TRIGGER_SELECTOR =
  'button, a, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], ' +
  '[role="menuitemradio"], [role="option"], [role="tab"], .group, [data-icon-hover]';

/** Tailwind size utilities that should drive the svg size via the wrapper.
 *  Also matches variant-prefixed utilities (`group-data-[…]:size-4`);
 *  `max-w-`/`min-h-` don't match because the letter follows a `-`. */
export const SIZE_CLASS = /(?:^|[\s:])(?:size-|[hw]-)/;

export const iconSetListeners = new Set<() => void>();

export const wrappedIconCache = new Map<string, ComponentType<IconProps>>();

export const ArrowDown = lazyAnimatedIcon('ArrowDown', StaticArrowDown, 'ArrowDown');

export const ArrowUp = lazyAnimatedIcon('ArrowUp', StaticArrowUp, 'ArrowUp');

export const Bot = lazyAnimatedIcon('Bot', StaticBot, 'Bot');

export const Brain = lazyAnimatedIcon('Brain', StaticBrain, 'Brain');

export const Check = lazyAnimatedIcon('Check', StaticCheck, 'Check');

export const ChevronRight = lazyAnimatedIcon('ChevronRight', StaticChevronRight, 'ChevronRight');

export const ChevronsUpDown = lazyAnimatedIcon(
  'ChevronsUpDown',
  StaticChevronsUpDown,
  'ChevronsUpDown',
);

export const Clock = lazyAnimatedIcon('Clock', StaticClock, 'Clock');

export const Copy = lazyAnimatedIcon('Copy', StaticCopy, 'Copy');

export const Database = lazyAnimatedIcon('Database', StaticDatabase, 'Database');

export const Download = lazyAnimatedIcon('Download', StaticDownload, 'Download');

export const Earth = lazyAnimatedIcon('Earth', StaticEarth, 'Earth');

export const FolderOpen = lazyAnimatedIcon('FolderOpen', StaticFolderOpen, 'FolderOpen');

export const FolderPlus = lazyAnimatedIcon('FolderPlus', StaticFolderPlus, 'FolderPlus');

export const GitBranch = lazyAnimatedIcon('GitBranch', StaticGitBranch, 'GitBranch');

export const GripVertical = lazyAnimatedIcon('GripVertical', StaticGripVertical, 'GripVertical');

export const Keyboard = lazyAnimatedIcon('Keyboard', StaticKeyboard, 'Keyboard');

export const LayoutGrid = lazyAnimatedIcon('LayoutGrid', StaticLayoutGrid, 'LayoutGrid');

export const Lock = lazyAnimatedIcon('Lock', StaticLock, 'Lock');

/** Exact glyph; lucide-animated names it LogoutIcon. */
export const LogOut = lazyAnimatedIcon('LogOut', StaticLogOut, 'LogOut');

export const MapPin = lazyAnimatedIcon('MapPin', StaticMapPin, 'MapPin');

export const Maximize = lazyAnimatedIcon('Maximize', StaticMaximize, 'Maximize');

export const Maximize2 = lazyAnimatedIcon('Maximize2', StaticMaximize2, 'Maximize2');

export const MessageSquare = lazyAnimatedIcon(
  'MessageSquare',
  StaticMessageSquare,
  'MessageSquare',
);

export const Minimize = lazyAnimatedIcon('Minimize', StaticMinimize, 'Minimize');

/** lucide-animated has no plain PanelLeft/PanelRight; the Open pair is
 *  the animated sidebar-toggle glyph for each side. */
export const PanelLeftOpen = lazyAnimatedIcon(
  'PanelLeftOpen',
  StaticPanelLeftOpen,
  'PanelLeftOpen',
);

export const Play = lazyAnimatedIcon('Play', StaticPlay, 'Play');

export const Plus = lazyAnimatedIcon('Plus', StaticPlus, 'Plus');

export const Redo = lazyAnimatedIcon('Redo', StaticRedo, 'Redo');

/** Exact glyph; lucide-animated names it RotateCcwIcon. */
export const RotateCcw = lazyAnimatedIcon('RotateCcw', StaticRotateCcw, 'RotateCcw');

export const Search = lazyAnimatedIcon('Search', StaticSearch, 'Search');

export const Settings = lazyAnimatedIcon('Settings', StaticSettings, 'Settings');

export const Sparkles = lazyAnimatedIcon('Sparkles', StaticSparkles, 'Sparkles');

export const SquarePen = lazyAnimatedIcon('SquarePen', StaticSquarePen, 'SquarePen');

export const Undo = lazyAnimatedIcon('Undo', StaticUndo, 'Undo');

export const Upload = lazyAnimatedIcon('Upload', StaticUpload, 'Upload');

export const Workflow = lazyAnimatedIcon('Workflow', StaticWorkflow, 'Workflow');

export const X = lazyAnimatedIcon('X', StaticX, 'X');

export const CornerDownLeft = lazyAnimatedIcon(
  'CornerDownLeft',
  StaticCornerDownLeft,
  'CornerDownLeft',
);

export const FilePenLine = lazyAnimatedIcon('FilePenLine', StaticFilePenLine, 'FilePenLine');

export const FileText = lazyAnimatedIcon('FileText', StaticFileText, 'FileText');

export const FolderTree = lazyAnimatedIcon('FolderTree', StaticFolderTree, 'FolderTree');

export const Github = lazyAnimatedIcon('Github', StaticGithub, 'Github');

export const GitPullRequest = lazyAnimatedIcon(
  'GitPullRequest',
  StaticGitPullRequest,
  'GitPullRequest',
);

export const List = lazyAnimatedIcon('List', StaticList, 'List');

export const Send = lazyAnimatedIcon('Send', StaticSend, 'Send');

export const Terminal = lazyAnimatedIcon('Terminal', StaticTerminal, 'Terminal');

export const ChevronDown = lazyAnimatedIcon('ChevronDown', StaticChevronDown, 'ChevronDown');

export const ChevronLeft = lazyAnimatedIcon('ChevronLeft', StaticChevronLeft, 'ChevronLeft');

export const ChevronUp = lazyAnimatedIcon('ChevronUp', StaticChevronUp, 'ChevronUp');

export const Eye = lazyAnimatedIcon('Eye', StaticEye, 'Eye');

export const EyeOff = lazyAnimatedIcon('EyeOff', StaticEyeOff, 'EyeOff');

export const GitCommitHorizontal = lazyAnimatedIcon(
  'GitCommitHorizontal',
  StaticGitCommitHorizontal,
  'GitCommitHorizontal',
);

export const PanelLeftClose = lazyAnimatedIcon(
  'PanelLeftClose',
  StaticPanelLeftClose,
  'PanelLeftClose',
);

export const RefreshCw = lazyAnimatedIcon('RefreshCw', StaticRefreshCw, 'RefreshCw');
