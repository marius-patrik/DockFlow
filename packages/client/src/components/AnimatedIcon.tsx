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
import {
  type ComponentType,
  type CSSProperties,
  type ForwardRefExoticComponent,
  type RefAttributes,
  useEffect,
  useReducer,
  useRef,
} from 'react';
import { siGithub } from '@/lib/brand-icons';
import { iconSizeTokenClass } from '@/lib/icon-size-token-class';
import { iconStrokeStyle } from '@/lib/icon-stroke-style';
import { opticalIconStrokeWidth } from '@/lib/optical-icon-stroke';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useSetting } from '@/lib/use-setting';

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
 * `strokeWidth` rides a CSS variable onto the animated svg
 * (packages/client/src/lib/icon-stroke-style.ts): lucide-animated hard-codes stroke
 * width 2, and without the override the icon changed weight when the
 * animated glyph swapped in for the static one. The base width is the
 * caller's or the `appearance.iconStrokeWidth` setting, optically
 * adjusted per size token (packages/client/src/lib/optical-icon-stroke.ts, UX §14) —
 * the same value on the static fallback, so the swap never changes
 * weight at any size.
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

export type RawAnimatedIcon = ForwardRefExoticComponent<
  {
    size?: number;
    animateOnHover?: boolean;
    className?: string;
  } & RefAttributes<AnimatedIconHandle>
>;

// --- reduced motion (shared resolver, packages/client/src/lib/motion-preference.ts) ---------

/** Setting toggle (default on) + resolved motion preference, live. */
export function useIconAnimationEnabled(): boolean {
  const animateIcons = useSetting<boolean | undefined>('appearance.animateIcons');
  const reducedMotion = useReducedMotion();
  return animateIcons !== false && !reducedMotion;
}

/** Effective stroke: caller width or the icon-stroke setting, optically
 * adjusted for the rendered size token (UX §14). */
function useOpticalStrokeWidth(
  strokeWidth: number | string | undefined,
  size: number | undefined,
  className: string | undefined,
): number | undefined {
  const setting = useSetting<number | undefined>('appearance.iconStrokeWidth');
  const base =
    strokeWidth ?? (typeof setting === 'number' && setting >= 0.5 && setting <= 4 ? setting : 2);
  return opticalIconStrokeWidth({ strokeWidth: base, size, className });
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
  function AnimatedIcon({
    size,
    className,
    strokeWidth,
    animateOnHover = true,
    ...rest
  }: IconProps) {
    const enabled = useIconAnimationEnabled() && animateOnHover;
    const effectiveStrokeWidth = useOpticalStrokeWidth(strokeWidth, size, className);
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
    const strokeStyle = iconStrokeStyle(effectiveStrokeWidth);
    // Numeric sizes bucket into the three shared tokens
    // (.agents/notes/plans/icon-size-tokens.md); a size class already buckets
    // through the index.css [data-icon] rules.
    return (
      <span
        ref={rootRef}
        data-icon=""
        aria-hidden={rest['aria-hidden'] ?? true}
        style={{ ...strokeStyle, ...rest.style }}
        className={cn(
          'inline-flex shrink-0 items-center justify-center [&_svg]:size-full!',
          strokeStyle && '[&_svg]:[stroke-width:var(--icon-stroke-width)]',
          !sizedByClass && iconSizeTokenClass(size),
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

// --- lazy animated set --------------------------------------------------------
// lucide-animated is an async chunk (animated-icon-set.ts): every icon
// renders its static lucide glyph at first paint, then swaps to the
// animated glyph once the set loads (triggered on first icon mount, so
// it lands before first hover in practice). Animation disabled
// (setting/reduced motion) keeps the static glyph and never loads it.

let loadedIconSet: ReadonlyMap<string, RawAnimatedIcon> | null = null;
let iconSetPromise: Promise<void> | null = null;
const iconSetListeners = new Set<() => void>();
const wrappedIconCache = new Map<string, ComponentType<IconProps>>();

function ensureAnimatedIconSet(): void {
  if (loadedIconSet || iconSetPromise) return;
  iconSetPromise = import('./animated-icon-set')
    .then((mod) => {
      loadedIconSet = mod.ANIMATED_ICON_SET;
      for (const listener of iconSetListeners) listener();
    })
    .catch(() => {
      // Static glyphs remain; a later mount may retry.
      iconSetPromise = null;
    });
}

export function lazyAnimatedIcon(
  name: string,
  StaticIcon: ComponentType<IconProps>,
  displayName: string,
): ComponentType<IconProps> {
  function LazyAnimatedIcon(props: IconProps) {
    const enabled = useIconAnimationEnabled() && props.animateOnHover !== false;
    const effectiveStrokeWidth = useOpticalStrokeWidth(
      props.strokeWidth,
      props.size,
      props.className,
    );
    const [, forceRender] = useReducer((n: number) => n + 1, 0);
    useEffect(() => {
      if (!enabled || loadedIconSet) return;
      ensureAnimatedIconSet();
      iconSetListeners.add(forceRender);
      return () => {
        iconSetListeners.delete(forceRender);
      };
    }, [enabled]);
    const RawIcon = enabled ? loadedIconSet?.get(name) : undefined;
    if (RawIcon) {
      let Wrapped = wrappedIconCache.get(name);
      if (!Wrapped) {
        Wrapped = animatedIcon(RawIcon, displayName);
        wrappedIconCache.set(name, Wrapped);
      }
      return <Wrapped {...props} />;
    }
    const { size, className, style } = props;
    const sizedByClass = className !== undefined && SIZE_CLASS.test(className);
    return (
      <span
        data-icon=""
        aria-hidden={props['aria-hidden'] ?? true}
        style={style}
        className={cn(
          'inline-flex shrink-0 items-center justify-center [&_svg]:size-full!',
          !sizedByClass && iconSizeTokenClass(size),
          className,
        )}
      >
        <StaticIcon
          size={size ?? 24}
          {...(effectiveStrokeWidth !== undefined ? { strokeWidth: effectiveStrokeWidth } : {})}
        />
      </span>
    );
  }
  LazyAnimatedIcon.displayName = displayName;
  return LazyAnimatedIcon;
}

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

// --- icons used by the shell chrome -------------------------------------------
// Exported under their lucide-react names so call sites only change the
// import source. Substitutions (no exact lucide-animated equivalent) keep
// their real names and are renamed at call sites: Earth (was Globe),
// SquarePen (was Pencil), Undo/Redo (were Undo2/Redo2), Maximize/Minimize
// (were the Maximize2/Minimize2 toggle pair in GroupHeaderActions).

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
