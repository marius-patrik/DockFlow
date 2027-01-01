import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useEndpointEpoch } from '@dockflow/plugin-remote/functions/remote-servers/use-active-remote-server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DockviewReact, themeDark, themeLight } from 'dockview-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppFooter } from '@/components/AppFooter';
import { AppSidebar } from '@/components/AppSidebar';
import { ClipboardSync } from '@/components/ClipboardSync';
import { CoachMarks } from '@/components/CoachMarks';
import { ConfirmDialogHost } from '@/components/ConfirmDialogHost';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { ContextProducers } from '@/components/ContextProducers';
import { DeepLinkHost } from '@/components/DeepLinkHost';
import { DeclarativeShell } from '@/components/declarative-layout/DeclarativeShell';
import { EmptyWorkspace } from '@/components/EmptyWorkspace';
import { GlobalContextMenuHost } from '@/components/GlobalContextMenuHost';
import { GroupHeaderActions, GroupHeaderLeftActions } from '@/components/GroupHeaderActions';
import { MruSwitcher } from '@/components/MruSwitcher';
import { NativeUpdateCheck } from '@/components/NativeUpdateCheck';
import { FloatingOmnibar } from '@/components/Omnibar';
import { PanelErrorBoundary } from '@/components/PanelStates';
import { PinnedAppsHost } from '@/components/PinnedApps';
import { PromptDialogHost } from '@/components/PromptDialogHost';
import { SecondaryEmptyHints } from '@/components/SecondaryEmptyHints';
import { SessionExpiryWarning } from '@/components/SessionExpiryWarning';
import { ShellLayoutProvider } from '@/components/ShellLayout';
import { PlacementShellBars, ShellBarById } from '@/components/shell-bar';
import { SHELL_ELEMENT_RENDERERS } from '@/components/shell-elements';
import { TitleBar } from '@/components/TitleBar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WindowEdgeResizeHandles } from '@/components/WindowEdgeResizeHandles';
import { WindowModeIndicator } from '@/components/WindowModeIndicator';
import { WindowOverview } from '@/components/WindowOverview';
import { registerShellViewCommands, type ShellHelpSection } from '@/hooks/shell-view-commands';
import { registerShellWindowCommands } from '@/hooks/shell-window-commands';
import { useLayoutSync } from '@/hooks/use-layout-sync';
import { useWhatsNewPrompt } from '@/hooks/use-whats-new-prompt';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { installClipboardCapture, useClipboardManagerOpen } from '@/lib/clipboard';
import { createDockflowTrpcClient } from '@/lib/create-dockflow-trpc-client';
import { currentAccountEpoch } from '@/lib/current-account-epoch';
import { resolveDeclarativeShell } from '@/lib/declarative-layout/resolve-declarative-shell';
import { wholeShellLayoutDocument } from '@/lib/declarative-layout/whole-shell-layout-document';
import { isCurrentAccount } from '@/lib/is-current-account';
import { resolveEditModeRegion } from '@/lib/layout-edit-forms';
import { installMotionOriginCapture } from '@/lib/motion-origin/install-motion-origin-capture';
import { sessionUserId } from '@/lib/session-user-id';
import { setCurrentAccount } from '@/lib/set-current-account';
import { resolveShellBars } from '@/lib/shell-layout';

