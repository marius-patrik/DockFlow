import { ShellSettingsButton } from '@dockflow/plugin-preferences/components/SettingsButton';
import { HostSwitcher } from '@dockflow/plugin-remote/components/HostSwitcher';
import { RemoteServerSwitcher } from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import { PanelBottom, PanelLeft, PanelRight, PanelTop } from 'lucide-react';
import { type ComponentType, lazy, Suspense, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  LayoutGrid,
} from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ClipboardButton } from '@/components/ClipboardButton';
import { ShellLanguageMenu } from '@/components/LanguageMenu';
import { LayoutControls } from '@/components/LayoutControls';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { CommandCentre, ShellOmnibar } from '@/components/Omnibar';
import '@/store/register-preferences-host';
import '@/store/register-remote-host';
import { SetupStatusElement } from '@/components/SetupStatusElement';
import { SyncStatusElement } from '@/components/SyncStatusElement';
import {
  GitStatusElement,
  NotificationsStatusElement,
  PanelStatusElement,
  ProblemsStatusElement,
} from '@/components/status-elements';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { APP_VERSION } from '@/lib/help/app-version';
import { formatAppVersion } from '@/lib/help/format-app-version';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { openPanel, toggleSecondaryPanel, toggleSecondarySidebar } from '@/lib/layout';
import { useSetting } from '@/lib/settings';
import type { ShellRegionId } from '@/lib/shell-layout';
import { resolveChevronAction } from '@/lib/shell-sidebar/resolve-chevron-action';
import { useAppStore } from '@/store/app-store';
import { type ShellElementProps } from './part-01';
import {
  ActivePanelElement,
  DbHealthElement,
  FileTreeElement,
  MenubarElement,
  PinnedListElement,
  type ShellElementProps,
  ToolbarActionsElement,
  WindowTitleElement,
} from './part-01';

// Repo selector loads with the forge plugin (host registration first),
// keeping the Repository tree out of the shell's initial bundle.
const RepoSelector = lazy(() =>
  import('@/store/register-forge-host')
    .then(() => import('@dockflow/plugin-forge/components/RepoSelector'))
    .then((m) => ({ default: m.RepoSelector })),
);

// Music status loads with the music plugin (host registration first),
// keeping the music tree out of the shell's initial bundle.
const MusicStatusElement = lazy(() =>
  import('@/store/register-music-host')
    .then(() => import('@dockflow/plugin-music/components/MusicStatusElement'))
    .then((m) => ({ default: m.MusicStatusElement })),
);

/** Standalone entry point into shell layout edit mode, placeable anywhere. */
export function EditLayoutButtonElement({ region }: ShellElementProps) {
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.edit-shell-layout');
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`Edit shell layout${shortcut ? ` (${shortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid className="size-4" animateOnHover />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content="Edit shell layout" shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 gap-(--tab-spacing) px-(--tab-spacing) text-xs whitespace-nowrap"
        aria-label="Edit shell layout"
        onClick={() => setShellEditMode(true)}
      >
        <LayoutGrid className="size-3.5" />
        Edit layout
      </Button>
    </Tip>
  );
}

/** App version readout (.agents/plans/app-version-display.md): Dockflow
 *  title bar + VS Code status bar by default (layer data), format from
 *  general.appVersionFormat, click opens Settings where the version
 *  always shows. */
export function AppVersionElement({ region }: ShellElementProps) {
  const format = useSetting<unknown>('general.appVersionFormat');
  const text = formatAppVersion(format, APP_VERSION);
  if (!text) return null;
  return (
    <Tip content={`Dockflow ${APP_VERSION} — open Settings`}>
      <Button
        variant="plain"
        size="none"
        type="button"
        data-app-version=""
        onClick={() => openPanel('settings')}
        className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums hover:text-foreground ${
          region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
        }`}
      >
        {text}
      </Button>
    </Tip>
  );
}

export function ClockElement({ region }: ShellElementProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums ${
        region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''
      }`}
    >
      <Clock className="size-3.5 shrink-0" />
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  );
}

/** Sidebar toggle: PanelLeft when the sidebar sits left, PanelRight when
 *  it sits right (appearance.sidebarPosition, live) — same plain-lucide
 *  panel glyphs and same button geometry as the secondary panel toggle
 *  in each region (sidebar: h-7 menu row, icon-only + tooltip when
 *  collapsed; bar: size-7 icon button with Tip). */
