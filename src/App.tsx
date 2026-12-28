import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { DockviewReact, themeDark, themeLight } from 'dockview-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from '@/components/AnimatedIcon';
import { AppFooter } from '@/components/AppFooter';
import { AppSidebar } from '@/components/AppSidebar';
import { ClipboardSync } from '@/components/ClipboardSync';
import { CoachMarks } from '@/components/CoachMarks';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { ContextProducers } from '@/components/ContextProducers';
import { EmptyWorkspace } from '@/components/EmptyWorkspace';
import { GlobalContextMenuHost } from '@/components/GlobalContextMenuHost';
import { GroupHeaderActions, GroupHeaderLeftActions } from '@/components/GroupHeaderActions';
import { McpUiCommandHost } from '@/components/McpUiCommandHost';
import { MruSwitcher } from '@/components/MruSwitcher';
import { FloatingOmnibar } from '@/components/Omnibar';
import { PinnedAppsHost } from '@/components/PinnedApps';
import { PANEL_ICONS } from '@/components/panel-icons';
import { ShellLayoutProvider } from '@/components/ShellLayout';
import { TitleBar } from '@/components/TitleBar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Toaster, toast } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WindowModeIndicator } from '@/components/WindowModeIndicator';
import { WindowOverview } from '@/components/WindowOverview';
import { currentAccountEpoch, isCurrentAccount, setCurrentAccount } from '@/lib/account-epoch';
import { useSession } from '@/lib/auth-client';
import {
  installClipboardCapture,
  openClipboardManager,
  useClipboardManagerOpen,
} from '@/lib/clipboard';
import { endpointFetch, endpointUrl } from '@/lib/remote-servers/active-endpoint';
import { useEndpointEpoch } from '@/lib/remote-servers/use-active-remote-server';

