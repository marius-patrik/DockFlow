import { cn } from 'cn';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BotIcon,
  BrainIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  CopyIcon,
  CornerDownLeftIcon,
  DatabaseIcon,
  DownloadIcon,
  EarthIcon,
  EyeIcon,
  EyeOffIcon,
  FilePenLineIcon,
  FileTextIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  FolderTreeIcon,
  GitBranchIcon,
  GitCommitHorizontalIcon,
  GithubIcon,
  GitPullRequestIcon,
  GripVerticalIcon,
  KeyboardIcon,
  LayoutGridIcon,
  ListIcon,
  LockIcon,
  LogoutIcon,
  MapPinIcon,
  Maximize2Icon,
  MaximizeIcon,
  MessageSquareIcon,
  MinimizeIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PanelRightOpenIcon,
  PlayIcon,
  PlusIcon,
  RedoIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  SparklesIcon,
  SquarePenIcon,
  TerminalIcon,
  UndoIcon,
  UploadIcon,
  WorkflowIcon,
  XIcon,
} from 'lucide-animated';
import {
  type ComponentType,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type RefAttributes,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import { useSetting } from '@/lib/settings';

/**
 * Animated icons (lucide-animated) behind a lucide-react-shaped API.
 *
 * Why a wrapper: a raw lucide-animated icon renders `<div><svg/></div>`,
 * sizes the svg from its `size` prop only (default 28, ignoring Tailwind
 * `size-*` classes on the div), and animates only when the icon itself is
 * hovered. App code sizes icons with classes (`size-3.5`, `size-(--var)`)
 * or relies on button/menu CSS (`[&_svg:not([class*='size-'])]:size-4`),
 * and expects the whole button/menu row hover to feel alive.
 *
 * This wrapper therefore:
 * - keeps `className` on the outer element (layout, colour, transforms),
 *   and when the class carries a size utility, stretches the svg to fill
 *   it (`[&_svg]:size-full!` beats the button/menu svg-size rules, which
 *   would otherwise force 16px because the inner svg has no size class);
 * - otherwise passes `size` (default 24, lucide-react's default) and lets
 *   ancestor button/menu/sidebar CSS shrink the svg as before;
 * - triggers the animation from the nearest interactive ancestor
 *   (button, link, menu item, `.group` row, `[data-icon-hover]`) via the
 *   icon's imperative handle, on hover and keyboard focus;
 * - stays still when the `appearance.animateIcons` setting is off or the
 *   OS requests reduced motion.
 *
 * `strokeWidth` is accepted for lucide-react compatibility but ignored:
 * lucide-animated hard-codes stroke width 2.
 */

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

type RawAnimatedIcon = ForwardRefExoticComponent<
  {
    size?: number;
    animateOnHover?: boolean;
    className?: string;
  } & RefAttributes<AnimatedIconHandle>
>;

// --- reduced motion (single shared listener) --------------------------------

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
let reducedMotionQuery: MediaQueryList | null = null;

function subscribeReducedMotion(onChange: () => void): () => void {
  reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  reducedMotionQuery.addEventListener('change', onChange);
  return () => reducedMotionQuery?.removeEventListener('change', onChange);
}

function reducedMotionSnapshot(): boolean {
  reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  return reducedMotionQuery.matches;
}

/** Setting toggle (default on) + OS reduced-motion, live. */
export function useIconAnimationEnabled(): boolean {
  const animateIcons = useSetting<boolean | undefined>('appearance.animateIcons');
  const motion = useSetting<string | undefined>('appearance.motion');
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    reducedMotionSnapshot,
    () => false,
  );
  // appearance.motion: full overrides the OS, reduced/off still icons,
  // system (default) follows the OS reduced-motion query.
  return (
    animateIcons !== false &&
    motion !== 'reduced' &&
    motion !== 'off' &&
    (motion === 'full' || !reducedMotion)
  );
}

// --- wrapper ------------------------------------------------------------------