// Dialogs/palette lazy-load on first open (perf budget: nothing heavy in
// the shell chunk that is not visible at first paint).
const RemoteServerStartupGate = lazy(() =>
  import('@/store/register-remote-host')
    .then(() => import('@dockflow/plugin-remote/components/RemoteServerSwitcher'))
    .then((m) => ({
      default: m.RemoteServerStartupGate,
    })),
);
const RemoteSessionDialogs = lazy(() =>
  import('@/store/register-remote-host')
    .then(() => import('@dockflow/plugin-remote/components/RemoteServerSwitcher'))
    .then((m) => ({
      default: m.RemoteSessionDialogs,
    })),
);
const AuthDialog = lazy(() =>
  import('@/components/AuthControls').then((m) => ({ default: m.AuthDialog })),
);
const InviteAcceptDialog = lazy(() =>
  import('@/components/InviteAcceptDialog').then((m) => ({ default: m.InviteAcceptDialog })),
);
const ManageHostsHost = lazy(() =>
  import('@/store/register-remote-host')
    .then(() => import('@dockflow/plugin-remote/components/HostSwitcher'))
    .then((m) => ({ default: m.ManageHostsHost })),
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
  import('@/store/register-keychain-host')
    .then(() => import('@dockflow/plugin-keychain/components/KeychainBridgeHost'))
    .then((m) => ({
      default: m.KeychainBridgeHost,
    })),
);
// MCP UI-command host: executes agent-queued UI intents; lazy so the
// agent plugin stays out of the shell chunk until first paint settles.
const McpUiCommandHost = lazy(() =>
  import('@/store/register-agent-host')
    .then(() => import('@dockflow/plugin-agent/components/McpUiCommandHost'))
    .then((m) => ({
      default: m.McpUiCommandHost,
    })),
);
// Keychain share recipient: `#keychain-share=…` links open signed out.
const KeychainShareRedeemHost = lazy(() =>
  import('@/store/register-keychain-host')
    .then(() => import('@dockflow/plugin-keychain/components/keychain-share-redeem-host'))
    .then((m) => ({
      default: m.KeychainShareRedeemHost,
    })),
);