// Dialogs/palette lazy-load on first open (perf budget: nothing heavy in
// the shell chunk that is not visible at first paint).
const RemoteServerStartupGate = lazy(() =>
  import('@/components/RemoteServerSwitcher').then((m) => ({
    default: m.RemoteServerStartupGate,
  })),
);
const RemoteHostKeyPromptDialog = lazy(() =>
  import('@/components/RemoteServerSwitcher').then((m) => ({
    default: m.RemoteHostKeyPromptDialog,
  })),
);
const AuthDialog = lazy(() =>
  import('@/components/AuthControls').then((m) => ({ default: m.AuthDialog })),
);
const ClipboardManagerDialog = lazy(() =>
  import('@/components/ClipboardManager').then((m) => ({ default: m.ClipboardManagerDialog })),
);
const CommandPalette = lazy(() =>
  import('@/components/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);
const ShortcutSheetDialog = lazy(() =>
  import('@/components/ShortcutSheetDialog').then((m) => ({ default: m.ShortcutSheetDialog })),
);
const HelpCenterDialog = lazy(() =>
  import('@/components/HelpCenterDialog').then((m) => ({ default: m.HelpCenterDialog })),
);
// Keychain bridge host: owns every page→vault request; lazy so vault
// crypto stays out of the shell chunk.
const KeychainBridgeHost = lazy(() =>
  import('@/components/keychain/KeychainBridgeHost').then((m) => ({
    default: m.KeychainBridgeHost,
  })),
);

import i18n from '@/i18n';
import { EDITOR_ACTION_COMMANDS, runEditorAction } from '@/lib/editor-actions';
import { EDITOR_GROUP_LAYOUTS } from '@/lib/editor-group-layout';
import { APP_VERSION } from '@/lib/help/app-version';
import { publishShellContextKeys } from '@/lib/keybinding-when/publish-shell-context-keys';
import { handleKeybindingEvent, registerCommand, runCommandById } from '@/lib/keybindings';
import {
  activatePanelById,
  applyEditorGroupLayout,
  applyLayoutPresetByIndex,
  applySecondaryEnabledSettings,
  applyTabBarPosition,
  applyTilingLayout,
  applyZenModeAreas,
  arrangeFloatingGrid,
  cascadeFloatingWindows,
  centreActiveFloatingWindow,
  clearWindowRule,
  closeActivePanel,
  createWorkspace,
  cycleDisplayZones,
  cycleFloatingWindow,
  cycleTilingLayout,
  cycleWindowFocusModeSetting,
  dockviewComponents,
  dockviewDefaultTabComponent,
  dockviewTabComponents,
  duplicateActiveWorkspace,
  editorPanelId,
  ensureLayoutWiring,
  equalizeSplits,
  focusFirstEditorGroup,
  focusWindowDirection,
  getWindowsMeta,
  initLayout,
  isSecondaryLocation,
  isSecondarySidebarSide,
  loadLayout,
  maximizeActivePanel,
  minimizePanelById,
  moveActivePanelToAdjacentDisplayZone,
  moveActivePanelToSecondarySidebar,
  moveActiveWindow,
  movePanelToAdjacentWorkspace,
  movePanelToWorkspace,
  navigateFocusHistory,
  openPanel,
  openPanelInSecondary,
  openPanelInSecondarySidebar,
  openSearchEditor,
  PANEL_IDS,
  panelTitle,
  pictureInPicturePanelById,
  prefetchPanelsOnIdle,
  removePanelFromScratchpad,
  reopenClosedEditor,
  resizeActiveWindow,
  saveLayoutPreset,
  sendPanelToScratchpad,
  setLayoutSyncHandler,
  setSecondaryPanelLocation,
  setSecondarySidebarSide,
  setSecondarySidebarVisible,
  setSecondarySidebarWidth,
  setWindowRule,
  snapActivePanel,
  snapActivePanelToDisplayZone,
  splitPanel,
  stackWindowById,
  swapWindowDirection,
  switchAdjacentWorkspace,
  switchWorkspaceByIndex,
  type TabBarPosition,
  TILING_LAYOUTS,
  toggleAlwaysOnTopById,
  toggleFloatActivePanel,
  togglePinPanelById,
  toggleScratchpad,
  toggleSecondaryPanel,
  toggleSecondarySidebar,
  toggleShowDesktop,
  toggleStickyPanelById,
  toggleWindowMode,
  useDockAreaState,
} from '@/lib/layout';

import { requestLineReveal } from '@/lib/outline';
import { PALETTE_OPEN_EVENT, requestPaletteOpen } from '@/lib/palette/palette-open-request';
import { replaceDynamicCommands } from '@/lib/palette/replace-dynamic-commands';
import { navigateShellPanelHistory, recordShellPanelActivation } from '@/lib/panel-history';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { saveWithConflictRetry } from '@/lib/save-queue/save-with-conflict-retry';
import {
  applySettings,
  getSettingsValues,
  loadLocalSettings,
  subscribeSettings,
  updateSettingsValues,
  useSetting,
} from '@/lib/settings';
import {
  noteSettingsServerUpdatedAt,
  settingsSaveQueue,
  settingsServerUpdatedAt,
} from '@/lib/settings-save-queue';

import { SNIPPETS_PATH, SNIPPETS_TEMPLATE } from '@/lib/snippets/parse-code-snippets';
import {
  parseWorkspaceSymbolResults,
  WORKSPACE_SYMBOL_QUERY,
} from '@/lib/symbols/parse-workspace-symbol-results';
import { reportSyncFailure, reportSyncStart, reportSyncSuccess } from '@/lib/sync-status';
import { parseWorkspaceTasks } from '@/lib/tasks/parse-workspace-tasks';
import {
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
  profileChain,
} from '@/lib/theme-stack';
import { resolveToastDurationMs } from '@/lib/toast/resolve-toast-duration';
import { runActiveToolbarAction, runToolbarAction } from '@/lib/toolbar';
import { TRPCProvider, useTRPC, useTRPCClient } from '@/lib/trpc';
import { stepUiScale } from '@/lib/ui-scale/step-ui-scale';
import { registerVscodeCommandAliases } from '@/lib/vscode-command-aliases';
import { useFileWatch } from '@/lib/watch';
import { useWindowTitle } from '@/lib/window-title/use-window-title';
import { preferredProfileForScheme } from '@/lib/workbench-options/preferred-profile-for-scheme';
import { resolveSecondarySidebarDefaultVisibility } from '@/lib/workbench-options/resolve-secondary-sidebar-default-visibility';
import { resolveUpdateChannel } from '@/lib/workbench-options/resolve-settings-batch4';
import type { AppRouter } from '@/server/trpc';
import { type LayoutBlob, useAppStore } from '@/store/app-store';

/**
 * Layout persistence: localStorage gives instant restore; when signed in the
 * layout also syncs to Postgres tied to the account — loaded on sign-in when
 * the server copy is newer, saved (debounced) on every layout change.
 */
function useLayoutSync() {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const { data: session } = useSession();
  const userId = session?.user.id ?? null;
  const appliedFor = useRef<string | null>(null);
  // Layout writes sequence through one revisioned queue; the debounce
  // only decides when to enqueue (docs/plans/async-ownership.md).
  const layoutQueueRef = useRef(createRevisionedSaveQueue());
  const layoutBaseRef = useRef<string | undefined>(undefined);
  const enqueueLayoutSave = useCallback(
    (blob: LayoutBlob) => {
      const epoch = currentAccountEpoch();
      const queue = layoutQueueRef.current;
      queue.enqueue(async () => {
        if (!isCurrentAccount(epoch)) return;
        reportSyncStart();
        // A 409 means the stored layout moved past our base (another
        // tab/device, or our own earlier save): re-read the current
        // base and retry this blob against it silently instead of
        // surfacing a conflict for a layout the user is looking at.
        const result = await saveWithConflictRetry(
          (baseUpdatedAt) => client.layouts.save.mutate({ data: { ...blob }, baseUpdatedAt }),
          async () => (await client.layouts.get.query()).updatedAt ?? undefined,
          layoutBaseRef.current,
        );
        reportSyncSuccess();
        layoutBaseRef.current = result.updatedAt;
        if (isCurrentAccount(epoch)) {
          useAppStore.setState({ layoutUpdatedAt: result.updatedAt });
        }
      });
      void queue.flush().catch((error: unknown) => {
        // Offline / conflict / signed out mid-save: local copy stands,
        // sync-status element shows which.
        reportSyncFailure(error);
      });
    },
    [client],
  );

  const serverLayout = useQuery({
    ...trpc.layouts.get.queryOptions(),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (!userId) {
      setLayoutSyncHandler(null);
      appliedFor.current = null;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    setLayoutSyncHandler((blob: LayoutBlob) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => enqueueLayoutSave(blob), 800);
    });
    return () => {
      if (timer) clearTimeout(timer);
      setLayoutSyncHandler(null);
    };
  }, [userId, enqueueLayoutSave]);

  useEffect(() => {
    if (!userId || serverLayout.isPending) return;
    if (!serverLayout.data?.data || !serverLayout.data.updatedAt) {
      const local = useAppStore.getState().layoutBlob;
      if (local && appliedFor.current !== `${userId}:empty`) {
        appliedFor.current = `${userId}:empty`;
        enqueueLayoutSave(local);
      }
      return;
    }
    const key = `${userId}:${serverLayout.data.updatedAt}`;
    if (appliedFor.current === key) return;
    appliedFor.current = key;
    layoutBaseRef.current = serverLayout.data.updatedAt;
    const localUpdatedAt = useAppStore.getState().layoutUpdatedAt;
    const serverNewer =
      !localUpdatedAt ||
      new Date(serverLayout.data.updatedAt).getTime() > new Date(localUpdatedAt).getTime();
    if (serverNewer && loadLayout(serverLayout.data.data)) {
      useAppStore
        .getState()
        .setLayoutBlob(serverLayout.data.data as LayoutBlob, serverLayout.data.updatedAt);
    } else if (!serverNewer) {
      // Local copy is newer: push it up so the account catches up.
      const local = useAppStore.getState().layoutBlob;
      if (local) enqueueLayoutSave(local);
    }
  }, [userId, serverLayout.data, serverLayout.isPending, enqueueLayoutSave]);
}

/**
 * Empty edge area (secondary panel / secondary sidebar): hint + "+"
 * tab-type dropdown, overlaid on the edge group's content area (below
 * its tab bar). The tab bar's own + (GroupHeaderActions) works too;
 * this is the discoverable empty state. Default is empty — no panel
 * is auto-opened here.
 */
function EdgeAreaEmptyHint({
  name,
  open,
  empty,
  location,
  size,
  onOpenPanel,
}: {
  /** e.g. 'Secondary panel' / 'Secondary sidebar'. */
  name: string;
  open: boolean;
  empty: boolean;
  location: 'bottom' | 'right' | 'left' | 'top';
  size: number;
  onOpenPanel: (id: (typeof PANEL_IDS)[number]) => void;
}) {
  if (!open || !empty || size <= 0) return null;
  // Exact content box of the area card (index.css): the edge slot is
  // padded half --main-gap, the card border is --border-width, and the
  // header (always on top) is --tabbar-height tall including its
  // border. Centring in the raw slot instead left the hint half a gap
  // + half a header off the visible content area.
  const inset = 'calc(var(--main-gap) / 2 + var(--border-width))';
  const belowHeader = 'calc(var(--main-gap) / 2 + var(--tabbar-height))';
  const contentHeight = `calc(${size}px - var(--main-gap) - var(--border-width) - var(--tabbar-height))`;
  const contentWidth = `calc(${size}px - var(--main-gap) - 2 * var(--border-width))`;
  const style: React.CSSProperties =
    location === 'bottom'
      ? { left: inset, right: inset, bottom: inset, height: contentHeight }
      : location === 'top'
        ? { left: inset, right: inset, top: belowHeader, height: contentHeight }
        : location === 'left'
          ? { left: inset, top: belowHeader, bottom: inset, width: contentWidth }
          : { right: inset, top: belowHeader, bottom: inset, width: contentWidth };
  return (
    <div
      className="pointer-events-none absolute z-10 flex flex-col items-center justify-center gap-2 overflow-hidden px-4 text-center"
      style={style}
    >
      <p className="max-w-xs text-sm text-muted-foreground">
        {name} is empty. Drag a tab here, or add one:
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" className="pointer-events-auto">
              <Plus className="size-4" /> Add tab
            </Button>
          }
        />
        <DropdownMenuContent align="center" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Open in {name.toLowerCase()}</DropdownMenuLabel>
            {PANEL_IDS.map((id) => {
              const Icon = PANEL_ICONS[id];
              return (
                <DropdownMenuItem key={id} onClick={() => onOpenPanel(id)}>
                  <Icon size={16} animateOnHover />
                  {panelTitle(id)}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function SecondaryEmptyHints() {
  const panelOpen = useAppStore((state) => state.secondaryOpen);
  const panelEmpty = useAppStore((state) => state.secondaryEmpty);
  const panelLocation = useAppStore((state) => state.secondaryLocation);
  const panelSize = useAppStore((state) => state.secondarySize);
  const sidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const sidebarEmpty = useAppStore((state) => state.secondarySidebarEmpty);
  const sidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const sidebarSize = useAppStore((state) => state.secondarySidebarSize);
  return (
    <>
      <EdgeAreaEmptyHint
        name="Secondary panel"
        open={panelOpen}
        empty={panelEmpty}
        location={panelLocation}
        size={panelSize}
        onOpenPanel={openPanelInSecondary}
      />
      <EdgeAreaEmptyHint
        name="Secondary sidebar"
        open={sidebarOpen}
        empty={sidebarEmpty}
        location={sidebarSide}
        size={sidebarSize}
        onOpenPanel={openPanelInSecondarySidebar}
      />
    </>
  );
}

function DockflowShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [helpSection, setHelpSection] = useState<
    'context' | 'tour' | 'setup' | 'whats-new' | 'about' | 'report' | null
  >(null);
  const [helpContextPanelId, setHelpContextPanelId] = useState<string | null>(null);
  const [layoutReady, setLayoutReady] = useState(false);
  // Main-area emptiness keys on grid panels only (lib/layout), never on
  // the total panel list: tabs living in the secondary area must not
  // hide the empty-workspace hint from an empty main area.
  const { mainEmpty, secondaryMaximized } = useDockAreaState();
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const sidebarCollapsed = useSetting<boolean>('appearance.sidebarCollapsed');
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const titlebarFull = useSetting<string>('appearance.titlebarPlacement') !== 'inset';
  const statusbarFull = useSetting<string>('appearance.statusbarPlacement') !== 'inset';
  const mainCorners = useSetting<string>('appearance.mainCorners');
  const secondaryOpen = useAppStore((state) => state.secondaryOpen);
  const secondaryLocation = useAppStore((state) => state.secondaryLocation);
  const secondaryLocationSetting = useSetting<string>('general.secondaryPanelLocation');
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const secondarySidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const sidebarWidthSetting = useSetting<number>('appearance.sidebarWidth');
  const secondarySidebarDefaultVisibility = useSetting<string>(
    'workbench.secondarySideBarDefaultVisibility',
  );
  const autoDetectColorScheme = useSetting<boolean>('window.autoDetectColorScheme');
  const preferredDarkColorTheme = useSetting<string>('workbench.preferredDarkColorTheme');
  const preferredLightColorTheme = useSetting<string>('workbench.preferredLightColorTheme');
  const profileStateSetting = useSetting<unknown>('appearance.profileState');
  const zenMode = useAppStore((state) => state.zenMode);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  // Layout edit mode guarantees every chrome surface is present and
  // selectable: zen/hidden/collapsed state shows as badges in the
  // editor, never by removing the surface being edited.
  const chromeHidden = zenMode && !shellEditMode;
  const secondarySidebarSideSetting = useSetting<string>('general.secondarySidebarSide');
  const secondarySidebarWidthSetting = useSetting<number>('general.secondarySidebarWidth');
  const centeredLayout = useSetting<boolean>('general.centeredLayout') === true;
  const centeredLayoutWidth = useSetting<number>('general.centeredLayoutWidth');
  const zenCenterLayout = useSetting<boolean>('general.zenCenterLayout') !== false;
  const zenSilentNotifications = useSetting<boolean>('general.zenSilentNotifications') !== false;
  const notificationsDoNotDisturb =
    useSetting<boolean>('general.notificationsDoNotDisturb') === true;
  const toastDuration = useSetting<number>('appearance.toastDuration');
  const mainCentered = centeredLayout || (zenMode && zenCenterLayout);
  const secondaryPanelEnabled = useSetting<boolean>('general.secondaryPanelEnabled');
  const secondarySidebarEnabled = useSetting<boolean>('general.secondarySidebarEnabled');
  // The pinned rail is a section of the one shell sidebar (AppSidebar),
  // never a separate surface beside it.
  const [sidebarOpen, setSidebarOpen] = useState(
    () => loadLocalSettings().values['appearance.sidebarCollapsed'] !== true,
  );
  const { data: session } = useSession();
  const client = useTRPCClient();
  useLayoutSync();
  useFileWatch();
  useWindowTitle();

  // Apply persisted settings (theme, language, omnibar location, …) on load.
  useEffect(() => {
    applySettings(loadLocalSettings().values);
  }, []);

  // Clipboard history capture (copy/cut/paste anywhere in the app).
  useEffect(() => installClipboardCapture(), []);

  // Warm panel chunks on idle so first panel opens are instant;
  // general.prefetchStrategy picks pinned (default) / recents / all / off.
  const prefetchStrategy = useSetting<string>('general.prefetchStrategy');
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per launch, launch strategy value
  useEffect(() => {
    const state = useAppStore.getState();
    const layoutText = state.layoutBlob ? JSON.stringify(state.layoutBlob) : '';
    const recents = PANEL_IDS.filter((id) => layoutText.includes(`"${id}"`));
    const strategy =
      prefetchStrategy === 'recents' || prefetchStrategy === 'all' || prefetchStrategy === 'off'
        ? prefetchStrategy
        : 'pinned';
    prefetchPanelsOnIdle(strategy, state.pinnedPanels, recents);
  }, []);

  // Tab bar position setting applies live (also set by dragging the
  // tab bar in layout edit mode).
  const tabBarPosition = useSetting<string>('appearance.tabBarPosition');
  // biome-ignore lint/correctness/useExhaustiveDependencies: layoutReady re-applies once Dockview exists
  useEffect(() => {
    if (['top', 'bottom', 'left', 'right'].includes(tabBarPosition)) {
      applyTabBarPosition(tabBarPosition as TabBarPosition);
    }
  }, [tabBarPosition, layoutReady]);

  // Sidebar collapsed setting applies live.
  useEffect(() => {
    if (typeof sidebarCollapsed === 'boolean') setSidebarOpen(!sidebarCollapsed);
  }, [sidebarCollapsed]);

  // Secondary panel location setting applies live (moves its tabs).
  useEffect(() => {
    if (
      isSecondaryLocation(secondaryLocationSetting) &&
      secondaryLocationSetting !== useAppStore.getState().secondaryLocation
    ) {
      setSecondaryPanelLocation(secondaryLocationSetting);
    }
  }, [secondaryLocationSetting]);

  // Preferred colour themes: while auto-detect colour scheme is on,
  // the profile named for the resolved OS scheme is activated through
  // the same path as the profile picker (docs/plans/
  // vscode-panel-preferred-themes.md). Guarded so a manual profile
  // pick is only overridden when the target actually changes.
  const preferredSwitchRef = useRef<string | null>(null);
  useEffect(() => {
    const state = parseProfileState(profileStateSetting);
    const target = preferredProfileForScheme({
      autoDetectColorScheme,
      scheme: resolvedTheme,
      preferredDarkColorTheme,
      preferredLightColorTheme,
      activeProfileId: state.activeProfileId,
    });
    if (!target || preferredSwitchRef.current === target) return;
    preferredSwitchRef.current = target;
    void (async () => {
      await Promise.all(
        profileChain(state, target).map((profile) => ensureBuiltinProfile(profile.manifest.id)),
      );
      const current = parseProfileState(getSettingsValues()['appearance.profileState']);
      const patch = profileActivationPatch(getSettingsValues(), current, target);
      if (patch) updateSettingsValues(patch);
      else preferredSwitchRef.current = null;
    })();
  }, [
    autoDetectColorScheme,
    preferredDarkColorTheme,
    preferredLightColorTheme,
    profileStateSetting,
    resolvedTheme,
  ]);

  // Secondary areas disabled (setting/profile) hide immediately.
  // biome-ignore lint/correctness/useExhaustiveDependencies: settings are the trigger; the helper re-reads them
  useEffect(() => {
    applySecondaryEnabledSettings();
  }, [secondaryPanelEnabled, secondarySidebarEnabled]);

  // One sidebar slot: the tab area follows the canonical sidebar
  // position live (legacy secondary side is a fallback in layout.ts).
  useEffect(() => {
    if (
      isSecondarySidebarSide(sidebarPosition) &&
      sidebarPosition !== useAppStore.getState().secondarySidebarSide
    ) {
      setSecondarySidebarSide(sidebarPosition);
    }
  }, [sidebarPosition]);

  // Tab bar position setting applies live (also set by dragging the
  // tab bar in layout edit mode).
  // biome-ignore lint/correctness/useExhaustiveDependencies: layoutReady re-applies once Dockview exists
  useEffect(() => {
    if (['top', 'bottom', 'left', 'right'].includes(tabBarPosition)) {
      applyTabBarPosition(tabBarPosition as TabBarPosition);
    }
  }, [tabBarPosition, layoutReady]);

  // Legacy secondary sidebar side/width apply live when the canonical
  // appearance.sidebar* values are unset (migration fallbacks; the
  // canonical values win when present). First run is skipped so a
  // restored layout is not overridden on load.
  const legacySecondarySeen = useRef(false);
  useEffect(() => {
    if (!legacySecondarySeen.current) {
      legacySecondarySeen.current = true;
      return;
    }
    if (
      !isSecondarySidebarSide(sidebarPosition) &&
      isSecondarySidebarSide(secondarySidebarSideSetting) &&
      secondarySidebarSideSetting !== useAppStore.getState().secondarySidebarSide
    ) {
      setSecondarySidebarSide(secondarySidebarSideSetting);
    }
  }, [secondarySidebarSideSetting, sidebarPosition]);
  const legacySecondaryWidthSeen = useRef(false);
  useEffect(() => {
    if (!legacySecondaryWidthSeen.current) {
      legacySecondaryWidthSeen.current = true;
      return;
    }
    if (
      typeof sidebarWidthSetting !== 'number' &&
      typeof secondarySidebarWidthSetting === 'number'
    ) {
      setSecondarySidebarWidth(secondarySidebarWidthSetting);
    }
  }, [secondarySidebarWidthSetting, sidebarWidthSetting]);

  // Canonical sidebar width applies live to the tab area when open. First run
  // is skipped: a restored layout's dragged width wins over the
  // default until the user actually changes the setting.
  // workbench.secondarySideBarDefaultVisibility: a default, not a
  // lock — the restored layout wins on load (first value skipped,
  // like the width setting below); changing it shows/hides now.
  const defaultVisibilitySeen = useRef(false);
  useEffect(() => {
    if (!defaultVisibilitySeen.current) {
      defaultVisibilitySeen.current = true;
      return;
    }
    setSecondarySidebarVisible(
      resolveSecondarySidebarDefaultVisibility(secondarySidebarDefaultVisibility) === 'visible',
    );
  }, [secondarySidebarDefaultVisibility]);

  const widthSettingSeen = useRef(false);
  useEffect(() => {
    if (!widthSettingSeen.current) {
      widthSettingSeen.current = true;
      return;
    }
    if (typeof sidebarWidthSetting === 'number') {
      setSecondarySidebarWidth(sidebarWidthSetting);
    }
  }, [sidebarWidthSetting]);

  // Account identity for async work + mirrors: on sign-in/out/switch,
  // apply that account's own local settings before any sync write, so
  // values only ever belong to the current account.
  const shellUserId = session?.user.id ?? null;
  const shellAccountRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    setCurrentAccount(shellUserId);
    if (shellAccountRef.current === shellUserId) return;
    const first = shellAccountRef.current === undefined;
    shellAccountRef.current = shellUserId;
    if (first && !shellUserId) return;
    applySettings(loadLocalSettings(shellUserId).values);
  }, [shellUserId]);

  // Account-sync settings changes made outside the Settings panel
  // (pinned panels, keybindings) — debounced, merged record, sequenced
  // through the shared settings save queue. The last-synced snapshot
  // decides what is a change, so the first real change after sign-in
  // syncs like every other (docs/plans/async-ownership.md).
  useEffect(() => {
    if (!shellUserId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastSynced = JSON.stringify(getSettingsValues());
    const unsubscribe = subscribeSettings(() => {
      const snapshot = JSON.stringify(getSettingsValues());
      if (snapshot === lastSynced) return;
      lastSynced = snapshot;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const epoch = currentAccountEpoch();
        const data = JSON.parse(snapshot) as Record<string, unknown>;
        settingsSaveQueue.enqueue(async () => {
          if (!isCurrentAccount(epoch)) return;
          reportSyncStart();
          const result = await client.settings.save.mutate({
            data,
            baseUpdatedAt: settingsServerUpdatedAt() ?? undefined,
          });
          reportSyncSuccess();
          noteSettingsServerUpdatedAt(result.updatedAt);
        });
        void settingsSaveQueue.flush().catch((error: unknown) => {
          // Local copy stands; next change retries. Sync-status shows it.
          reportSyncFailure(error);
        });
      }, 800);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [shellUserId, client]);

  // HMR can reload layout/store modules without remounting Dockview, which
  // would strand openPanel/openFile; re-assert the wiring on every render.
  useEffect(() => {
    ensureLayoutWiring();
  });

  // Zen mode (general customisation, every profile): hide all shell
  // chrome + edge areas, centre the main area, optionally full screen.
  // Esc exits (dialogs keep their own Esc); state restores on exit.
  const toggleZen = useCallback(() => {
    const next = !useAppStore.getState().zenMode;
    useAppStore.getState().setZenMode(next);
    applyZenModeAreas(next);
    const values = loadLocalSettings().values;
    if (values['general.zenRestore'] === true) {
      try {
        localStorage.setItem('dockflow-zen', next ? '1' : '0');
      } catch {
        // storage unavailable: zen simply does not restore
      }
    }
    if (values['general.zenFullScreen'] === true) {
      if (next) void document.documentElement.requestFullscreen().catch(() => undefined);
      else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    }
  }, []);
  const toggleZenRef = useRef(toggleZen);
  toggleZenRef.current = toggleZen;
  // Placement to restore when the activity bar is toggled back on.
  const lastPinnedPlacement = useRef('activity-bar');
  useEffect(() => {
    if (loadLocalSettings().values['general.zenRestore'] !== true) return;
    try {
      if (localStorage.getItem('dockflow-zen') === '1' && !useAppStore.getState().zenMode) {
        toggleZenRef.current();
      }
    } catch {
      // ignore
    }
    // once on launch
  }, []);
  useEffect(() => {
    if (!zenMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      event.stopPropagation();
      toggleZenRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [zenMode]);

  // Central keybindings: register shell commands, one global listener.
  useEffect(() => {
    const disposers = [
      registerCommand({
        id: 'palette.open',
        label: 'Command palette / open file',
        category: 'General',
        defaultBinding: 'mod+k',
        handler: () => setPaletteOpen((open) => !open),
      }),
      registerCommand({
        id: 'file.save',
        label: 'Save file',
        category: 'File',
        defaultBinding: 'mod+s',
        handler: () => runActiveToolbarAction('file.save'),
      }),
      registerCommand({
        id: 'edit.undo',
        label: 'Undo',
        category: 'Edit',
        defaultBinding: 'mod+z',
        handler: () => {
          if (!runActiveToolbarAction('edit.undo')) document.execCommand('undo');
        },
      }),
      registerCommand({
        id: 'edit.redo',
        label: 'Redo',
        category: 'Edit',
        defaultBinding: 'mod+shift+z',
        handler: () => {
          if (!runActiveToolbarAction('edit.redo')) document.execCommand('redo');
        },
      }),
      registerCommand({
        id: 'edit.clipboard-history',
        label: 'Clipboard history',
        category: 'Edit',
        defaultBinding: 'mod+shift+v',
        handler: openClipboardManager,
      }),
      registerCommand({
        id: 'db.run-sql',
        label: 'Run SQL',
        category: 'Database',
        defaultBinding: 'mod+enter',
        handler: () => runActiveToolbarAction('db.run-sql'),
      }),
      registerCommand({
        id: 'window.close-panel',
        label: 'Close active panel',
        category: 'Window',
        defaultBinding: 'mod+w',
        handler: closeActivePanel,
      }),
      registerCommand({
        id: 'window.reopen-closed',
        label: 'Reopen closed editor',
        category: 'Window',
        defaultBinding: 'mod+shift+t',
        handler: reopenClosedEditor,
      }),
      registerCommand({
        id: 'editor.toggle-readonly',
        label: 'Toggle active editor readonly',
        category: 'Editor',
        defaultBinding: '',
        handler: () => {
          const state = useAppStore.getState();
          const activeId = state.activePanelId;
          if (!activeId?.startsWith('editor:')) return;
          const path = activeId.slice('editor:'.length);
          if (state.toggleReadonlyFile(path) === 'dirty') {
            toast.add({
              title: 'Save first',
              description: 'A file with unsaved changes cannot become readonly.',
            });
          }
        },
      }),
      registerCommand({
        id: 'window.toggle-pin-tab',
        label: 'Pin / unpin active tab',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const activeId = useAppStore.getState().activePanelId;
          if (activeId) togglePinPanelById(activeId);
        },
      }),
      registerCommand({
        id: 'window.maximize',
        label: 'Maximize / restore panel',
        category: 'Window',
        defaultBinding: 'mod+shift+m',
        handler: maximizeActivePanel,
      }),
      // Desktop window manager (docs/plans/desktop-tiling.md): tiled and
      // floating windows are peers; all commands rebindable.
      ...TILING_LAYOUTS.map((layout) =>
        registerCommand({
          id: `window.tiling-${layout.id}`,
          label: `Tiling layout: ${layout.label}`,
          category: 'Window',
          defaultBinding: '',
          handler: () => applyTilingLayout(layout.id),
        }),
      ),
      registerCommand({
        id: 'window.tile-all-panels',
        label: 'Tile all panels (one window each)',
        category: 'Window',
        defaultBinding: '',
        handler: () => applyTilingLayout(getWindowsMeta().tilingLayout, true),
      }),
      registerCommand({
        id: 'window.cycle-tiling-layout',
        label: 'Cycle tiling layout',
        category: 'Window',
        defaultBinding: 'mod+alt+t',
        handler: () => cycleTilingLayout(),
      }),
      registerCommand({
        id: 'window.equalize-splits',
        label: 'Equalize splits',
        category: 'Window',
        defaultBinding: 'mod+alt+e',
        handler: () => equalizeSplits(),
      }),
      registerCommand({
        id: 'window.toggle-float',
        label: 'Float / tile window',
        category: 'Window',
        defaultBinding: 'mod+alt+f',
        handler: () => toggleFloatActivePanel(),
      }),
      registerCommand({
        id: 'window.minimize',
        label: 'Minimize window',
        category: 'Window',
        defaultBinding: 'mod+alt+m',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) minimizePanelById(id);
        },
      }),
      registerCommand({
        id: 'window.always-on-top',
        label: 'Toggle always on top',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) toggleAlwaysOnTopById(id);
        },
      }),
      registerCommand({
        id: 'window.raise',
        label: 'Raise window',
        category: 'Window',
        defaultBinding: 'mod+alt+pageup',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) stackWindowById(id, 'raise');
        },
      }),
      registerCommand({
        id: 'window.lower',
        label: 'Lower window',
        category: 'Window',
        defaultBinding: 'mod+alt+pagedown',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) stackWindowById(id, 'lower');
        },
      }),
      registerCommand({
        id: 'window.bring-to-front',
        label: 'Bring window to front',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+pageup',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) stackWindowById(id, 'front');
        },
      }),
      registerCommand({
        id: 'window.send-to-back',
        label: 'Send window to back',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+pagedown',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) stackWindowById(id, 'back');
        },
      }),
      registerCommand({
        id: 'window.picture-in-picture',
        label: 'Picture in picture',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) pictureInPicturePanelById(id);
        },
      }),
      registerCommand({
        id: 'window.rule-float-active',
        label: 'Window rule: always open this panel floating',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) setWindowRule({ match: id, mode: 'floating' });
        },
      }),
      registerCommand({
        id: 'window.rule-tile-active',
        label: 'Window rule: always open this panel tiled',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) setWindowRule({ match: id, mode: 'tiled' });
        },
      }),
      registerCommand({
        id: 'window.rule-clear-active',
        label: 'Window rule: clear rule for this panel',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) clearWindowRule(id);
        },
      }),
      registerCommand({
        id: 'window.overview',
        label: 'Window overview',
        category: 'Window',
        defaultBinding: 'mod+alt+o',
        handler: () => window.dispatchEvent(new CustomEvent('dockflow:window-overview')),
      }),
      ...(
        [
          ['left', 'mod+alt+left'],
          ['right', 'mod+alt+right'],
          ['up', 'mod+alt+up'],
          ['down', 'mod+alt+down'],
        ] as const
      ).flatMap(([direction, binding]) => [
        registerCommand({
          id: `window.focus-${direction}`,
          label: `Focus window ${direction}`,
          category: 'Window',
          defaultBinding: binding,
          handler: () => focusWindowDirection(direction),
        }),
        registerCommand({
          id: `window.swap-${direction}`,
          label: `Swap window ${direction}`,
          category: 'Window',
          defaultBinding: binding.replace('mod+alt+', 'mod+alt+shift+'),
          handler: () => swapWindowDirection(direction),
        }),
        registerCommand({
          id: `window.resize-${direction}`,
          label: `Resize window ${direction}`,
          category: 'Window',
          defaultBinding: binding.replace('mod+alt+', 'mod+alt+ctrl+'),
          handler: () => resizeActiveWindow(direction),
        }),
        registerCommand({
          id: `window.move-${direction}`,
          label: `Move floating window ${direction}`,
          category: 'Window',
          defaultBinding: '',
          handler: () => moveActiveWindow(direction),
        }),
      ]),
      ...(
        [
          ['left-half', 'Snap left half', 'mod+alt+1'],
          ['right-half', 'Snap right half', 'mod+alt+2'],
          ['top-half', 'Snap top half', ''],
          ['bottom-half', 'Snap bottom half', ''],
          ['top-left', 'Snap top-left quarter', ''],
          ['top-right', 'Snap top-right quarter', ''],
          ['bottom-left', 'Snap bottom-left quarter', ''],
          ['bottom-right', 'Snap bottom-right quarter', ''],
          ['full', 'Snap full screen', 'mod+alt+enter'],
        ] as const
      ).map(([zone, label, defaultBinding]) =>
        registerCommand({
          id: `window.snap-${zone}`,
          label,
          category: 'Window',
          defaultBinding,
          handler: () => snapActivePanel(zone),
        }),
      ),
      registerCommand({
        id: 'workspace.create',
        label: 'New workspace',
        category: 'Window',
        defaultBinding: 'mod+alt+n',
        handler: () => createWorkspace(),
      }),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [
        registerCommand({
          id: `workspace.switch-${n}`,
          label: `Switch to workspace ${n}`,
          category: 'Window',
          defaultBinding: `mod+ctrl+${n}`,
          handler: () => switchWorkspaceByIndex(n - 1),
        }),
        registerCommand({
          id: `workspace.move-window-${n}`,
          label: `Move window to workspace ${n}`,
          category: 'Window',
          defaultBinding: `mod+ctrl+shift+${n}`,
          handler: () => {
            const id = useAppStore.getState().activePanelId;
            const slot = getWindowsMeta().workspaces[n - 1];
            if (id && slot) movePanelToWorkspace(id, slot.id);
          },
        }),
      ]),
      registerCommand({
        id: 'window.cascade-floating',
        label: 'Cascade floating windows',
        category: 'Window',
        defaultBinding: '',
        handler: () => cascadeFloatingWindows(),
      }),
      registerCommand({
        id: 'window.centre-floating',
        label: 'Centre floating window',
        category: 'Window',
        defaultBinding: '',
        handler: () => centreActiveFloatingWindow(),
      }),
      registerCommand({
        id: 'window.cycle-floating',
        label: 'Cycle floating windows',
        category: 'Window',
        defaultBinding: '',
        handler: () => cycleFloatingWindow(1),
      }),
      registerCommand({
        id: 'window.cycle-floating-reverse',
        label: 'Cycle floating windows (reverse)',
        category: 'Window',
        defaultBinding: '',
        handler: () => cycleFloatingWindow(-1),
      }),
      registerCommand({
        id: 'window.toggle-sticky',
        label: 'Toggle sticky window (all workspaces)',
        category: 'Window',
        defaultBinding: 'mod+alt+s',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) toggleStickyPanelById(id);
        },
      }),
      registerCommand({
        id: 'window.show-desktop',
        label: 'Show desktop (minimize/restore all)',
        category: 'Window',
        defaultBinding: 'mod+alt+d',
        handler: () => toggleShowDesktop(),
      }),
      registerCommand({
        id: 'window.scratchpad-send',
        label: 'Send window to scratchpad',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+s',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) sendPanelToScratchpad(id);
        },
      }),
      registerCommand({
        id: 'window.scratchpad-toggle',
        label: 'Toggle scratchpad window',
        category: 'Window',
        defaultBinding: 'mod+alt+`',
        handler: () => toggleScratchpad(),
      }),
      registerCommand({
        id: 'window.scratchpad-remove',
        label: 'Remove window from scratchpad',
        category: 'Window',
        defaultBinding: '',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) removePanelFromScratchpad(id);
        },
      }),
      registerCommand({
        id: 'window.focus-back',
        label: 'Focus previous window (history)',
        category: 'Window',
        defaultBinding: 'mod+alt+,',
        handler: () => navigateFocusHistory(-1),
      }),
      registerCommand({
        id: 'window.focus-forward',
        label: 'Focus next window (history)',
        category: 'Window',
        defaultBinding: 'mod+alt+.',
        handler: () => navigateFocusHistory(1),
      }),
      registerCommand({
        id: 'window.move-mode',
        label: 'Move window mode (arrows/hjkl, Enter to exit)',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+m',
        handler: () => toggleWindowMode('move'),
      }),
      registerCommand({
        id: 'window.resize-mode',
        label: 'Resize window mode (arrows/hjkl, Enter to exit)',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+r',
        handler: () => toggleWindowMode('resize'),
      }),
      registerCommand({
        id: 'window.cycle-focus-mode',
        label: 'Cycle window focus mode',
        category: 'Window',
        defaultBinding: '',
        handler: () => cycleWindowFocusModeSetting(),
      }),
      registerCommand({
        id: 'window.arrange-floating-grid',
        label: 'Arrange floating windows in grid',
        category: 'Window',
        defaultBinding: '',
        handler: () => arrangeFloatingGrid(),
      }),
      registerCommand({
        id: 'window.save-layout-preset',
        label: 'Save layout preset',
        category: 'Window',
        defaultBinding: '',
        handler: () => saveLayoutPreset(),
      }),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
        registerCommand({
          id: `window.apply-layout-preset-${n}`,
          label: `Apply layout preset ${n}`,
          category: 'Window',
          defaultBinding: '',
          handler: () => applyLayoutPresetByIndex(n - 1),
        }),
      ),
      registerCommand({
        id: 'window.cycle-display-zones',
        label: 'Cycle display zones layout',
        category: 'Window',
        defaultBinding: '',
        handler: () => cycleDisplayZones(),
      }),
      registerCommand({
        id: 'window.move-to-next-display',
        label: 'Move window to next display zone',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+]',
        handler: () => moveActivePanelToAdjacentDisplayZone(1),
      }),
      registerCommand({
        id: 'window.move-to-previous-display',
        label: 'Move window to previous display zone',
        category: 'Window',
        defaultBinding: 'mod+alt+shift+[',
        handler: () => moveActivePanelToAdjacentDisplayZone(-1),
      }),
      ...[1, 2, 3, 4].map((n) =>
        registerCommand({
          id: `window.snap-to-display-${n}`,
          label: `Snap window to display zone ${n}`,
          category: 'Window',
          defaultBinding: '',
          handler: () => snapActivePanelToDisplayZone(n - 1),
        }),
      ),
      registerCommand({
        id: 'workspace.duplicate',
        label: 'Duplicate workspace',
        category: 'Window',
        defaultBinding: '',
        handler: () => duplicateActiveWorkspace(),
      }),
      registerCommand({
        id: 'workspace.next',
        label: 'Next workspace',
        category: 'Window',
        defaultBinding: 'mod+ctrl+right',
        handler: () => switchAdjacentWorkspace(1),
      }),
      registerCommand({
        id: 'workspace.previous',
        label: 'Previous workspace',
        category: 'Window',
        defaultBinding: 'mod+ctrl+left',
        handler: () => switchAdjacentWorkspace(-1),
      }),
      registerCommand({
        id: 'workspace.move-window-next',
        label: 'Move window to next workspace and follow',
        category: 'Window',
        defaultBinding: 'mod+ctrl+shift+right',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) movePanelToAdjacentWorkspace(id, 1);
        },
      }),
      registerCommand({
        id: 'workspace.move-window-previous',
        label: 'Move window to previous workspace and follow',
        category: 'Window',
        defaultBinding: 'mod+ctrl+shift+left',
        handler: () => {
          const id = useAppStore.getState().activePanelId;
          if (id) movePanelToAdjacentWorkspace(id, -1);
        },
      }),
      registerCommand({
        id: 'view.split-right',
        label: 'Split right',
        category: 'View',
        defaultBinding: 'mod+\\',
        handler: () => splitPanel('right'),
      }),
      registerCommand({
        id: 'view.split-below',
        label: 'Split below',
        category: 'View',
        defaultBinding: 'mod+shift+\\',
        handler: () => splitPanel('below'),
      }),
      ...EDITOR_GROUP_LAYOUTS.map((preset) =>
        registerCommand({
          id: `view.editor-layout-${preset.id}`,
          label: `Editor Layout: ${preset.label}`,
          category: 'View',
          defaultBinding: '',
          handler: () => applyEditorGroupLayout(preset.id),
        }),
      ),
      registerCommand({
        id: 'view.toggle-secondary-panel',
        label: 'Toggle secondary panel',
        category: 'View',
        defaultBinding: 'mod+j',
        handler: toggleSecondaryPanel,
      }),
      registerCommand({
        id: 'view.toggle-secondary-sidebar',
        label: 'Toggle secondary sidebar',
        category: 'View',
        defaultBinding: 'mod+alt+b',
        handler: toggleSecondarySidebar,
      }),
      registerCommand({
        id: 'view.toggle-zen',
        label: 'Toggle Zen Mode',
        category: 'View',
        defaultBinding: 'mod+k z',
        handler: () => toggleZenRef.current(),
      }),
      registerCommand({
        id: 'view.toggle-centered-layout',
        label: 'Toggle Centred Layout',
        category: 'View',
        defaultBinding: '',
        handler: () =>
          updateSettingsValues({
            'general.centeredLayout': loadLocalSettings().values['general.centeredLayout'] !== true,
          }),
      }),
      // UI zoom keeps mod+=/-/0 free for the Browser/PDF panels' own
      // zoom, so the whole-interface scale lives on mod+alt+=/-/0.
      ...(
        [
          ['view.zoom-in', 'Zoom in (UI)', 'mod+alt+=', 1],
          ['view.zoom-out', 'Zoom out (UI)', 'mod+alt+-', -1],
        ] as const
      ).map(([id, label, defaultBinding, direction]) =>
        registerCommand({
          id,
          label,
          category: 'View',
          defaultBinding,
          handler: () =>
            updateSettingsValues({
              'appearance.uiScale': stepUiScale(
                loadLocalSettings().values['appearance.uiScale'],
                direction,
              ),
            }),
        }),
      ),
      registerCommand({
        id: 'view.zoom-reset',
        label: 'Reset zoom (UI)',
        category: 'View',
        defaultBinding: 'mod+alt+0',
        handler: () => updateSettingsValues({ 'appearance.uiScale': 100 }),
      }),
      registerCommand({
        id: 'view.edit-shell-layout',
        label: 'Edit shell layout',
        category: 'View',
        defaultBinding: 'mod+shift+l',
        handler: () => {
          const store = useAppStore.getState();
          store.setShellEditMode(!store.shellEditMode);
        },
      }),
      registerCommand({
        id: 'help.contextual',
        label: 'Help for this panel',
        category: 'Help',
        defaultBinding: '',
        handler: () => {
          setHelpContextPanelId(useAppStore.getState().activePanelId);
          setHelpSection('context');
        },
      }),
      registerCommand({
        id: 'help.shortcuts',
        label: 'Keyboard shortcuts',
        category: 'Help',
        defaultBinding: 'shift+/',
        handler: () => setShortcutsOpen((open) => !open),
      }),
      ...(
        [
          ['help.tour', 'Guided tour', 'tour'],
          ['help.setup', 'Setup checklist', 'setup'],
          ['help.whats-new', "What's new", 'whats-new'],
          ['help.about', 'About Dockflow', 'about'],
          ['help.report-problem', 'Report a problem', 'report'],
        ] as const
      ).map(([id, label, section]) =>
        registerCommand({
          id,
          label,
          category: 'Help',
          defaultBinding: '',
          handler: () => setHelpSection(section),
        }),
      ),
      registerCommand({
        id: 'general.settings',
        label: 'Open settings',
        category: 'General',
        defaultBinding: 'mod+,',
        handler: () => openPanel('settings'),
      }),
      ...PANEL_IDS.map((id) =>
        registerCommand({
          id: `panel.open.${id}`,
          label: `Open ${panelTitle(id)}`,
          category: 'Panels',
          defaultBinding: '',
          handler: () => openPanel(id),
        }),
      ),
      // Canonical targets for command aliases (VS Code catalogue in
      // lib/vscode-command-aliases.ts): toolbar-delegating like file.save,
      // plus settings-tab and terminal toggles.
      registerCommand({
        id: 'file.save-as',
        label: 'Save as',
        category: 'File',
        defaultBinding: '',
        handler: () => runActiveToolbarAction('file.save-as'),
      }),
      ...(
        [
          ['git.stage-all-command', 'Stage all changes', 'git.stage-all'],
          ['git.unstage-all-command', 'Unstage all changes', 'git.unstage-all'],
          ['git.commit-command', 'Commit', 'git.commit'],
          ['git.pull-command', 'Pull', 'git.pull'],
          ['git.push-command', 'Push', 'git.push'],
          ['git.branch-command', 'Create branch', 'git.new-branch'],
          ['git.checkout-command', 'Checkout branch', 'git.branches'],
          ['git.stash-command', 'Stash changes', 'git.stash'],
          ['git.merge-command', 'Merge branch', 'git.merge'],
        ] as const
      ).map(([id, label, actionId]) =>
        registerCommand({
          id,
          label,
          category: 'Source Control',
          defaultBinding: '',
          handler: () => runActiveToolbarAction(actionId),
        }),
      ),
      registerCommand({
        id: 'search.open-editor',
        label: 'Open new search editor',
        category: 'Search',
        defaultBinding: '',
        handler: () => {
          const selected = window.getSelection()?.toString().trim() ?? '';
          openSearchEditor(
            selected && !selected.includes('\n') ? { query: selected.slice(0, 200) } : undefined,
          );
        },
      }),
      registerCommand({
        id: 'terminal.toggle',
        label: 'Toggle terminal',
        category: 'Terminal',
        defaultBinding: '',
        handler: () => {
          if (useAppStore.getState().activePanelId === 'terminal') closeActivePanel();
          else openPanel('terminal');
        },
      }),
      ...(
        [
          ['general.keybindings', 'Open keyboard shortcuts', 'keybindings'],
          ['general.select-theme', 'Select colour theme / profile', 'profiles'],
          ['general.settings-json', 'Open settings JSON', 'json'],
          ['general.keybindings-json', 'Open keybindings JSON', 'keybindings'],
          ['general.select-icon-theme', 'Select icon theme / profile', 'profiles'],
          ['general.manage-profiles', 'Manage profiles', 'profiles'],
          ['general.extensions', 'Show extensions (language servers)', 'language-servers'],
          ['general.sync-configure', 'Configure settings sync', 'form'],
        ] as const
      ).map(([id, label, tab]) =>
        registerCommand({
          id,
          label,
          category: 'General',
          defaultBinding: '',
          handler: () => {
            try {
              sessionStorage.setItem('dockflow.pendingSettingsTab', tab);
            } catch {
              // Event below still covers the already-open case.
            }
            openPanel('settings');
            window.dispatchEvent(new CustomEvent('dockflow:settings-tab', { detail: tab }));
          },
        }),
      ),
      registerVscodeCommandAliases(),
    ];
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useAppStore.getState();
      publishShellContextKeys(
        {
          hiddenRegions: state.shellLayout.hiddenRegions ?? [],
          zenMode: state.zenMode,
          secondaryOpen: state.secondaryOpen,
          secondarySidebarOpen: state.secondarySidebarOpen,
          activePanelId: state.activePanelId,
          panelIds: state.panelIds,
        },
        event.target as HTMLElement | null,
      );
      handleKeybindingEvent(event);
    };
    const onOpenPalette = () => setPaletteOpen(true);
    const onHelp = (event: Event) => {
      const detail = (event as CustomEvent<string | { section: string; panelId?: string | null }>)
        .detail;
      const section = typeof detail === 'string' ? detail : detail.section;
      if (section === 'shortcuts') setShortcutsOpen(true);
      else if (section === 'context') {
        setHelpContextPanelId(
          typeof detail === 'string'
            ? useAppStore.getState().activePanelId
            : (detail.panelId ?? useAppStore.getState().activePanelId),
        );
        setHelpSection('context');
      } else if (
        section === 'tour' ||
        section === 'setup' ||
        section === 'whats-new' ||
        section === 'about' ||
        section === 'report'
      )
        setHelpSection(section);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('dockflow:open-palette', onOpenPalette);
    window.addEventListener('dockflow:help', onHelp);
    return () => {
      for (const dispose of disposers) dispose();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('dockflow:open-palette', onOpenPalette);
      window.removeEventListener('dockflow:help', onHelp);
  }, []);

  return (
    <div
      data-zen-mode={zenMode || undefined}
      data-window-backdrop
      data-centered-layout={mainCentered || undefined}
      className={`${resolvedTheme === 'dark' ? 'dark' : 'light'} h-dvh text-(--shell-foreground)`}
      style={
          '--shell-sidebar-top': titlebarFull ? 'var(--titlebar-height-px)' : '0px',
          '--shell-sidebar-bottom': statusbarFull ? 'var(--statusbar-height-px)' : '0px',
        } as React.CSSProperties
      }
    >
      <a href="#main-content" className="skip-link">
        Skip to workspace
      </a>
      <SidebarProvider
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className="h-full min-h-0 flex-col"
      >
        <ShellLayoutProvider>
          {titlebarFull && !zenMode ? <TitleBar /> : null}
          {zenMode ? null : <PinnedAppsHost position="top" />}
          <GlobalContextMenuHost onOpenPalette={() => setPaletteOpen(true)} />
          <div
            className={`flex min-h-0 w-full flex-1 ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}
          >
            {zenMode ? null : <AppSidebar />}
            <SidebarInset className="min-h-0 min-w-0">
              {!titlebarFull && !zenMode ? <TitleBar /> : null}
              {/* Uniform --main-inset gap on all sides (main↔titlebar/
                  sidebar/statusbar/window edge, main↔secondary, split
                  groups): <main> pads half the inset, each group card is
                  padded the other half inside its Dockview slot
                  (index.css), so every visible gap is exactly
                  --main-inset and the grid fills this content box
                  exactly — no margin/padding compensation anywhere. */}
              <main
                id="main-content"
                tabIndex={-1}
                className="relative min-h-0 w-full flex-1 self-center bg-transparent p-[calc(var(--main-gap)/2)] outline-none"
                style={
                  mainCentered
                    ? {
                        maxWidth:
                          typeof centeredLayoutWidth === 'number' ? centeredLayoutWidth : 900,
                      }
                    : undefined
                }
              >
                <div
                  // Positioning box only, exactly filling <main>'s content
                  // box: card chrome (border/background/radius) is painted
                  // per group in index.css, and by EmptyWorkspace when the
                  // main area has no group. No overflow-hidden here:
                  // floating windows must overlap the shell chrome; the
                  // main grid itself is clipped to the card radius in
                  // index.css (.dv-shell-middle-column .dv-grid-view).
                  data-secondary-open={secondaryOpen || undefined}
                  data-secondary-location={secondaryLocation}
                  data-secondary-sidebar-open={secondarySidebarOpen || undefined}
                  data-secondary-sidebar-side={secondarySidebarSide}
                  className="dockflow-main-card relative h-full w-full min-h-0 min-w-0 text-(--main-foreground)"
                  style={
                    {
                      '--main-effective-radius':
                        mainCorners === 'straight' ? '0px' : 'var(--main-radius)',
                    } as React.CSSProperties
                  }
                >
                  <DockviewReact
                    className={`h-full ${resolvedTheme === 'dark' ? 'dockview-theme-dark' : 'dockview-theme-light'}`}
                    theme={resolvedTheme === 'dark' ? themeDark : themeLight}
                    components={dockviewComponents}
                    tabComponents={dockviewTabComponents}
                    defaultTabComponent={dockviewDefaultTabComponent}
                    rightHeaderActionsComponent={GroupHeaderActions}
                    leftHeaderActionsComponent={GroupHeaderLeftActions}
                    // No dedicated drag bar above floating groups: the tab
                    // bar's empty space is the move handle (shift+drag /
                    // long-press redocks, per Dockview's tabbar mode).
                    floatingGroupDragHandle="tabbar"
                    // Floating windows overlap the entire UI
                    // (sidebar/titlebar/statusbar/secondary; z 40 via
                    // --dv-overlay-z-index, below menus/dialogs z-50).
                    // Dockview clamps drag/resize to the overlay host,
                    // which index.css pins to the viewport — without that,
                    // boundedWithinViewport meant bounded within this card.
                    floatingGroupBounds="boundedWithinViewport"
                    onReady={(event) => {
                      initLayout(event);
                      setLayoutReady(true);
                    }}
                  />
                  {layoutReady && mainEmpty && !secondaryMaximized ? (
                    <EmptyWorkspace onOpenPalette={() => setPaletteOpen(true)} />
                  ) : null}
                  {layoutReady ? <SecondaryEmptyHints /> : null}
                </div>
              </main>
              {!statusbarFull && !zenMode ? <AppFooter /> : null}
            </SidebarInset>
          </div>
          {/* Floating dock overlays; bottom activity bar takes flow
              space between the shell row and the status bar. */}
          {zenMode ? null : <PinnedAppsHost />}
          {statusbarFull && !zenMode ? <AppFooter /> : null}
        </ShellLayoutProvider>
      </SidebarProvider>
      {zenMode ? null : <FloatingOmnibar />}
      {zenMode ? null : <ConnectionBanner />}
      <CoachMarks />
      <Suspense fallback={null}>
        <RemoteServerStartupGate />
      </Suspense>
      <ClipboardSync />
      <MruSwitcher />
      <WindowOverview />
      <McpUiCommandHost />
      <ContextProducers />
        <KeychainBridgeHost />
      <LazyDialogs paletteOpen={paletteOpen} setPaletteOpen={setPaletteOpen} />
      {shortcutsOpen ? (
        <Suspense fallback={null}>
          <ShortcutSheetDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        </Suspense>
      ) : null}
      {helpSection ? (
          <HelpCenterDialog
            section={helpSection}
            contextPanelId={helpContextPanelId}
            onSectionChange={setHelpSection}
            onOpenChange={(open) => {
              if (!open) setHelpSection(null);
            }}
          />
      {/* Suppressed toasts still record into the notification centre. */}
      {(zenMode && zenSilentNotifications) || notificationsDoNotDisturb ? null : <Toaster />}
      {zenMode && zenSilentNotifications ? null : (
        <Toaster timeout={resolveToastDurationMs(toastDuration)} />
      )}
    </div>
  );
}
function LazyDialogs({
  paletteOpen,
  setPaletteOpen,
}: {
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
}) {
  const authOpen = useAppStore((state) => state.authDialogOpen);
  const clipboardOpen = useClipboardManagerOpen();
  const [everPalette, setEverPalette] = useState(false);
  const [everAuth, setEverAuth] = useState(false);
  const [everClipboard, setEverClipboard] = useState(false);
  useEffect(() => {
    if (paletteOpen) setEverPalette(true);
  }, [paletteOpen]);
    if (authOpen) setEverAuth(true);
  }, [authOpen]);
    if (clipboardOpen) setEverClipboard(true);
  }, [clipboardOpen]);
    <Suspense fallback={null}>
      {everClipboard ? <ClipboardManagerDialog /> : null}
      {everPalette ? <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} /> : null}
      {everAuth ? <AuthDialog /> : null}
    </Suspense>
function DelayedTooltipProvider({ children }: { children: React.ReactNode }) {
  const delay = useSetting<number>('appearance.tooltipDelay');
    <TooltipProvider delay={typeof delay === 'number' ? delay : 400}>{children}</TooltipProvider>
export default function App() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Server data is mostly account/workspace state: serve cache
            // instantly, revalidate in background. Live surfaces opt out
            // with their own staleTime/refetchInterval.
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
      }),
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [httpBatchLink({ url: '/api/trpc' })],
    }),
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <DelayedTooltipProvider>
          <DockflowShell />
        </DelayedTooltipProvider>
      </TRPCProvider>
    </QueryClientProvider>
import { PinnedActivityBar, PinnedAppsHost, usePinnedPlacement } from '@/components/PinnedApps';
  applyTabBarPosition,
  type TabBarPosition,
import { isPinnedActivityBarSide } from '@/lib/pinned-placement';
  const secondarySidebarSideSetting = useSetting<string>('general.secondarySidebarSide');
  const secondarySidebarWidthSetting = useSetting<number>('general.secondarySidebarWidth');
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  // Layout edit mode guarantees every chrome surface is present and
  // selectable: zen/hidden/collapsed state shows as badges in the
  // editor, never by removing the surface being edited.
  const chromeHidden = zenMode && !shellEditMode;
  const pinnedPlacement = usePinnedPlacement();
  const pinnedActivityBarSideSetting = useSetting<string>('general.activityBarSide');
  // Vertical pinned surfaces (activity bar / side edge dock) sit in the
  // shell row at their own edge, independent of the main sidebar side:
  // DOM-first is the left edge in a row, the right edge in row-reverse.
  const pinnedSurfaceSide =
    pinnedPlacement === 'activity-bar'
      ? isPinnedActivityBarSide(pinnedActivityBarSideSetting)
        ? pinnedActivityBarSideSetting
        : 'left'
      : null;
  const pinnedSurface = pinnedPlacement === 'activity-bar' ? <PinnedActivityBar /> : null;
  const pinnedSurfaceFirst =
    pinnedSurfaceSide !== null && (pinnedSurfaceSide === 'left') !== (sidebarPosition === 'right');
  // general.prefetchStrategy picks pinned (default) / recents / all / off.
      prefetchStrategy === 'recents' || prefetchStrategy === 'all' || prefetchStrategy === 'off'
        : 'pinned';
  // Tab bar position setting applies live (also set by dragging the
  // tab bar in layout edit mode).
  const tabBarPosition = useSetting<string>('appearance.tabBarPosition');
  // biome-ignore lint/correctness/useExhaustiveDependencies: layoutReady re-applies once Dockview exists
    if (['top', 'bottom', 'left', 'right'].includes(tabBarPosition)) {
      applyTabBarPosition(tabBarPosition as TabBarPosition);
  }, [tabBarPosition, layoutReady]);
  // Secondary sidebar side setting applies live (moves its tabs;
  // independent of the main sidebar's side).
      isSecondarySidebarSide(secondarySidebarSideSetting) &&
      secondarySidebarSideSetting !== useAppStore.getState().secondarySidebarSide
      setSecondarySidebarSide(secondarySidebarSideSetting);
  }, [secondarySidebarSideSetting]);
  // Secondary sidebar width setting applies live when open. First run
    if (typeof secondarySidebarWidthSetting === 'number') {
      setSecondarySidebarWidth(secondarySidebarWidthSetting);
  }, [secondarySidebarWidthSetting]);
        open={shellEditMode || sidebarOpen}
          {titlebarFull && !chromeHidden ? <TitleBar /> : null}
          {chromeHidden ? null : <PinnedAppsHost position="top" />}
            {pinnedSurfaceFirst && !chromeHidden ? pinnedSurface : null}
            {chromeHidden ? null : <AppSidebar />}
              {!titlebarFull && !chromeHidden ? <TitleBar /> : null}
              {!statusbarFull && !chromeHidden ? <AppFooter /> : null}
            {!pinnedSurfaceFirst && !chromeHidden ? pinnedSurface : null}
          {chromeHidden ? null : <PinnedAppsHost />}
          {statusbarFull && !chromeHidden ? <AppFooter /> : null}
      {chromeHidden ? null : <FloatingOmnibar />}
      {chromeHidden ? null : <ConnectionBanner />}
import { saveWithConflictRetry } from '@/lib/save-queue/save-with-conflict-retry';
        // A 409 means the stored layout moved past our base (another
        // tab/device, or our own earlier save): re-read the current
        // base and retry this blob against it silently instead of
        // surfacing a conflict for a layout the user is looking at.
        const result = await saveWithConflictRetry(
          (baseUpdatedAt) => client.layouts.save.mutate({ data: { ...blob }, baseUpdatedAt }),
          async () => (await client.layouts.get.query()).updatedAt ?? undefined,
          layoutBaseRef.current,
import { WindowModeIndicator } from '@/components/WindowModeIndicator';
  toggleWindowMode,
  applyLayoutPresetByIndex,
  cycleDisplayZones,
  moveActivePanelToAdjacentDisplayZone,
  saveLayoutPreset,
  snapActivePanelToDisplayZone,
  cycleWindowFocusModeSetting,
  navigateFocusHistory,
  stackWindowById,
        id: 'window.raise',
        label: 'Raise window',
        defaultBinding: 'mod+alt+pageup',
          if (id) stackWindowById(id, 'raise');
        id: 'window.lower',
        label: 'Lower window',
        defaultBinding: 'mod+alt+pagedown',
          if (id) stackWindowById(id, 'lower');
        id: 'window.bring-to-front',
        label: 'Bring window to front',
        defaultBinding: 'mod+alt+shift+pageup',
          if (id) stackWindowById(id, 'front');
        id: 'window.send-to-back',
        label: 'Send window to back',
        defaultBinding: 'mod+alt+shift+pagedown',
          if (id) stackWindowById(id, 'back');
        id: 'window.focus-back',
        label: 'Focus previous window (history)',
        defaultBinding: 'mod+alt+,',
        handler: () => navigateFocusHistory(-1),
        id: 'window.focus-forward',
        label: 'Focus next window (history)',
        defaultBinding: 'mod+alt+.',
        handler: () => navigateFocusHistory(1),
        id: 'window.move-mode',
        label: 'Move window mode (arrows/hjkl, Enter to exit)',
        defaultBinding: 'mod+alt+shift+m',
        handler: () => toggleWindowMode('move'),
        id: 'window.resize-mode',
        label: 'Resize window mode (arrows/hjkl, Enter to exit)',
        defaultBinding: 'mod+alt+shift+r',
        handler: () => toggleWindowMode('resize'),
        id: 'window.cycle-focus-mode',
        label: 'Cycle window focus mode',
        handler: () => cycleWindowFocusModeSetting(),
        id: 'window.save-layout-preset',
        label: 'Save layout preset',
        handler: () => saveLayoutPreset(),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
          id: `window.apply-layout-preset-${n}`,
          label: `Apply layout preset ${n}`,
          handler: () => applyLayoutPresetByIndex(n - 1),
        id: 'window.cycle-display-zones',
        label: 'Cycle display zones layout',
        handler: () => cycleDisplayZones(),
        id: 'window.move-to-next-display',
        label: 'Move window to next display zone',
        defaultBinding: 'mod+alt+shift+]',
        handler: () => moveActivePanelToAdjacentDisplayZone(1),
        id: 'window.move-to-previous-display',
        label: 'Move window to previous display zone',
        defaultBinding: 'mod+alt+shift+[',
        handler: () => moveActivePanelToAdjacentDisplayZone(-1),
      ...[1, 2, 3, 4].map((n) =>
          id: `window.snap-to-display-${n}`,
          label: `Snap window to display zone ${n}`,
          handler: () => snapActivePanelToDisplayZone(n - 1),
            {pinnedSurfaceFirst && !zenMode ? pinnedSurface : null}
                    pinnedTabs={{
                      enabled: true,
                      compact: getSettingsValues()['editor.pinnedTabSizing'] === 'compact',
                      contextMenuItem: false,
            {!pinnedSurfaceFirst && !zenMode ? pinnedSurface : null}
      <WindowModeIndicator />
import i18n from '@/i18n';
import { EDITOR_ACTION_COMMANDS, runEditorAction } from '@/lib/editor-actions';
import { APP_VERSION } from '@/lib/help/app-version';
import { handleKeybindingEvent, registerCommand, runCommandById } from '@/lib/keybindings';
  activatePanelById,
  editorPanelId,
  focusEditorGroup,
  focusFirstEditorGroup,
  moveActivePanelToSecondarySidebar,
import { requestLineReveal } from '@/lib/outline';
import { PALETTE_OPEN_EVENT, requestPaletteOpen } from '@/lib/palette/palette-open-request';
import { replaceDynamicCommands } from '@/lib/palette/replace-dynamic-commands';
import { navigateShellPanelHistory, recordShellPanelActivation } from '@/lib/panel-history';
import { SNIPPETS_PATH, SNIPPETS_TEMPLATE } from '@/lib/snippets/parse-code-snippets';
  parseWorkspaceSymbolResults,
  WORKSPACE_SYMBOL_QUERY,
} from '@/lib/symbols/parse-workspace-symbol-results';
import { parseWorkspaceTasks } from '@/lib/tasks/parse-workspace-tasks';
import { runActiveToolbarAction, runToolbarAction } from '@/lib/toolbar';
import { resolveUpdateChannel } from '@/lib/workbench-options/resolve-settings-batch4';
  // Placement to restore when the activity bar is toggled back on.
  const lastPinnedPlacement = useRef('activity-bar');
          ['git.branch-command', 'Create branch', 'git.new-branch'],
          ['git.checkout-command', 'Checkout branch', 'git.branches'],
          ['git.stash-command', 'Stash changes', 'git.stash'],
          ['git.merge-command', 'Merge branch', 'git.merge'],
          ['general.settings-json', 'Open settings JSON', 'json'],
          ['general.keybindings-json', 'Open keybindings JSON', 'keybindings'],
          ['general.select-icon-theme', 'Select icon theme / profile', 'profiles'],
          ['general.manage-profiles', 'Manage profiles', 'profiles'],
          ['general.extensions', 'Show extensions (language servers)', 'language-servers'],
          ['general.sync-configure', 'Configure settings sync', 'form'],
      // Editor actions on the active panel's Monaco editor, via the
      // editor-action bus. Canonical ids are the Monaco/VS Code action
      // ids themselves; no default bindings — keymaps are profile data.
      ...EDITOR_ACTION_COMMANDS.map(([id, label]) =>
        registerCommand({
          id,
          label,
          category: 'Editor',
          defaultBinding: '',
          handler: () => {
            runEditorAction(useAppStore.getState().activePanelId, id);
          },
        }),
      ),
      registerCommand({
        id: 'file.save-all',
        label: 'Save all',
        category: 'File',
        defaultBinding: '',
        handler: () => {
          const dirty = useAppStore.getState().dirtyFiles;
          for (const [path, isDirty] of Object.entries(dirty)) {
            if (isDirty) runToolbarAction(editorPanelId(path), 'file.save');
          }
        },
      }),
      registerCommand({
        id: 'view.toggle-fullscreen',
        label: 'Toggle full screen',
        category: 'View',
        defaultBinding: '',
        handler: () => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
          else void document.documentElement.requestFullscreen().catch(() => undefined);
        },
      }),
      registerCommand({
        id: 'view.toggle-activity-bar',
        label: 'Toggle activity bar',
        category: 'View',
        defaultBinding: '',
        handler: () => {
          const current = loadLocalSettings().values['general.pinnedPlacement'];
          if (current === 'hidden') {
            updateSettingsValues({
              'general.pinnedPlacement': lastPinnedPlacement.current,
            });
          } else {
            if (typeof current === 'string') lastPinnedPlacement.current = current;
            updateSettingsValues({ 'general.pinnedPlacement': 'hidden' });
          }
        },
      }),
      // Batch-3 canonicals (docs/plans/vscode-commands-batch3.md):
      // search reveal, terminal/window, focus/move, panel history.
      ...(
        [
          ['search.show', 'Find in files', false],
          ['search.show-replace', 'Replace in files', true],
        ] as const
      ).map(([id, label, replace]) =>
        registerCommand({
          id,
          label,
          category: 'Search',
          defaultBinding: '',
          handler: () => {
            runCommandById('view.show-search');
            if (replace) {
              requestAnimationFrame(() =>
                window.dispatchEvent(new CustomEvent('dockflow:search-replace')),
              );
            }
          },
        }),
      ),
      registerCommand({
        id: 'terminal.new',
        label: 'New terminal',
        category: 'Terminal',
        defaultBinding: '',
        handler: () => openPanel('terminal'),
      }),
      registerCommand({
        id: 'window.new',
        label: 'New window',
        category: 'Window',
        defaultBinding: '',
        handler: () => window.open(window.location.href, '_blank'),
      }),
      registerCommand({
        id: 'window.close',
        label: 'Close window',
        category: 'Window',
        defaultBinding: '',
        handler: () => window.close(),
      }),
      registerCommand({
        id: 'view.focus-first-group',
        label: 'Focus first editor group',
        category: 'View',
        defaultBinding: '',
        handler: () => focusFirstEditorGroup(),
      }),
      registerCommand({
      ...[2, 3, 4, 5, 6, 7, 8].map((n) => ({
        id: `view.focus-group-${n}`,
        label: `Focus editor group ${n}`,
        category: 'View',
        handler: () => focusEditorGroup(n),
      })),
      {
        id: 'view.focus-last-group',
        label: 'Focus last editor group',
        handler: () => focusEditorGroup('last'),
      },
        id: 'view.move-panel-to-secondary-sidebar',
        label: 'Move panel to secondary sidebar',
        category: 'View',
        defaultBinding: '',
        handler: () => moveActivePanelToSecondarySidebar(),
      }),
      ...(
        [
          ['window.navigate-back', 'Navigate back', -1],
          ['window.navigate-forward', 'Navigate forward', 1],
        ] as const
      ).map(([id, label, direction]) =>
        registerCommand({
          id,
          label,
          category: 'Window',
          defaultBinding: '',
          handler: () => {
            const panelId = navigateShellPanelHistory(direction);
            if (panelId) activatePanelById(panelId);
          },
        }),
      ),
      // Batch-4 canonicals (docs/plans/vscode-commands-batch4.md):
      // open folder, updates, snippets, tasks, workspace symbols.
      registerCommand({
        id: 'file.open-folder',
        label: 'Open folder / workspace',
        category: 'File',
        defaultBinding: '',
        handler: () => {
          openPanel('files');
          requestAnimationFrame(() =>
            window.dispatchEvent(new CustomEvent('dockflow:open-folder')),
          );
        },
      }),
      registerCommand({
        id: 'general.check-for-updates',
        label: 'Check for updates',
        category: 'General',
        defaultBinding: '',
        handler: () => {
          const channel = resolveUpdateChannel(loadLocalSettings().values['update.channel']);
          if (channel === 'none') {
            toast.add({
              title: i18n.t('workbenchCommands.updatesOff'),
              description: i18n.t('workbenchCommands.updatesOffHint'),
            });
            return;
          }
          void fetch('/api/health')
            .then((response) => {
              if (!response.ok) throw new Error(String(response.status));
              toast.add({
                title: i18n.t('workbenchCommands.upToDate', { version: APP_VERSION }),
                description: i18n.t('workbenchCommands.upToDateHint', { channel }),
              });
            })
            .catch((error: unknown) =>
              toast.add({
                title: i18n.t('workbenchCommands.updateCheckFailed'),
                description: error instanceof Error ? error.message : String(error),
              }),
            );
        },
      }),
      registerCommand({
        id: 'editor.configure-snippets',
        label: 'Configure user snippets',
        category: 'Editor',
        defaultBinding: '',
        handler: () => {
          void (async () => {
            try {
              await client.files.read.query({ path: SNIPPETS_PATH });
            } catch {
              await client.files.write.mutate({
                path: SNIPPETS_PATH,
                content: SNIPPETS_TEMPLATE,
              });
            }
            useAppStore.getState().openFile(SNIPPETS_PATH);
          })().catch((error: unknown) =>
            toast.add({
              title: i18n.t('workbenchCommands.snippetsFailed'),
              description: error instanceof Error ? error.message : String(error),
            }),
          );
        },
      }),
      registerCommand({
        id: 'tasks.run',
        label: 'Run task',
        category: 'Tasks',
        defaultBinding: '',
        handler: () => {
          void (async () => {
            const read = async (path: string) => {
              try {
                return (await client.files.read.query({ path })).content;
              } catch {
                return null;
              }
            };
            const tasks = parseWorkspaceTasks(
              await read('package.json'),
              await read('.vscode/tasks.json'),
            );
            if (tasks.length === 0) {
              toast.add({
                title: i18n.t('workbenchCommands.noTasks'),
                description: i18n.t('workbenchCommands.noTasksHint'),
              });
              return;
            }
            replaceDynamicCommands(
              'workspace-tasks',
              tasks.map((task) => ({
                id: `tasks.run.${task.id}`,
                label: i18n.t('workbenchCommands.runTask', { label: task.label }),
                category: 'Tasks',
                defaultBinding: '',
                handler: () => {
                  openPanel('terminal');
                  requestAnimationFrame(() =>
                    window.dispatchEvent(
                      new CustomEvent('dockflow:terminal-run', {
                        detail: { command: task.command },
                      }),
                    ),
                  );
                },
              })),
            );
            requestPaletteOpen(i18n.t('workbenchCommands.runTask', { label: '' }).trim());
          })();
        },
      }),
      registerCommand({
        id: 'editor.show-all-symbols',
        label: 'Go to symbol in workspace',
        category: 'Editor',
        defaultBinding: '',
        handler: () => {
          void (async () => {
            const { results } = await client.files.search.query({
              query: WORKSPACE_SYMBOL_QUERY,
              options: { regex: true, caseSensitive: true, maxResults: 1000 },
            });
            const symbols = parseWorkspaceSymbolResults(results);
            if (symbols.length === 0) {
              toast.add({ title: i18n.t('workbenchCommands.noSymbols') });
              return;
            }
            replaceDynamicCommands(
              'workspace-symbols',
              symbols.map((symbol) => ({
                id: `symbol.${symbol.path}:${symbol.line}`,
                label: `${i18n.t('workbenchCommands.symbol', { name: symbol.name })} — ${symbol.kind} · ${symbol.path}:${symbol.line}`,
                category: 'Symbols',
                defaultBinding: '',
                handler: () => {
                  useAppStore.getState().openFile(symbol.path);
                  requestLineReveal(symbol.path, symbol.line);
                },
              })),
            );
            requestPaletteOpen(i18n.t('workbenchCommands.symbol', { name: '' }).trim());
          })().catch((error: unknown) =>
            toast.add({
              title: i18n.t('workbenchCommands.noSymbols'),
              description: error instanceof Error ? error.message : String(error),
            }),
          );
        },
      }),
      registerVscodeCommandAliases(),
    ];
    const unsubscribeHistory = useAppStore.subscribe((state, previous) => {
      if (state.activePanelId !== previous.activePanelId) {
        recordShellPanelActivation(state.activePanelId);
      }
    });
    disposers.push(unsubscribeHistory);
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useAppStore.getState();
      publishShellContextKeys(
        {
          hiddenRegions: state.shellLayout.hiddenRegions ?? [],
          zenMode: state.zenMode,
          secondaryOpen: state.secondaryOpen,
          secondarySidebarOpen: state.secondarySidebarOpen,
          activePanelId: state.activePanelId,
          panelIds: state.panelIds,
        },
        event.target as HTMLElement | null,
      );
      handleKeybindingEvent(event);
    };
    const onOpenPalette = () => setPaletteOpen(true);
    const onHelp = (event: Event) => {
      const detail = (event as CustomEvent<string | { section: string; panelId?: string | null }>)
        .detail;
      const section = typeof detail === 'string' ? detail : detail.section;
      if (section === 'shortcuts') setShortcutsOpen(true);
      else if (section === 'context') {
        setHelpContextPanelId(
          typeof detail === 'string'
            ? useAppStore.getState().activePanelId
            : (detail.panelId ?? useAppStore.getState().activePanelId),
        );
        setHelpSection('context');
      } else if (
        section === 'tour' ||
        section === 'setup' ||
        section === 'whats-new' ||
        section === 'about' ||
        section === 'report'
      )
        setHelpSection(section);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('dockflow:open-palette', onOpenPalette);
    window.addEventListener(PALETTE_OPEN_EVENT, onOpenPalette);
    window.addEventListener('dockflow:help', onHelp);
    return () => {
      for (const dispose of disposers) dispose();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('dockflow:open-palette', onOpenPalette);
      window.removeEventListener(PALETTE_OPEN_EVENT, onOpenPalette);
      window.removeEventListener('dockflow:help', onHelp);
    };
  }, [client]);

  return (
    <div
      data-zen-mode={zenMode || undefined}
      data-window-backdrop
      data-centered-layout={mainCentered || undefined}
      className={`${resolvedTheme === 'dark' ? 'dark' : 'light'} h-dvh bg-(--shell-background) text-(--shell-foreground)`}
      style={
        {
          '--shell-sidebar-top': titlebarFull ? 'var(--titlebar-height-px)' : '0px',
          '--shell-sidebar-bottom': statusbarFull ? 'var(--statusbar-height-px)' : '0px',
        } as React.CSSProperties
      }
    >
      <a href="#main-content" className="skip-link">
        Skip to workspace
      </a>
      <SidebarProvider
        open={shellEditMode || sidebarOpen}
        onOpenChange={setSidebarOpen}
        className="h-full min-h-0 flex-col"
      >
        <ShellLayoutProvider>
          {titlebarFull && !chromeHidden ? <TitleBar /> : null}
          {chromeHidden ? null : <PinnedAppsHost position="top" />}
          <GlobalContextMenuHost onOpenPalette={() => setPaletteOpen(true)} />
          <div
            className={`flex min-h-0 w-full flex-1 ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}
          >
            {chromeHidden ? null : <AppSidebar />}
            <SidebarInset className="min-h-0 min-w-0">
              {!titlebarFull && !chromeHidden ? <TitleBar /> : null}
              {/* Uniform --main-inset gap on all sides (main↔titlebar/
                  sidebar/statusbar/window edge, main↔secondary, split
                  groups): <main> pads half the inset, each group card is
                  padded the other half inside its Dockview slot
                  (index.css), so every visible gap is exactly
                  --main-inset and the grid fills this content box
                  exactly — no margin/padding compensation anywhere. */}
              <main
                id="main-content"
                tabIndex={-1}
                className="relative min-h-0 w-full flex-1 self-center bg-transparent p-[calc(var(--main-gap)/2)] outline-none"
                style={
                  mainCentered
                    ? {
                        maxWidth:
                          typeof centeredLayoutWidth === 'number' ? centeredLayoutWidth : 900,
                      }
                    : undefined
                }
              >
                <div
                  // Positioning box only, exactly filling <main>'s content
                  // box: card chrome (border/background/radius) is painted
                  // per group in index.css, and by EmptyWorkspace when the
                  // main area has no group. No overflow-hidden here:
                  // floating windows must overlap the shell chrome; the
                  // main grid itself is clipped to the card radius in
                  // index.css (.dv-shell-middle-column .dv-grid-view).
                  data-secondary-open={secondaryOpen || undefined}
                  data-secondary-location={secondaryLocation}
                  data-secondary-sidebar-open={secondarySidebarOpen || undefined}
                  data-secondary-sidebar-side={secondarySidebarSide}
                  className="dockflow-main-card relative h-full w-full min-h-0 min-w-0 text-(--main-foreground)"
                  style={
                    {
                      '--main-effective-radius':
                        mainCorners === 'straight' ? '0px' : 'var(--main-radius)',
                    } as React.CSSProperties
                  }
                >
                  <DockviewReact
                    className={`h-full ${resolvedTheme === 'dark' ? 'dockview-theme-dark' : 'dockview-theme-light'}`}
                    theme={resolvedTheme === 'dark' ? themeDark : themeLight}
                    components={dockviewComponents}
                    tabComponents={dockviewTabComponents}
                    defaultTabComponent={dockviewDefaultTabComponent}
                    rightHeaderActionsComponent={GroupHeaderActions}
                    leftHeaderActionsComponent={GroupHeaderLeftActions}
                    // No dedicated drag bar above floating groups: the tab
                    // bar's empty space is the move handle (shift+drag /
                    // long-press redocks, per Dockview's tabbar mode).
                    floatingGroupDragHandle="tabbar"
                    // Floating windows overlap the entire UI
                    // (sidebar/titlebar/statusbar/secondary; z 40 via
                    // --dv-overlay-z-index, below menus/dialogs z-50).
                    // Dockview clamps drag/resize to the overlay host,
                    // which index.css pins to the viewport — without that,
                    // boundedWithinViewport meant bounded within this card.
                    floatingGroupBounds="boundedWithinViewport"
                    pinnedTabs={{
                      enabled: true,
                      compact: getSettingsValues()['editor.pinnedTabSizing'] === 'compact',
                      contextMenuItem: false,
                    }}
                    onReady={(event) => {
                      initLayout(event);
                      setLayoutReady(true);
                    }}
                  />
                  {layoutReady && mainEmpty && !secondaryMaximized ? (
                    <EmptyWorkspace onOpenPalette={() => setPaletteOpen(true)} />
                  ) : null}
                  {layoutReady ? <SecondaryEmptyHints /> : null}
                </div>
              </main>
              {!statusbarFull && !chromeHidden ? <AppFooter /> : null}
            </SidebarInset>
          </div>
          {/* Floating dock overlays; bottom activity bar takes flow
              space between the shell row and the status bar. */}
          {chromeHidden ? null : <PinnedAppsHost />}
          {statusbarFull && !chromeHidden ? <AppFooter /> : null}
        </ShellLayoutProvider>
      </SidebarProvider>
      {chromeHidden ? null : <FloatingOmnibar />}
      {chromeHidden ? null : <ConnectionBanner />}
      <CoachMarks />
      <Suspense fallback={null}>
        <RemoteServerStartupGate />
        <RemoteHostKeyPromptDialog />
      </Suspense>
      <ClipboardSync />
      <MruSwitcher />
      <WindowOverview />
      <WindowModeIndicator />
      <McpUiCommandHost />
      <ContextProducers />
      <Suspense fallback={null}>
        <KeychainBridgeHost />
      </Suspense>
      <LazyDialogs paletteOpen={paletteOpen} setPaletteOpen={setPaletteOpen} />
      {shortcutsOpen ? (
        <Suspense fallback={null}>
          <ShortcutSheetDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        </Suspense>
      ) : null}
      {helpSection ? (
        <Suspense fallback={null}>
          <HelpCenterDialog
            section={helpSection}
            contextPanelId={helpContextPanelId}
            onSectionChange={setHelpSection}
            onOpenChange={(open) => {
              if (!open) setHelpSection(null);
            }}
          />
        </Suspense>
      ) : null}
      {/* Suppressed toasts still record into the notification centre. */}
      {(zenMode && zenSilentNotifications) || notificationsDoNotDisturb ? null : (
        <Toaster timeout={resolveToastDurationMs(toastDuration)} />
      )}
    </div>
  );
}

