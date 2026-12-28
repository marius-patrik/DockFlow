import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { DockviewReact, themeDark, themeLight } from 'dockview-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Plus } from '@/components/AnimatedIcon';
import { AppFooter } from '@/components/AppFooter';
import { AppSidebar } from '@/components/AppSidebar';
import { ClipboardSync } from '@/components/ClipboardSync';
import { CoachMarks } from '@/components/CoachMarks';
import { ConfirmDialogHost } from '@/components/ConfirmDialogHost';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { ContextProducers } from '@/components/ContextProducers';
import { EmptyWorkspace } from '@/components/EmptyWorkspace';
import { GlobalContextMenuHost } from '@/components/GlobalContextMenuHost';
import { GroupHeaderActions, GroupHeaderLeftActions } from '@/components/GroupHeaderActions';
import { McpUiCommandHost } from '@/components/McpUiCommandHost';
import { MruSwitcher } from '@/components/MruSwitcher';
import { FloatingOmnibar } from '@/components/Omnibar';
import { PanelErrorBoundary } from '@/components/PanelStates';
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
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WindowModeIndicator } from '@/components/WindowModeIndicator';
import { WindowOverview } from '@/components/WindowOverview';
import { registerShellViewCommands, type ShellHelpSection } from '@/hooks/shell-view-commands';
import { registerShellWindowCommands } from '@/hooks/shell-window-commands';
import { currentAccountEpoch, isCurrentAccount, setCurrentAccount } from '@/lib/account-epoch';
import { useSession } from '@/lib/auth-client';
import { installClipboardCapture, useClipboardManagerOpen } from '@/lib/clipboard';
import { endpointFetch, endpointUrl } from '@/lib/remote-servers/active-endpoint';
import { useEndpointEpoch } from '@/lib/remote-servers/use-active-remote-server';