import { preferredProfileForScheme } from '@dockflow/plugin-preferences/functions/preferred-profile-for-scheme';
import { resolveSecondarySidebarDefaultVisibility } from '@dockflow/plugin-preferences/functions/resolve-secondary-sidebar-default-visibility';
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
  PANEL_IDS,
  prefetchPanelsOnIdle,
  recoverFloatingWindows,
  setSecondaryPanelLocation,
  setSecondarySidebarSide,
  setSecondarySidebarVisible,
  setSecondarySidebarWidth,
  type TabBarPosition,
  useDockAreaState,
} from '@/lib/layout';
import { PALETTE_OPEN_EVENT } from '@/lib/palette/palette-open-request';
import { recordShellPanelActivation } from '@/lib/panel-history';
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
  noteSettingsServerVersion,
  settingsSaveQueue,
  settingsServerUpdatedAt,
  settingsServerVersion,
} from '@/lib/settings-save-queue';
import { saveSettingsWithConflictChoice } from '@/lib/sync-conflict/save-settings-with-conflict-choice';
import { reportSyncFailure, reportSyncStart, reportSyncSuccess } from '@/lib/sync-status';
import {
  ensureAllBuiltinProfiles,
  parseProfileState,
  profileActivationPatch,
} from '@/lib/theme-stack';
import { resolveToastDurationMs } from '@/lib/toast/resolve-toast-duration';
import { TRPCProvider, useTRPCClient } from '@/lib/trpc';
import { useFileWatch } from '@/lib/watch';
import { useWindowTitle } from '@/lib/window-title/use-window-title';
import { useAppStore } from '@/store/app-store';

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
  const titlebarPlacement = useSetting<string>('appearance.titlebarPlacement');
  const statusbarPlacement = useSetting<string>('appearance.statusbarPlacement');
  const titlebarFull = titlebarPlacement !== 'inset';
  const statusbarFull = statusbarPlacement !== 'inset';
  const sidebarWidthSetting = useSetting<number>('appearance.sidebarWidth');
  const sidebarVisibleSetting = useSetting<boolean>('appearance.sidebarVisible');
  const pinnedPlacementSetting = useSetting<string>('general.pinnedPlacement');
  const activityBarSideSetting = useSetting<string>('general.activityBarSide');
  const pinnedDockPositionSetting = useSetting<string>('general.pinnedDockPosition');
  const omnibarLocationSetting = useSetting<string>('general.omnibarLocation');
  const declarativeLayoutSetting = useSetting<unknown>('general.declarativeLayout');
  const declarativeShellRenderer = useSetting<string>('general.declarativeShellRenderer');
  const shellLayoutConfig = useAppStore((state) => state.shellLayout);
  const activePanelId = useAppStore((state) => state.activePanelId);
  const mainCorners = useSetting<string>('appearance.mainCorners');
  const secondaryOpen = useAppStore((state) => state.secondaryOpen);
  const secondaryLocation = useAppStore((state) => state.secondaryLocation);
  const secondaryLocationSetting = useSetting<string>('general.secondaryPanelLocation');
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const secondarySidebarSide = useAppStore((state) => state.secondarySidebarSide);
  const secondarySidebarDefaultVisibility = useSetting<string>(
    'workbench.secondarySideBarDefaultVisibility',
  );
  const themeSetting = useSetting<string>('appearance.theme');
  const preferredDarkColorTheme = useSetting<string>('workbench.preferredDarkColorTheme');
  const preferredLightColorTheme = useSetting<string>('workbench.preferredLightColorTheme');
  const profileStateSetting = useSetting<unknown>('appearance.profileState');
  const zenMode = useAppStore((state) => state.zenMode);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  // Layout edit mode guarantees every chrome surface is present and
  // selectable: zen/hidden/collapsed state shows as badges in the
  // editor, never by removing the surface being edited.
  const chromeHidden = !resolveEditModeRegion({
    editMode: shellEditMode,
    hidden: false,
    collapsed: false,
    zen: zenMode,
  }).rendered;
  const secondarySidebarSideSetting = useSetting<string>('general.secondarySidebarSide');
  const secondarySidebarWidthSetting = useSetting<number>('general.secondarySidebarWidth');
  const centeredLayout = useSetting<boolean>('general.centeredLayout') === true;
  const centeredLayoutWidth = useSetting<number>('general.centeredLayoutWidth');
  const zenCenterLayout = useSetting<boolean>('general.zenCenterLayout') !== false;
  const zenSilentNotifications = useSetting<boolean>('general.zenSilentNotifications') !== false;
  const notificationsDoNotDisturb =
    useSetting<boolean>('general.notificationsDoNotDisturb') === true;
  const toastDuration = useSetting<number>('appearance.toastDuration');
  useWhatsNewPrompt();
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
  // Off-screen recovery (UX §11): a shrinking viewport (display
  // unplugged, foldable, window resize) clamps stranded floating
  // windows back inside, rAF-coalesced so a drag-resize commits once
  // per frame at most and only moves windows that no longer fit.
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => recoverFloatingWindows());
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  // Spatial continuity (UX §9): remember the dock/tab/button a panel
  // or dialog opens from so it can animate from that control.
  useEffect(() => installMotionOriginCapture(), []);

  // Warm panel chunks on idle so first panel opens are instant;
  // general.prefetchStrategy picks pinned (default) / recents / all / off.
  const prefetchStrategySetting = useSetting<string>('general.prefetchStrategy');
  // Prefetch runs once per launch with the strategy in effect at launch;
  // later setting changes apply on the next launch.
  const [prefetchStrategy] = useState(prefetchStrategySetting);
  useEffect(() => {
    const state = useAppStore.getState();
    const layoutText = state.layoutBlob ? JSON.stringify(state.layoutBlob) : '';
    const recents = PANEL_IDS.filter((id) => layoutText.includes(`"${id}"`));
    const strategy =
      prefetchStrategy === 'recents' || prefetchStrategy === 'all' || prefetchStrategy === 'off'
        ? prefetchStrategy
        : 'pinned';
    prefetchPanelsOnIdle(strategy, state.pinnedPanels, recents);
  }, [prefetchStrategy]);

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

  // Preferred colour themes: while Theme is System,
  // the profile named for the resolved OS scheme is activated through
  // the same path as the profile picker (.agents/requirements/
  // vscode-panel-preferred-themes.md). Guarded so a manual profile
  // pick is only overridden when the target actually changes.
  const preferredSwitchRef = useRef<string | null>(null);
  useEffect(() => {
    const state = parseProfileState(profileStateSetting);
    const target = preferredProfileForScheme({
      theme: themeSetting,
      scheme: resolvedTheme,
      preferredDarkColorTheme,
      preferredLightColorTheme,
      activeProfileId: state.activeProfileId,
    });
    if (!target || preferredSwitchRef.current === target) return;
    preferredSwitchRef.current = target;
    fireAndForget(
      'apply preferred profile in app',
      (async () => {
        await ensureAllBuiltinProfiles();
        const current = parseProfileState(getSettingsValues()['appearance.profileState']);
        const patch = profileActivationPatch(getSettingsValues(), current, target);
        if (patch) updateSettingsValues(patch);
        else preferredSwitchRef.current = null;
      })(),
    );
  }, [
    themeSetting,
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

  // Secondary sidebar side is independent of the primary sidebar
  // (appearance.sidebarPosition): primary-right + secondary-left shows
  // both at once, and opening the secondary never closes the primary.
  // The setting applies live, including on load, so a layout blob
  // saved while the sides were coupled cannot keep it on the wrong
  // side.
  useEffect(() => {
    if (
      isSecondarySidebarSide(secondarySidebarSideSetting) &&
      secondarySidebarSideSetting !== useAppStore.getState().secondarySidebarSide
    ) {
      setSecondarySidebarSide(secondarySidebarSideSetting);
    }
  }, [secondarySidebarSideSetting]);

  // Secondary sidebar width applies live when changed. First run is
  // skipped: a restored layout's dragged width wins over the default
  // until the user actually changes the setting.
  // workbench.secondarySideBarDefaultVisibility: a default, not a
  // lock — the restored layout wins on load (first value skipped,
  // like the width setting); changing it shows/hides now.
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

  const secondaryWidthSeen = useRef(false);
  useEffect(() => {
    if (!secondaryWidthSeen.current) {
      secondaryWidthSeen.current = true;
      return;
    }
    if (typeof secondarySidebarWidthSetting === 'number') {
      setSecondarySidebarWidth(secondarySidebarWidthSetting);
    }
  }, [secondarySidebarWidthSetting]);

  // Account identity for async work + mirrors: on sign-in/out/switch,
  // apply that account's own local settings before any sync write, so
  // values only ever belong to the current account.
  const shellUserId = sessionUserId(session);
  // Identity is set synchronously during render (idempotent; epoch
  // bumps only on change) so children rendering after this point —
  // panel initialisers reading account-scoped mirrors — already see
  // this account, not the previous render's (PLAN row 63).
  setCurrentAccount(shellUserId);
  const shellAccountRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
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
  // syncs like every other (.agents/requirements/async-ownership.md).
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
          const result = await saveSettingsWithConflictChoice(
            (baseUpdatedAt, baseVersion) =>
              client.settings.save.mutate({ data, baseUpdatedAt, baseVersion }),
            () => client.settings.get.query(),
            data,
            settingsServerUpdatedAt() ?? undefined,
            settingsServerVersion(),
          );
          reportSyncSuccess();
          noteSettingsServerUpdatedAt(result.updatedAt);
          noteSettingsServerVersion(result.version);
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
      writeScopedMirror('dockflow-zen', next ? '1' : '0');
    }
    if (values['general.zenFullScreen'] === true) {
      const fullscreen = next
        ? document.documentElement.requestFullscreen()
        : document.fullscreenElement
          ? document.exitFullscreen()
          : null;
      void fullscreen?.catch((error: unknown) => {
        ignoreCaughtError(
          'zen fullscreen',
          error,
          'browser may deny fullscreen; zen still applies',
        );
      });
    }
  }, []);
  const toggleZenRef = useRef(toggleZen);
  toggleZenRef.current = toggleZen;
  // Placement to restore when the activity bar is toggled back on.
  const lastPinnedPlacement = useRef('activity-bar');
  useEffect(() => {
    if (!shellUserId) return;
    if (loadLocalSettings().values['general.zenRestore'] !== true) return;
    if (readScopedMirror('dockflow-zen') === '1' && !useAppStore.getState().zenMode) {
      toggleZenRef.current();
    }
    // once per account: the scoped key only exists after sign-in
  }, [shellUserId]);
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
        section === 'docs' ||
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

  // Declarative shell (PLAN 27 slice 3): the resolved profile tree
  // renders the shell; `auto` keeps placement settings live by
  // re-deriving the tree when they diverge from the stored tree,
  // `tree` lets the stored tree win (layout-editor edits), and
  // `legacy` is the pre-tree arrangement below. Any unusable stored
  // tree falls back to the derived whole-shell tree.
  // Generic bars beyond the three fixed surfaces (#1897): active
  // when they hold items or while editing, so the stored-tree parity
  // check diverges (derived tree renders) exactly when a bar the
  // stored tree lacks must appear.
  const declarativeShell = useMemo(
    () =>
      resolveDeclarativeShell({
        mode: declarativeShellRenderer,
        stored: declarativeLayoutSetting,
        barContainerIds: resolveShellBars(shellLayoutConfig)
          .filter(
            (bar) =>
              bar.id !== 'titlebar' &&
              bar.id !== 'statusbar' &&
              bar.id !== 'sidebar' &&
              (shellEditMode || (shellLayoutConfig.regions[bar.id] ?? []).length > 0),
          )
          .map((bar) => bar.id),
        derived: wholeShellLayoutDocument(shellLayoutConfig, {
          sidebarPosition,
          sidebarWidth: sidebarWidthSetting,
          sidebarVisible: sidebarVisibleSetting,
          titlebarPlacement,
          statusbarPlacement,
          secondarySidebarEnabled,
          secondarySidebarSide: secondarySidebarSideSetting,
          secondarySidebarWidth: secondarySidebarWidthSetting,
          secondaryPanelEnabled,
          secondaryPanelLocation: secondaryLocationSetting,
          pinnedPlacement: pinnedPlacementSetting,
          activityBarSide: activityBarSideSetting,
          pinnedDockPosition: pinnedDockPositionSetting,
          omnibarLocation: omnibarLocationSetting,
          tabBarPosition,
        }),
      }),
    [
      declarativeShellRenderer,
      declarativeLayoutSetting,
      shellEditMode,
      shellLayoutConfig,
      sidebarPosition,
      sidebarWidthSetting,
      sidebarVisibleSetting,
      titlebarPlacement,
      statusbarPlacement,
      secondarySidebarEnabled,
      secondarySidebarSideSetting,
      secondarySidebarWidthSetting,
      secondaryPanelEnabled,
      secondaryLocationSetting,
      pinnedPlacementSetting,
      activityBarSideSetting,
      pinnedDockPositionSetting,
      omnibarLocationSetting,
      tabBarPosition,
    ],
  );
  const titlebarSurface = <TitleBar />;
  const sidebarSurface = <AppSidebar />;
  const statusbarSurface = <AppFooter />;
  // Legacy arrangement mounts sibling top/bottom bars with their
  // fixed surface; the declarative tree mounts each at its own
  // container, so the surfaces above stay single-bar there.
  const legacyTitlebarSurface = <TitleBar includeSiblingTopBars />;
  const legacyStatusbarSurface = <AppFooter includeSiblingBottomBars />;
  const pinnedTopSurface = (
    <PanelErrorBoundary compact label="Dock">
      <PinnedAppsHost position="top" />
    </PanelErrorBoundary>
  );
  const pinnedSurface = (
    <PanelErrorBoundary compact label="Dock">
      <PinnedAppsHost />
    </PanelErrorBoundary>
  );
  const mainSurface = (
    <main
      id="main-content"
      tabIndex={-1}
      className="relative min-h-0 w-full flex-1 self-center bg-transparent p-[calc(var(--main-gap)/2)] outline-none"
      style={
        mainCentered
          ? {
              maxWidth: typeof centeredLayoutWidth === 'number' ? centeredLayoutWidth : 900,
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
            '--main-effective-radius': mainCorners === 'straight' ? '0px' : 'var(--main-radius)',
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
  );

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
          <GlobalContextMenuHost onOpenPalette={() => setPaletteOpen(true)} />
          {declarativeShell.document ? (
            <>
              <DeclarativeShell
                document={declarativeShell.document}
                chromeHidden={chromeHidden}
                context={{
                  zenMode,
                  secondaryOpen,
                  secondarySidebarOpen,
                  activePanelId: activePanelId ?? undefined,
                }}
                settings={getSettingsValues()}
                isShellBar={(id) =>
                  resolveShellBars(shellLayoutConfig).some((bar) => bar.id === id)
                }
                renderShellBar={(id) => <ShellBarById id={id} />}
                surfaces={{
                  titlebar: titlebarSurface,
                  sidebar: sidebarSurface,
                  statusbar: statusbarSurface,
                  main: mainSurface,
                  pinnedTop: pinnedTopSurface,
                  pinned: pinnedSurface,
                }}
                renderGenericElement={(node, props) => {
                  const Renderer = SHELL_ELEMENT_RENDERERS[node.element];
                  if (!Renderer) return null;
                  return (
                    <Renderer
                      region={
                        typeof node.extra?.region === 'string' ? node.extra.region : 'titlebar'
                      }
                      instance={{
                        instanceId: node.id ?? node.element,
                        elementId: node.element,
                        flexGrow: node.size?.grow,
                        flexShrink: node.size?.shrink,
                        flexBasis: node.size?.basis,
                        style: node.style,
                        props: {
                          text: typeof props.text === 'string' ? props.text : undefined,
                          action: typeof props.action === 'string' ? props.action : undefined,
                        },
                      }}
                    />
                  );
                }}
              />
              {/* Floating dock is a fixed host; its tree node is a marker. */}
              {pinnedPlacementSetting === 'dock-floating' && !chromeHidden ? pinnedSurface : null}
            </>
          ) : (
            <>
              {titlebarFull && !chromeHidden ? legacyTitlebarSurface : null}
              {chromeHidden ? null : pinnedTopSurface}
              <div
                className={`flex min-h-0 w-full flex-1 ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}
              >
                {/* Activity bar + user side bars (#1897): absolute sides,
                    so the row-reverse sidebar position swaps which end
                    of the row each side renders at. */}
                {chromeHidden ? null : (
                  <PlacementShellBars
                    placement={sidebarPosition === 'right' ? 'right' : 'left'}
                    exclude={['sidebar']}
                  />
                )}
                {chromeHidden ? null : sidebarSurface}
                <SidebarInset className="min-h-0 min-w-0">
                  {!titlebarFull && !chromeHidden ? legacyTitlebarSurface : null}
                  {/* Uniform --main-inset gap on all sides (main↔titlebar/
                    sidebar/statusbar/window edge, main↔secondary, split
                    groups): <main> pads half the inset, each group card is
                    padded the other half inside its Dockview slot
                    (index.css), so every visible gap is exactly
                    --main-inset and the grid fills this content box
                    exactly — no margin/padding compensation anywhere. */}
                  {mainSurface}
                  {!statusbarFull && !chromeHidden ? legacyStatusbarSurface : null}
                </SidebarInset>
                {chromeHidden ? null : (
                  <PlacementShellBars
                    placement={sidebarPosition === 'right' ? 'left' : 'right'}
                    exclude={['sidebar']}
                  />
                )}
              </div>
              {/* Floating dock overlays; bottom activity bar takes flow
                space between the shell row and the status bar. */}
              {chromeHidden ? null : pinnedSurface}
              {statusbarFull && !chromeHidden ? legacyStatusbarSurface : null}
            </>
          )}
        </ShellLayoutProvider>
      </SidebarProvider>
      {chromeHidden ? null : <FloatingOmnibar />}
      {chromeHidden ? null : <ConnectionBanner />}
      {/* Remount per account so seen coach marks re-read from that
          account's scoped mirror (adopting the anonymous/legacy copy
          on first sign-in) instead of the anonymous first-load state
          overlaying the signed-in shell. */}
      <CoachMarks key={shellUserId ?? 'anonymous'} />
      <WindowEdgeResizeHandles />
      <Suspense fallback={null}>
        <RemoteServerStartupGate />
        <RemoteSessionDialogs />
      </Suspense>
      <ClipboardSync />
      <SessionExpiryWarning />
      <MruSwitcher />
      <WindowOverview />
      <WindowModeIndicator />
      <Suspense fallback={null}>
        <McpUiCommandHost />
      </Suspense>
      <ContextProducers />
      <Suspense fallback={null}>
        <KeychainBridgeHost />
        <KeychainShareRedeemHost />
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
      <NativeUpdateCheck />
      <ConfirmDialogHost />
      <DeepLinkHost />
      {/* Suppressed toasts still record into the notification centre. */}
      {(zenMode && zenSilentNotifications) || notificationsDoNotDisturb ? null : (
        <Toaster timeout={resolveToastDurationMs(toastDuration)} />
      )}
      <PromptDialogHost />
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
      <InviteAcceptDialog />
      <ManageHostsHost />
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
  const [trpcClient] = useState(() => createDockflowTrpcClient());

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