export function SidebarToggleElement({ region }: ShellElementProps) {
  const { toggleSidebar, state } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.toggle-sidebar');
  const Icon = sidebarPosition === 'right' ? PanelRight : PanelLeft;
  const label = `${state === 'collapsed' ? 'Show' : 'Hide'} sidebar`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            aria-label="Toggle sidebar"
            onClick={toggleSidebar}
          >
            <Icon className="size-4" />
            <span>Toggle sidebar</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        data-sidebar="trigger"
        data-slot="sidebar-trigger"
        variant="ghost"
        size="icon"
        data-highlight-active={state !== 'collapsed' || undefined}
        className={`size-7 text-(--titlebar-foreground) hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
          state !== 'collapsed' ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''
        }`}
        aria-label={label}
        aria-pressed={state !== 'collapsed'}
        onClick={toggleSidebar}
      >
        <Icon className="size-4" />
        <span className="sr-only">Toggle Sidebar</span>
      </Button>
    </Tip>
  );
}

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

export function EdgeAreaToggleElement({
  region,
  name,
  location,
  open,
  commandId,
  onToggle,
}: {
  region: ShellRegionId;
  /** e.g. 'secondary panel' / 'secondary sidebar' (lowercase, for labels). */
  name: string;
  location: keyof typeof SECONDARY_PANEL_ICONS;
  open: boolean;
  commandId: string;
  onToggle: () => void;
}) {
  useKeybindingsVersion();
  const shortcut = bindingLabel(commandId);
  const Icon = SECONDARY_PANEL_ICONS[location];
  const label = `${open ? 'Hide' : 'Show'} ${name} (${location})`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            isActive={open}
            aria-pressed={open}
            onClick={onToggle}
          >
            <Icon className="size-4" />
            <span>{name.charAt(0).toUpperCase() + name.slice(1)}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="icon"
        data-highlight-active={open || undefined}
        className="size-7"
        aria-label={label}
        aria-pressed={open}
        onClick={onToggle}
      >
        <Icon className="size-4" />
      </Button>
    </Tip>
  );
}

export function SecondaryPanelToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondaryPanelEnabled');
  const location = useAppStore((state) => state.secondaryLocation);
  const open = useAppStore((state) => state.secondaryOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary panel"
      location={location}
      open={open}
      commandId="view.toggle-secondary-panel"
      onToggle={toggleSecondaryPanel}
    />
  );
}

export function SecondarySidebarToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondarySidebarEnabled');
  const side = useAppStore((state) => state.secondarySidebarSide);
  const open = useAppStore((state) => state.secondarySidebarOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary sidebar"
      location={side}
      open={open}
      commandId="view.toggle-secondary-sidebar"
      onToggle={toggleSecondarySidebar}
    />
  );
}

export const CHEVRON_ICONS = {
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
} as const;

/** Placeable chevron: direction from the element id, action from props
 *  (inspector-editable). Decorative by default (2026-12-28) — a
 *  chevron never collapses the sidebar unless its action is explicitly set. */
export function ChevronElement({ instance, region }: ShellElementProps) {
  const { toggleSidebar } = useSidebar();
  const Icon = CHEVRON_ICONS[instance.elementId as keyof typeof CHEVRON_ICONS] ?? ChevronRight;
  const action = resolveChevronAction(instance.props?.action);
  const label = instance.props?.text;
  if (action === 'none') {
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none flex h-7 items-center gap-1 px-1.5 text-xs text-muted-foreground ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      >
        <Icon className="size-4 shrink-0" />
        {label ? <span>{label}</span> : null}
      </span>
    );
  }
  const onClick =
    action === 'toggle-sidebar'
      ? toggleSidebar
      : action === 'toggle-secondary-sidebar'
        ? toggleSecondarySidebar
        : action === 'toggle-secondary-panel'
          ? toggleSecondaryPanel
          : undefined;
  return (
    <Button
      variant="ghost"
      size="sm"
      className={`h-7 gap-1 px-1.5 text-xs ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      aria-label={label ?? `Chevron ${instance.elementId.replace('chevron-', '')}`}
      onClick={onClick}
    >
      <Icon className="size-4 shrink-0" />
      {label ? <span>{label}</span> : null}
    </Button>
  );
}

export const SHELL_ELEMENT_RENDERERS: Record<string, ComponentType<ShellElementProps>> = {
  'sidebar-toggle': SidebarToggleElement,
  'secondary-panel-toggle': SecondaryPanelToggleElement,
  'secondary-sidebar-toggle': SecondarySidebarToggleElement,
  'window-title': WindowTitleElement,
  menubar: () => <MenubarElement />,
  'host-switcher': () => <HostSwitcher />,
  'remote-server-switcher': () => <RemoteServerSwitcher />,
  'repo-selector': ({ region }) => (
    <Suspense fallback={null}>
      <RepoSelector region={region} />
    </Suspense>
  ),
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
  'music-status': () => (
    <Suspense fallback={null}>
      <MusicStatusElement />
    </Suspense>
  ),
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
