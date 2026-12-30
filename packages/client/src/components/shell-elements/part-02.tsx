import { PanelBottom, PanelLeft, PanelRight, PanelTop } from 'lucide-react';
import type { ComponentType } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ClipboardButton } from '@/components/ClipboardButton';
import { CommandCentre } from '@/components/command-centre';
import { GitStatusElement } from '@/components/git-status-element';
import { HostSwitcher } from '@/components/host-switcher';
import { LayoutControls } from '@/components/LayoutControls';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { MusicStatusElement } from '@/components/MusicStatusElement';
import { NotificationsStatusElement } from '@/components/notifications-status-element';
import { PanelStatusElement } from '@/components/panel-status-element';
import { ProblemsStatusElement } from '@/components/problems-status-element';
import { RepoSelector } from '@/components/RepoSelector';
import { RemoteServerSwitcher } from '@/components/remote-server-switcher';
import { SetupStatusElement } from '@/components/SetupStatusElement';
import { SyncStatusElement } from '@/components/SyncStatusElement';
import { ShellLanguageMenu } from '@/components/shell-language-menu';
import { ShellOmnibar } from '@/components/shell-omnibar';
import { ShellSettingsButton } from '@/components/shell-settings-button';
import { Separator } from '@/components/ui/separator';
import { ActivePanelElement } from './active-panel-element';
import { AppVersionElement } from './app-version-element';
import { ChevronElement } from './chevron-element';
import { ClockElement } from './clock-element';
import { DbHealthElement } from './db-health-element';
import { EditLayoutButtonElement } from './edit-layout-button-element';
import { FileTreeElement } from './file-tree-element';
import { MenubarElement } from './menubar-element';
import type { ShellElementProps } from './part-01';
import { PinnedListElement } from './pinned-list-element';
import { SecondaryPanelToggleElement } from './secondary-panel-toggle-element';
import { SecondarySidebarToggleElement } from './secondary-sidebar-toggle-element';
import { SidebarToggleElement } from './sidebar-toggle-element';
import { ToolbarActionsElement } from './toolbar-actions-element';
import { WindowTitleElement } from './window-title-element';

/**
 * Secondary panel / secondary sidebar toggles: icon follows the area's
 * location/side setting (PanelBottom/Right/Left/Top; lucide-animated
 * has no PanelBottom/Top, so the plain lucide set keeps all glyphs
 * consistent — same style as the main sidebar toggle). Placeable in
 * any region via shell layout edit mode; default status bar right.
 */
export const SECONDARY_PANEL_ICONS = {
  bottom: PanelBottom,
  right: PanelRight,
  left: PanelLeft,
  top: PanelTop,
} as const;

export const CHEVRON_ICONS = {
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
} as const;

export const SHELL_ELEMENT_RENDERERS: Record<string, ComponentType<ShellElementProps>> = {
  'sidebar-toggle': SidebarToggleElement,
  'secondary-panel-toggle': SecondaryPanelToggleElement,
  'secondary-sidebar-toggle': SecondarySidebarToggleElement,
  'window-title': WindowTitleElement,
  menubar: () => <MenubarElement />,
  'host-switcher': () => <HostSwitcher />,
  'remote-server-switcher': () => <RemoteServerSwitcher />,
  'repo-selector': ({ region }) => <RepoSelector region={region} />,
  'location-switcher': () => <LocationSwitcher />,
  omnibar: ({ region }) => <ShellOmnibar region={region} />,
  'command-centre': () => <CommandCentre />,
  'toolbar-actions': ToolbarActionsElement,
  'settings-button': ({ region }) => <ShellSettingsButton region={region} />,
  'language-menu': ({ region }) => <ShellLanguageMenu region={region} />,
  'account-menu': ({ region }) => (
    <AccountMenu variant={region === 'sidebar' ? 'sidebar' : 'bar'} region={region} />
  ),
  'clipboard-button': ({ region }) => <ClipboardButton compact={region !== 'sidebar'} />,
  'layout-controls': ({ region }) => <LayoutControls region={region} />,
  'edit-layout-button': EditLayoutButtonElement,
  'pinned-list': PinnedListElement,
  'file-tree': () => <FileTreeElement />,
  'git-status': GitStatusElement,
  'problems-status': ProblemsStatusElement,
  'setup-status': () => <SetupStatusElement />,
  'sync-status': () => <SyncStatusElement />,
  'db-health': DbHealthElement,
  'panel-status': PanelStatusElement,
  'notifications-status': NotificationsStatusElement,
  'music-status': () => <MusicStatusElement />,
  'active-panel': ActivePanelElement,
  'app-version': AppVersionElement,
  clock: ClockElement,
  // Separator owns no spacing: region flex gap (1x) is the only separation
  // on both sides; margins here stacked on it (my-1 + gap in the sidebar,
  // fixed h-4 off-centre in bars). Bar height matches omnibar chip/badge
  // (element - 2x), so its top/bottom margins are also exactly 1x.
  separator: ({ region }) =>
    region === 'sidebar' ? (
      <Separator orientation="horizontal" className="w-full" />
    ) : (
      <Separator
        orientation="vertical"
        className="h-[calc(var(--chrome-element-height)-2*var(--separator-inset))] self-center"
      />
    ),
  spacer: () => <span aria-hidden="true" className="block min-h-1 min-w-1 flex-1 self-stretch" />,
  'chevron-left': ChevronElement,
  'chevron-right': ChevronElement,
  'chevron-up': ChevronElement,
  'chevron-down': ChevronElement,
  label: ({ instance, region }) => (
    <span
      className={`text-xs whitespace-nowrap ${region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''}`}
    >
      {instance.props?.text ?? 'Label'}
    </span>
  ),
};