// Dialogs/palette lazy-load on first open (perf budget: nothing heavy in
// the shell chunk that is not visible at first paint).
const RemoteServerStartupGate = lazy(() =>
  import('@/components/RemoteServerSwitcher').then((m) => ({
    default: m.RemoteServerStartupGate,
  })),
);
const RemoteSessionDialogs = lazy(() =>
  import('@/components/RemoteServerSwitcher').then((m) => ({
    default: m.RemoteSessionDialogs,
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

import { publishShellContextKeys } from '@/lib/keybinding-when/publish-shell-context-keys';
import { handleKeybindingEvent } from '@/lib/keybindings';
import {
  applySecondaryEnabledSettings,
  applyTabBarPosition,
  applyZenModeAreas,
  dockviewComponents,
  dockviewDefaultTabComponent,
  dockviewTabComponents,
  ensureLayoutWiring,
  initLayout,
  isSecondaryLocation,
  isSecondarySidebarSide,
  loadLayout,
  openPanelInSecondary,
  openPanelInSecondarySidebar,
  PANEL_IDS,
  panelTitle,
  prefetchPanelsOnIdle,
  setLayoutSyncHandler,
  setSecondaryPanelLocation,
  setSecondarySidebarSide,
  setSecondarySidebarVisible,
  setSecondarySidebarWidth,
  type TabBarPosition,
  useDockAreaState,
} from '@/lib/layout';

import { PALETTE_OPEN_EVENT } from '@/lib/palette/palette-open-request';
import { recordShellPanelActivation } from '@/lib/panel-history';
import { advanceSaveBase } from '@/lib/save-queue/advance-save-base';
import { canonicalJson } from '@/lib/save-queue/canonical-json';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { isStrictlyNewerTimestamp } from '@/lib/save-queue/is-strictly-newer-timestamp';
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

import { reportSyncFailure, reportSyncStart, reportSyncSuccess } from '@/lib/sync-status';
import {
  ensureBuiltinProfile,
  parseProfileState,
  profileActivationPatch,
  profileChain,
} from '@/lib/theme-stack';
import { resolveToastDurationMs } from '@/lib/toast/resolve-toast-duration';
import { TRPCProvider, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useFileWatch } from '@/lib/watch';
import { useWindowTitle } from '@/lib/window-title/use-window-title';
import { preferredProfileForScheme } from '@/lib/workbench-options/preferred-profile-for-scheme';
import { resolveSecondarySidebarDefaultVisibility } from '@/lib/workbench-options/resolve-secondary-sidebar-default-visibility';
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
  // Canonical JSON of the blob the server is already known to hold for
  // this account. Re-saving it (echo of applying the server layout,
  // beforeunload flush, refetch loop) only bumps `updatedAt`, which
  // stales every other tab/device's base so its next save 409s and
  // force-retries — tabs then fight forever. Identical = no POST.
  const lastSavedLayoutJsonRef = useRef<string | null>(null);
  const enqueueLayoutSave = useCallback(
    (blob: LayoutBlob) => {
      const blobJson = canonicalJson(blob);
      if (blobJson === lastSavedLayoutJsonRef.current) return;
      const epoch = currentAccountEpoch();
      const queue = layoutQueueRef.current;
      queue.enqueue(async () => {
        if (!isCurrentAccount(epoch)) return;
        if (blobJson === lastSavedLayoutJsonRef.current) return;
        reportSyncStart();
        // A 409 means the stored layout moved past our base (another
        // tab/device, or our own earlier save): re-read the current
        // base and retry this blob against it silently instead of
        // surfacing a conflict for a layout the user is looking at.
        let result: { updatedAt: string };
        try {
          result = await saveWithConflictRetry(
            (baseUpdatedAt) => client.layouts.save.mutate({ data: { ...blob }, baseUpdatedAt }),
            async () => (await client.layouts.get.query()).updatedAt ?? undefined,
            layoutBaseRef.current,
          );
        } catch (error) {
          // Retries exhausted (or offline): adopt the server's current
          // base so the next save does not 409 again on the same stale
          // base, and if the server already holds this exact blob
          // (another tab saved it), that is success, not a conflict.
          const current = await client.layouts.get.query().catch(() => null);
          if (current?.updatedAt) {
            layoutBaseRef.current = advanceSaveBase(layoutBaseRef.current, current.updatedAt);
          }
          if (!current?.data || canonicalJson(current.data) !== blobJson) throw error;
          result = { updatedAt: current.updatedAt ?? new Date().toISOString() };
        }
        reportSyncSuccess();
        layoutBaseRef.current = advanceSaveBase(layoutBaseRef.current, result.updatedAt);
        if (isCurrentAccount(epoch)) {
          lastSavedLayoutJsonRef.current = blobJson;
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

  // Account switch: base/dedupe/applied markers belong to the previous
  // account's row and must never gate or suppress this account's saves.
  const layoutSyncUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (layoutSyncUserRef.current === userId) return;
    layoutSyncUserRef.current = userId;
    appliedFor.current = null;
    layoutBaseRef.current = undefined;
    lastSavedLayoutJsonRef.current = null;
  }, [userId]);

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
    layoutBaseRef.current = advanceSaveBase(layoutBaseRef.current, serverLayout.data.updatedAt);
    const localUpdatedAt = useAppStore.getState().layoutUpdatedAt;
    const serverNewer =
      !localUpdatedAt ||
      new Date(serverLayout.data.updatedAt).getTime() > new Date(localUpdatedAt).getTime();
    if (serverNewer && loadLayout(serverLayout.data.data)) {
      // Applying the server layout echoes back as a layout change;
      // remember the server already holds this blob so the echo does
      // not re-save it (and stale every other client's base).
      lastSavedLayoutJsonRef.current = canonicalJson(serverLayout.data.data);
      useAppStore
        .getState()
        .setLayoutBlob(serverLayout.data.data as LayoutBlob, serverLayout.data.updatedAt);
    } else if (isStrictlyNewerTimestamp(localUpdatedAt, serverLayout.data.updatedAt)) {
      // Local copy is strictly newer: push it up so the account
      // catches up. Equal timestamps = already synced; pushing then
      // re-saves on every refetch, each save bumping `updatedAt` so
      // the next refetch pushes again (409-spam loop across tabs).
      const local = useAppStore.getState().layoutBlob;
      if (local) enqueueLayoutSave(local);
    } else if (
      canonicalJson(useAppStore.getState().layoutBlob) === canonicalJson(serverLayout.data.data)
    ) {
      lastSavedLayoutJsonRef.current = canonicalJson(serverLayout.data.data);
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
                  <Icon className="size-4" animateOnHover />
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
  const [helpSection, setHelpSection] = useState<ShellHelpSection>(null);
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
  useEffect(() => {
    void [layoutReady]; // trigger only: layoutReady re-applies once Dockview exists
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
  useEffect(() => {
    void [secondaryPanelEnabled, secondarySidebarEnabled]; // trigger only: settings are the trigger; the helper re-reads them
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
      ...registerShellWindowCommands({ setPaletteOpen }),
      ...registerShellViewCommands({
        client,
        toggleZenRef,
        lastPinnedPlacement,
        setShortcutsOpen,
        setHelpSection,
        setHelpContextPanelId,
      }),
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
          {chromeHidden ? null : (
            <PanelErrorBoundary compact label="Dock">
              <PinnedAppsHost position="top" />
            </PanelErrorBoundary>
          )}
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
                    // dockview-enterprise (PinnedTabs module) is not
                    // bundled; enabling logs a missing-module error.
                    // editor.pinnedTabSizing stays for when it lands.
                    pinnedTabs={{
                      enabled: false,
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
          {chromeHidden ? null : (
            <PanelErrorBoundary compact label="Dock">
              <PinnedAppsHost />
            </PanelErrorBoundary>
          )}
          {statusbarFull && !chromeHidden ? <AppFooter /> : null}
        </ShellLayoutProvider>
      </SidebarProvider>
      {chromeHidden ? null : <FloatingOmnibar />}
      {chromeHidden ? null : <ConnectionBanner />}
      <CoachMarks />
      <Suspense fallback={null}>
        <RemoteServerStartupGate />
        <RemoteSessionDialogs />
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
      <ConfirmDialogHost />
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
      links: [
        httpBatchLink({
          url: endpointUrl('/api/trpc'),
          // FetchEsque's signal is `AbortSignal | undefined`; RequestInit's is
          // `AbortSignal | null` — drop an absent signal instead of passing it.
          fetch: (input, init) => {
            if (!init) return endpointFetch(input);
            const { signal, ...rest } = init;
            return endpointFetch(input, { ...rest, ...(signal ? { signal } : {}) });
          },
        }),
      ],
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
