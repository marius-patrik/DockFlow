import { Minus, PanelBottom, PanelLeft, PanelRight, PanelTop, Square } from 'lucide-react';
import { type ComponentType, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  LayoutGrid,
  Maximize2,
  Minimize,
  X,
} from '@/components/AnimatedIcon';
import { AccountMenu } from '@/components/AuthControls';
import { ClipboardButton } from '@/components/ClipboardButton';
import { HostSwitcher } from '@/components/HostSwitcher';
import { ShellLanguageMenu } from '@/components/LanguageMenu';
import { LayoutControls } from '@/components/LayoutControls';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { MusicStatusElement } from '@/components/MusicStatusElement';
import { CommandCentre, ShellOmnibar } from '@/components/Omnibar';
import { RemoteServerSwitcher } from '@/components/RemoteServerSwitcher';
import { RepoSelector } from '@/components/RepoSelector';
import { ShellSettingsButton } from '@/components/SettingsButton';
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
import {
  closeActivePanel,
  maximizeActivePanel,
  openPanel,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
} from '@/lib/layout';
import { useSetting } from '@/lib/settings';
import type { ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';
import type { ShellElementProps } from './part-01';
import {
  ActivePanelElement,
  DbHealthElement,
  FileTreeElement,
  MenubarElement,
  PinnedListElement,
  ToolbarActionsElement,
  WindowTitleElement,
} from './part-01';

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

/** App version readout (docs/plans/app-version-display.md): Dockflow
 *  title bar + VS Code status bar by default (layer data), format from
 *  general.appVersionFormat, click opens Settings where the version
 *  always shows. */
export function AppVersionElement({ region }: ShellElementProps) {
  const format = useSetting<unknown>('general.appVersionFormat');
  const text = formatAppVersion(format, APP_VERSION);
  if (!text) return null;
  return (
    <Tip content={`Dockflow ${APP_VERSION} — open Settings`}>
      <button
        type="button"
        data-app-version=""
        onClick={() => openPanel('settings')}
        className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums hover:text-foreground ${
          region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
        }`}
      >
        {text}
      </button>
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
            <span>{name[0].toUpperCase() + name.slice(1)}</span>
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
        className={`size-7 ${open ? 'bg-accent text-accent-foreground' : ''}`}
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

/**
 * Window controls (appearance.windowControls: macos / windows / custom /
 * none). Functional layout controls, not decoration: close closes the
 * active panel, minimise toggles the sidebar, maximise maximises/restores
 * the active panel group. ONE renderer for every style: macOS traffic
 * lights and Windows caption buttons are parameter presets (variable
 * bundles in index.css keyed off html[data-window-controls], pinned as
 * data by the macos/windows profile colour layers), never separate
 * components. Every painted dimension/colour/order is a registered
 * --window-control-* theme var (lib/theme.ts): button box, disc, glyph,
 * hover/disabled states and flex order. The only preset datum CSS cannot
 * express is the maximise glyph choice, in the table below. Close/
 * maximise with no panel open are visibly inert (muted, tooltip says why)
 * instead of silently doing nothing.
 */
export const WINDOW_CONTROL_PRESETS = {
  macos: { maximizeGlyph: Maximize2 },
  windows: { maximizeGlyph: Square },
  custom: { maximizeGlyph: Maximize2 },
} as const;

export function WindowControlsElement() {
  const style = useSetting<string>('appearance.windowControls');
  const { toggleSidebar, state: sidebarState } = useSidebar();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const [maximized, setMaximized] = useState(false);
  useKeybindingsVersion();
  if (style !== 'macos' && style !== 'windows' && style !== 'custom') return null;
  const hasPanel = activePanelId !== null;
  const sidebarLabel = sidebarState === 'collapsed' ? 'Show sidebar' : 'Hide sidebar';
  const controls = [
    {
      id: 'close',
      label: hasPanel ? 'Close panel' : 'Close panel (no panel open)',
      shortcut: bindingLabel('window.close-panel'),
      disabled: !hasPanel,
      pressed: undefined as boolean | undefined,
      onClick: () => {
        if (hasPanel) closeActivePanel();
      },
      glyph: X,
    },
    {
      id: 'minimize',
      label: sidebarLabel,
      shortcut: bindingLabel('view.toggle-sidebar'),
      disabled: false,
      pressed: sidebarState === 'collapsed',
      onClick: toggleSidebar,
      glyph: Minus,
    },
    {
      id: 'maximize',
      label: hasPanel
        ? maximized
          ? 'Restore panel'
          : 'Maximize panel'
        : 'Maximize panel (no panel open)',
      shortcut: bindingLabel('window.maximize'),
      disabled: !hasPanel,
      pressed: maximized,
      onClick: () => {
        if (!hasPanel) return;
        maximizeActivePanel();
        setMaximized((value) => !value);
      },
      glyph: maximized ? Minimize : WINDOW_CONTROL_PRESETS[style].maximizeGlyph,
    },
  ];
  return (
    <span className="window-controls-cluster group/window-controls">
      {controls.map(({ id, label, shortcut, disabled, pressed, onClick, glyph: Glyph }) => (
        <Tip key={id} content={label} shortcut={shortcut || undefined}>
          <button
            type="button"
            data-window-control={id}
            aria-label={label}
            aria-disabled={disabled || undefined}
            aria-pressed={pressed}
            onClick={onClick}
          >
            <span data-window-control-disc>
              <Glyph />
            </span>
          </button>
        </Tip>
      ))}
    </span>
  );
}

export const CHEVRON_ICONS = {
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
} as const;

/** Placeable chevron: direction from the element id, action from props
 *  (inspector-editable). Decorative by default — a chevron never
 *  collapses the sidebar unless its action is explicitly set. */
/** Placeable chevron: decorative by default (Patrik 2026-12-28 — a
 *  chevron must not collapse the sidebar unless the inspector action
 *  explicitly says so). */
export function ChevronElement({ instance, region }: ShellElementProps) {
  const { toggleSidebar } = useSidebar();
  const Icon = CHEVRON_ICONS[instance.elementId as keyof typeof CHEVRON_ICONS] ?? ChevronRight;
  const action = instance.props?.action ?? 'none';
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
  if (!onClick) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex h-7 items-center gap-1 px-1.5 text-xs ${region === 'sidebar' ? 'w-full justify-start' : ''}`}
      >
        <Icon className="size-4 shrink-0" />
        {label ? <span>{label}</span> : null}
      </span>
    );
  }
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
  'window-controls': () => <WindowControlsElement />,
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
    <AccountMenu variant={region === 'sidebar' ? 'sidebar' : 'bar'} />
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
        className="h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] self-center"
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