const TRIGGER_SELECTOR =
  'button, a, [role="button"], [role="menuitem"], [role="menuitemcheckbox"], ' +
  '[role="menuitemradio"], [role="option"], [role="tab"], .group, [data-icon-hover]';

/** Tailwind size utilities that should drive the svg size via the wrapper.
 *  Also matches variant-prefixed utilities (`group-data-[…]:size-4`);
 *  `max-w-`/`min-h-` don't match because the letter follows a `-`. */
const SIZE_CLASS = /(?:^|[\s:])(?:size-|[hw]-)/;

export function animatedIcon(Icon: RawAnimatedIcon, displayName: string): ComponentType<IconProps> {
  function AnimatedIcon({ size, className, animateOnHover = true, ...rest }: IconProps) {
    const enabled = useIconAnimationEnabled() && animateOnHover;
    const rootRef = useRef<HTMLSpanElement>(null);
    const iconRef = useRef<AnimatedIconHandle>(null);

    useEffect(() => {
      if (!enabled) return;
      const root = rootRef.current;
      if (!root) return;
      // Nearest interactive ancestor wins; fall back to the icon itself.
      const trigger = root.closest(TRIGGER_SELECTOR) ?? root;
      const start = () => iconRef.current?.startAnimation();
      const stop = () => iconRef.current?.stopAnimation();
      trigger.addEventListener('mouseenter', start);
      trigger.addEventListener('mouseleave', stop);
      trigger.addEventListener('focusin', start);
      trigger.addEventListener('focusout', stop);
      // Mounted under an already-hovering cursor (menu opening): play now.
      if (trigger.matches(':hover')) start();
      return () => {
        trigger.removeEventListener('mouseenter', start);
        trigger.removeEventListener('mouseleave', stop);
        trigger.removeEventListener('focusin', start);
        trigger.removeEventListener('focusout', stop);
        if (root.isConnected) stop();
      };
    }, [enabled]);

    const sizedByClass = className !== undefined && SIZE_CLASS.test(className);
    // No explicit size anywhere: follow --icon-size (index.css [data-icon]
    // rules) instead of lucide-animated's fixed 24px default.
    const sizedByTheme = !sizedByClass && size === undefined;
    return (
      <span
        ref={rootRef}
        data-icon={sizedByClass || sizedByTheme ? '' : undefined}
        aria-hidden={rest['aria-hidden'] ?? true}
        style={rest.style}
        className={cn(
          'inline-flex shrink-0 items-center justify-center',
          (sizedByClass || sizedByTheme) && '[&_svg]:size-full!',
          className,
        )}
      >
        {/* Own-hover is disabled by the ref handle; the ancestor listeners
            above are the only trigger, so `animateOnHover` stays off here. */}
        <Icon ref={iconRef} size={size ?? 24} animateOnHover={false} className="contents" />
      </span>
    );
  }
  AnimatedIcon.displayName = displayName;
  return AnimatedIcon;
}

// --- icons used by the shell chrome -------------------------------------------
// Exported under their lucide-react names so call sites only change the
// import source. Substitutions (no exact lucide-animated equivalent) keep
// their real names and are renamed at call sites: Earth (was Globe),
// SquarePen (was Pencil), Undo/Redo (were Undo2/Redo2), Maximize/Minimize
// (were the Maximize2/Minimize2 toggle pair in GroupHeaderActions).