function LazyDialogs({
  paletteOpen,
  setPaletteOpen,
}: {
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
}) {
  const authOpen = useAppStore((state) => state.authDialogOpen);
  const clipboardOpen = useClipboardManagerOpen();
  const [everPalette, setEverPalette] = useState(false);
  const [everAuth, setEverAuth] = useState(false);
  const [everClipboard, setEverClipboard] = useState(false);
  useEffect(() => {
    if (paletteOpen) setEverPalette(true);
  }, [paletteOpen]);
  useEffect(() => {
    if (authOpen) setEverAuth(true);
  }, [authOpen]);
  useEffect(() => {
    if (clipboardOpen) setEverClipboard(true);
  }, [clipboardOpen]);
  return (
    <Suspense fallback={null}>
      {everClipboard ? <ClipboardManagerDialog /> : null}
      {everPalette ? <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} /> : null}
      {everAuth ? <AuthDialog /> : null}
    </Suspense>
  );
}

function DelayedTooltipProvider({ children }: { children: React.ReactNode }) {
  const delay = useSetting<number>('appearance.tooltipDelay');
  return (
    <TooltipProvider delay={typeof delay === 'number' ? delay : 400}>{children}</TooltipProvider>
  );
}

export default function App() {
  // Endpoint plumbing (remote-server-login slice 2A): a server switch
  // remounts the provider tree below, so the query cache and tRPC
  // client are rebuilt against the new server and nothing cached
  // from the old server can render under the new one.
  const endpointEpoch = useEndpointEpoch();
  return <AppProviders key={endpointEpoch} />;
}

function AppProviders() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Server data is mostly account/workspace state: serve cache
            // instantly, revalidate in background. Live surfaces opt out
            // with their own staleTime/refetchInterval.
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [httpBatchLink({ url: endpointUrl('/api/trpc'), fetch: endpointFetch })],
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
        <DelayedTooltipProvider>
          <DockflowShell />
        </DelayedTooltipProvider>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
