import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BanIcon,
  BookmarkCheckIcon,
  BookmarkIcon,
  BookmarkPlusIcon,
  BookTextIcon,
  ChevronDownIcon,
  ClockIcon,
  CompassIcon,
  CopyIcon,
  DownloadIcon,
  EarthIcon,
  EyeOffIcon,
  FolderCodeIcon,
  HistoryIcon,
  HomeIcon,
  KeyIcon,
  LoaderCircleIcon,
  LockIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  TerminalIcon,
  WrenchIcon,
  XIcon,
} from 'lucide-animated';
import type { ComponentType, ReactNode } from 'react';
import { animatedIcon, type IconProps } from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';

/**
 * All Browser panel icons are lucide-animated via the shared
 * packages/client/src/components/AnimatedIcon.tsx wrapper (parent-button/row hover
 * trigger, sizing, reduced-motion + appearance.animateIcons). No static
 * lucide-react icons: star -> Bookmark/BookmarkCheck, trash -> X/Ban,
 * zoom -> Search + label, code -> FolderCode, devtools -> Terminal,
 * globe -> Earth/Compass.
 */

export type BrowserIcon = ComponentType<IconProps>;

export const BrowserIcons = {
  back: animatedIcon(ArrowLeftIcon, 'BrowserBack'),
  forward: animatedIcon(ArrowRightIcon, 'BrowserForward'),
  reload: animatedIcon(RefreshCwIcon, 'BrowserReload'),
  stop: animatedIcon(XIcon, 'BrowserStop'),
  home: animatedIcon(HomeIcon, 'BrowserHome'),
  newTab: animatedIcon(PlusIcon, 'BrowserNewTab'),
  privateTab: animatedIcon(EyeOffIcon, 'BrowserPrivateTab'),
  bookmark: animatedIcon(BookmarkIcon, 'BrowserBookmark'),
  bookmarkAdd: animatedIcon(BookmarkPlusIcon, 'BrowserBookmarkAdd'),
  bookmarked: animatedIcon(BookmarkCheckIcon, 'BrowserBookmarked'),
  history: animatedIcon(HistoryIcon, 'BrowserHistory'),
  downloads: animatedIcon(DownloadIcon, 'BrowserDownloads'),
  search: animatedIcon(SearchIcon, 'BrowserSearch'),
  find: animatedIcon(SearchIcon, 'BrowserFind'),
  zoom: animatedIcon(SearchIcon, 'BrowserZoom'),
  viewSource: animatedIcon(FolderCodeIcon, 'BrowserViewSource'),
  devtools: animatedIcon(TerminalIcon, 'BrowserDevtools'),
  clear: animatedIcon(BanIcon, 'BrowserClear'),
  close: animatedIcon(XIcon, 'BrowserClose'),
  shield: animatedIcon(ShieldCheckIcon, 'BrowserShield'),
  lock: animatedIcon(LockIcon, 'BrowserLock'),
  earth: animatedIcon(EarthIcon, 'BrowserEarth'),
  compass: animatedIcon(CompassIcon, 'BrowserCompass'),
  pdf: animatedIcon(BookTextIcon, 'BrowserPdf'),
  keychain: animatedIcon(KeyIcon, 'BrowserKeychain'),
  tools: animatedIcon(WrenchIcon, 'BrowserTools'),
  copy: animatedIcon(CopyIcon, 'BrowserCopy'),
  clock: animatedIcon(ClockIcon, 'BrowserClock'),
  chevronDown: animatedIcon(ChevronDownIcon, 'BrowserChevronDown'),
  sidebarOpen: animatedIcon(PanelLeftOpenIcon, 'BrowserSidebarOpen'),
  sidebarClose: animatedIcon(PanelLeftCloseIcon, 'BrowserSidebarClose'),
  loading: animatedIcon(LoaderCircleIcon, 'BrowserLoading'),
} satisfies Record<string, BrowserIcon>;

/** Adapt a wrapped animated icon to the toolbar contribution icon shape. */
export function toolbarIcon(Icon: BrowserIcon): ComponentType<{ className?: string }> {
  return function ToolbarAnimatedIcon({ className }: { className?: string }) {
    return <Icon className="size-4" {...(className !== undefined ? { className } : {})} />;
  };
}

interface BrowserIconButtonProps {
  icon: BrowserIcon;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Icon button; the AnimatedIcon wrapper animates on button hover/focus. */
export function BrowserIconButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  active,
  className,
  children,
}: BrowserIconButtonProps) {
  return (
    <Tip content={label}>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={`size-7 shrink-0 ${active ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''} ${className ?? ''}`}
      >
        <Icon className="size-4" />
        {children}
      </Button>
    </Tip>
  );
}
