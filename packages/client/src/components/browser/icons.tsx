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
import type { IconProps } from '@/components/AnimatedIcon';
import { animatedIcon } from '@/components/animated-icon';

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

export interface BrowserIconButtonProps {
  icon: BrowserIcon;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  className?: string;
  children?: ReactNode;
}