export const ArrowDown = animatedIcon(ArrowDownIcon, 'ArrowDown');
export const ArrowUp = animatedIcon(ArrowUpIcon, 'ArrowUp');
export const Bot = animatedIcon(BotIcon, 'Bot');
export const Brain = animatedIcon(BrainIcon, 'Brain');
export const Check = animatedIcon(CheckIcon, 'Check');
export const ChevronRight = animatedIcon(ChevronRightIcon, 'ChevronRight');
export const ChevronsUpDown = animatedIcon(ChevronsUpDownIcon, 'ChevronsUpDown');
export const Clock = animatedIcon(ClockIcon, 'Clock');
export const Copy = animatedIcon(CopyIcon, 'Copy');
export const Database = animatedIcon(DatabaseIcon, 'Database');
export const Download = animatedIcon(DownloadIcon, 'Download');
export const Earth = animatedIcon(EarthIcon, 'Earth');
export const FolderOpen = animatedIcon(FolderOpenIcon, 'FolderOpen');
export const FolderPlus = animatedIcon(FolderPlusIcon, 'FolderPlus');
export const GitBranch = animatedIcon(GitBranchIcon, 'GitBranch');
export const GripVertical = animatedIcon(GripVerticalIcon, 'GripVertical');
export const Keyboard = animatedIcon(KeyboardIcon, 'Keyboard');
export const LayoutGrid = animatedIcon(LayoutGridIcon, 'LayoutGrid');
export const Lock = animatedIcon(LockIcon, 'Lock');
/** Exact glyph; lucide-animated names it LogoutIcon. */
export const LogOut = animatedIcon(LogoutIcon, 'LogOut');
export const MapPin = animatedIcon(MapPinIcon, 'MapPin');
export const Maximize = animatedIcon(MaximizeIcon, 'Maximize');
export const Maximize2 = animatedIcon(Maximize2Icon, 'Maximize2');
export const MessageSquare = animatedIcon(MessageSquareIcon, 'MessageSquare');
export const Minimize = animatedIcon(MinimizeIcon, 'Minimize');
/** lucide-animated has no plain PanelLeft/PanelRight; the Open pair is
 *  the animated sidebar-toggle glyph for each side. */
export const PanelLeftOpen = animatedIcon(PanelLeftOpenIcon, 'PanelLeftOpen');
export const PanelRightOpen = animatedIcon(PanelRightOpenIcon, 'PanelRightOpen');
export const Play = animatedIcon(PlayIcon, 'Play');
export const Plus = animatedIcon(PlusIcon, 'Plus');
export const Redo = animatedIcon(RedoIcon, 'Redo');
/** Exact glyph; lucide-animated names it RotateCcwIcon. */
export const RotateCcw = animatedIcon(RotateCcwIcon, 'RotateCcw');
export const Search = animatedIcon(SearchIcon, 'Search');
export const Settings = animatedIcon(SettingsIcon, 'Settings');
export const Sparkles = animatedIcon(SparklesIcon, 'Sparkles');
export const SquarePen = animatedIcon(SquarePenIcon, 'SquarePen');
export const Undo = animatedIcon(UndoIcon, 'Undo');
export const Upload = animatedIcon(UploadIcon, 'Upload');
export const Workflow = animatedIcon(WorkflowIcon, 'Workflow');
export const X = animatedIcon(XIcon, 'X');
export const CornerDownLeft = animatedIcon(CornerDownLeftIcon, 'CornerDownLeft');
export const FilePenLine = animatedIcon(FilePenLineIcon, 'FilePenLine');
export const FileText = animatedIcon(FileTextIcon, 'FileText');
export const FolderTree = animatedIcon(FolderTreeIcon, 'FolderTree');
export const Github = animatedIcon(GithubIcon, 'Github');
export const GitPullRequest = animatedIcon(GitPullRequestIcon, 'GitPullRequest');
export const List = animatedIcon(ListIcon, 'List');
export const Send = animatedIcon(SendIcon, 'Send');
export const Terminal = animatedIcon(TerminalIcon, 'Terminal');
export const ChevronDown = animatedIcon(ChevronDownIcon, 'ChevronDown');
export const ChevronLeft = animatedIcon(ChevronLeftIcon, 'ChevronLeft');
export const Eye = animatedIcon(EyeIcon, 'Eye');
export const EyeOff = animatedIcon(EyeOffIcon, 'EyeOff');
export const GitCommitHorizontal = animatedIcon(GitCommitHorizontalIcon, 'GitCommitHorizontal');
export const PanelLeftClose = animatedIcon(PanelLeftCloseIcon, 'PanelLeftClose');
export const RefreshCw = animatedIcon(RefreshCwIcon, 'RefreshCw');
