'use client';

import * as React from 'react';
import { ArrowDownIcon } from '@/components/hairline/arrow-down';
import { ArrowUpIcon } from '@/components/hairline/arrow-up';
import { ArrowUpRightIcon } from '@/components/hairline/arrow-up-right';
import { BookmarkIcon } from '@/components/hairline/bookmark';
import { CheckIcon } from '@/components/hairline/check';
import { ChevronDownIcon } from '@/components/hairline/chevron-down';
import { ChevronLeftIcon } from '@/components/hairline/chevron-left';
import { ChevronRightIcon } from '@/components/hairline/chevron-right';
import { ChevronsUpDownIcon } from '@/components/hairline/chevrons-up-down';
import { CopyIcon } from '@/components/hairline/copy';
import { CornerDownRightIcon } from '@/components/hairline/corner-down-right';
import { EyeIcon } from '@/components/hairline/eye';
import { EyeOffIcon } from '@/components/hairline/eye-off';
import { FingerprintIcon } from '@/components/hairline/fingerprint';
import { FolderIcon } from '@/components/hairline/folder';
import { GlobeIcon } from '@/components/hairline/globe';
import { HomeIcon } from '@/components/hairline/home';
import { LiveSidebarIcon } from '@/components/hairline/live-sidebar';
import { MessagesIcon } from '@/components/hairline/messages';
import { MicIcon } from '@/components/hairline/mic';
import { MoonIcon } from '@/components/hairline/moon';
import { MoreIcon } from '@/components/hairline/more';
import { PencilLineIcon } from '@/components/hairline/pencil-line';
import { PinIcon } from '@/components/hairline/pin';
import { PinOffIcon } from '@/components/hairline/pin-off';
import { PlusIcon } from '@/components/hairline/plus';
import { ReceiptIcon } from '@/components/hairline/receipt';
import { RefreshCcwIcon } from '@/components/hairline/refresh-ccw';
import { SearchIcon } from '@/components/hairline/search';
import { SettingsIcon } from '@/components/hairline/settings';
import { SquareIcon } from '@/components/hairline/square';
import { SunIcon } from '@/components/hairline/sun';
import { ThumbsDownIcon } from '@/components/hairline/thumbs-down';
import { ThumbsUpIcon } from '@/components/hairline/thumbs-up';
import { TrashIcon } from '@/components/hairline/trash';
import { UsersIcon } from '@/components/hairline/users';
import { XIcon } from '@/components/hairline/x';

/* ─────────────────────────────────────────────────────────
 * Every icon in the app, by what it's for. The screens only
 * ever ask for a name, so this file is the one place to
 * change:
 *
 *   one icon       put another component beside its name
 *   the whole set  <AppIcons icons={yours}> around the app,
 *                  at any time, even while it's running
 *   a new one      add a name here, then <Icon name="…" />
 *
 * Any component that takes `size` works. `active` fills an
 * icon in; for a set that can't do that, wrap it in plain().
 * ───────────────────────────────────────────────────────── */

export type AppIcon = React.ComponentType<{
  size?: number;
  active?: boolean;
  className?: string;
  style?: React.CSSProperties;
}>;

export const APP_ICONS = {
  /* your pages */
  home: HomeIcon,
  agents: MessagesIcon,
  project: FolderIcon,
  views: BookmarkIcon,
  people: UsersIcon,
  invoices: ReceiptIcon,
  settings: SettingsIcon,
  /* the sidebar */
  add: PlusIcon,
  search: SearchIcon,
  fold: LiveSidebarIcon,
  switch: ChevronsUpDownIcon,
  more: MoreIcon,
  rename: PencilLineIcon,
  pin: PinIcon,
  unpin: PinOffIcon,
  remove: TrashIcon,
  light: SunIcon,
  dark: MoonIcon,
  /* the agent */
  send: ArrowUpIcon,
  stop: SquareIcon,
  speak: MicIcon,
  follow: CornerDownRightIcon,
  web: GlobeIcon,
  leave: ArrowUpRightIcon,
  retry: RefreshCcwIcon,
  good: ThumbsUpIcon,
  bad: ThumbsDownIcon,
  copy: CopyIcon,
  /* signing in */
  show: EyeIcon,
  hide: EyeOffIcon,
  passkey: FingerprintIcon,
  /* everywhere */
  done: CheckIcon,
  close: XIcon,
  open: ChevronDownIcon,
  down: ArrowDownIcon,
  before: ChevronLeftIcon,
  after: ChevronRightIcon,
} satisfies Record<string, AppIcon>;

export type AppIconName = keyof typeof APP_ICONS;
export type AppIconSet = Record<AppIconName, AppIcon>;

const IconSet = React.createContext<AppIconSet>(APP_ICONS);

/** Swaps icons for everything inside it. Names you leave out keep the icon they had. */
export function AppIcons({
  icons,
  children,
}: {
  icons?: Partial<AppIconSet>;
  children: React.ReactNode;
}) {
  const outer = React.useContext(IconSet);
  const set = React.useMemo(() => ({ ...outer, ...icons }), [outer, icons]);
  return <IconSet.Provider value={set}>{children}</IconSet.Provider>;
}

export function Icon({
  name,
  size = 16,
  ...props
}: { name: AppIconName } & React.ComponentProps<AppIcon>) {
  const Drawn = React.useContext(IconSet)[name];
  return <Drawn size={size} aria-hidden="true" {...props} />;
}

/** For line-only sets such as Lucide: a selected icon gets a heavier line, because it has nothing to fill in. */
export function plain(Drawn: React.ElementType, line = 1.75): AppIcon {
  return function PlainIcon({ active, ...props }) {
    return <Drawn strokeWidth={active ? line + 0.5 : line} {...props} />;
  };
}
