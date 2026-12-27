import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { DockviewReact, themeDark, themeLight } from 'dockview-react';
import { useEffect, useRef, useState } from 'react';
import { Plus } from '@/components/AnimatedIcon';
import { AppFooter } from '@/components/AppFooter';
import { AppSidebar } from '@/components/AppSidebar';
import { AuthDialog } from '@/components/AuthControls';
import { ClipboardManagerDialog, ClipboardSync } from '@/components/ClipboardManager';
import { CommandPalette } from '@/components/CommandPalette';
import { GlobalContextMenu } from '@/components/GlobalContextMenu';
import { GroupHeaderActions, GroupHeaderLeftActions } from '@/components/GroupHeaderActions';
import { FloatingOmnibar } from '@/components/Omnibar';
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
import { useSession } from '@/lib/auth-client';
import { installClipboardCapture, openClipboardManager } from '@/lib/clipboard';
import {
  bindingLabel,
  handleKeybindingEvent,
  registerCommand,
  useKeybindingsVersion,
} from '@/lib/keybindings';

function useKeybindingsVersionLabel(commandId: string): string {
  useKeybindingsVersion();
  return bindingLabel(commandId);
}

import {
  closeActivePanel,
  dockviewComponents,
  dockviewDefaultTabComponent,
  dockviewTabComponents,
  ensureLayoutWiring,
  initLayout,
  isSecondaryLocation,
  loadLayout,
  maximizeActivePanel,
  openPanel,
  openPanelInSecondary,
  PANEL_IDS,
  panelTitle,
  setLayoutSyncHandler,
  setSecondaryPanelLocation,
  splitPanel,
  toggleSecondaryPanel,
  useDockAreaState,
} from '@/lib/layout';
import {
  applySettings,
  getSettingsValues,
  loadLocalSettings,
  subscribeSettings,
  useSetting,
} from '@/lib/settings';
import { runActiveToolbarAction } from '@/lib/toolbar';
import { TRPCProvider, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useFileWatch } from '@/lib/watch';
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
      timer = setTimeout(() => {
        client.layouts.save
          .mutate({ data: blob })
          .then((result) => {
            useAppStore.setState({ layoutUpdatedAt: result.updatedAt });
          })
          .catch(() => {
            // Offline or signed out mid-save: localStorage copy still stands.
          });
      }, 800);
    });
    return () => {
      if (timer) clearTimeout(timer);
      setLayoutSyncHandler(null);
    };
  }, [userId, client]);

  useEffect(() => {
    if (!userId || serverLayout.isPending) return;
    if (!serverLayout.data?.data || !serverLayout.data.updatedAt) {
      const local = useAppStore.getState().layoutBlob;
      if (local && appliedFor.current !== `${userId}:empty`) {
        appliedFor.current = `${userId}:empty`;
        client.layouts.save
          .mutate({ data: local })
          .then((result) => useAppStore.setState({ layoutUpdatedAt: result.updatedAt }))
          .catch(() => {});
      }
      return;
    }
    const key = `${userId}:${serverLayout.data.updatedAt}`;
    if (appliedFor.current === key) return;
    appliedFor.current = key;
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
      if (local) {
        client.layouts.save
          .mutate({ data: local })
          .then((result) => useAppStore.setState({ layoutUpdatedAt: result.updatedAt }))
          .catch(() => {});
      }
    }
  }, [userId, serverLayout.data, serverLayout.isPending, client]);
}

/**
 * Empty main area: with no grid group there is no group card for
 * index.css to paint chrome on, so the hint itself is the main card —
 * same border, background and --main-effective-radius (appearance.
 * mainCorners) as a group card, inset half --main-inset from the main
 * slot boundary on every side. The slot boundary moves with the
 * secondary area: when it is visible (expanded or collapsed strip)
 * the card stops half an inset short of it, so the hint stays centred
 * in the main card while the secondary has tabs. Pointer events pass
 * through (except the buttons) so tab drags still land on the grid.
 */
function EmptyWorkspace({ onOpenPalette }: { onOpenPalette: () => void }) {
  const paletteBinding = useKeybindingsVersionLabel('palette.open');
  const sidebarBinding = useKeybindingsVersionLabel('view.toggle-sidebar');
  const location = useAppStore((state) => state.secondaryLocation);
  const { secondarySlotSize } = useDockAreaState();
  const halfInset = 'calc(var(--main-gap) / 2)';
  const slotEdge = `calc(${secondarySlotSize}px + var(--main-gap) / 2)`;
  const style: React.CSSProperties = {
    top: location === 'top' && secondarySlotSize > 0 ? slotEdge : halfInset,
    bottom: location === 'bottom' && secondarySlotSize > 0 ? slotEdge : halfInset,
    left: location === 'left' && secondarySlotSize > 0 ? slotEdge : halfInset,
    right: location === 'right' && secondarySlotSize > 0 ? slotEdge : halfInset,
  };
  return (
    <div
      className="pointer-events-none absolute z-10 flex flex-col items-center justify-center gap-3 overflow-hidden rounded-(--main-effective-radius) border border-(--main-border) bg-(--main-background) px-4 text-center text-(--main-foreground)"
      style={style}
    >
      <p className="text-2xl font-semibold tracking-tight text-muted-foreground/60">Dockflow</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Nothing open. Pick a panel from the sidebar, or search files and commands.
      </p>
      <div className="pointer-events-auto flex gap-2">
        <Button variant="outline" size="sm" onClick={onOpenPalette}>
          Search… <kbd className="ml-1 text-xs text-muted-foreground">{paletteBinding}</kbd>
        </Button>
        <Button variant="ghost" size="sm" onClick={() => openPanel('files')}>
          Open Files
        </Button>
        <Button variant="ghost" size="sm" onClick={() => openPanel('settings')}>
          Settings
        </Button>
      </div>
      <p className="text-xs text-muted-foreground/70">
        {paletteBinding} palette · {sidebarBinding} sidebar · right-click for actions
      </p>
    </div>
  );
}

/**
 * Empty secondary area: hint + "+" tab-type dropdown, overlaid on the
 * edge group's content area (below its tab bar). The tab bar's own +
 * (GroupHeaderActions) works too; this is the discoverable empty state.
 * Default is empty — no panel is auto-opened here.
 */
function SecondaryEmptyHint() {
  const open = useAppStore((state) => state.secondaryOpen);
  const empty = useAppStore((state) => state.secondaryEmpty);
  const location = useAppStore((state) => state.secondaryLocation);
  const size = useAppStore((state) => state.secondarySize);
  if (!open || !empty || size <= 0) return null;
  // Exact content box of the secondary card (index.css): the edge slot
  // is padded half --main-inset, the card border is --border-width,
  // and the header (always on top) is --tabbar-height tall including
  // its border. Centring in the raw slot instead left the hint half a
  // gap + half a header off the visible content area.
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
        Secondary panel is empty. Drag a tab here, or add one:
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
            <DropdownMenuLabel>Open in secondary panel</DropdownMenuLabel>
            {PANEL_IDS.map((id) => {
              const Icon = PANEL_ICONS[id];
              return (
                <DropdownMenuItem key={id} onClick={() => openPanelInSecondary(id)}>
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

function DockflowShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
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
  const [sidebarOpen, setSidebarOpen] = useState(
    () => loadLocalSettings().values['appearance.sidebarCollapsed'] !== true,
  );
  const { data: session } = useSession();
  const client = useTRPCClient();
  useLayoutSync();
  useFileWatch();

  // Apply persisted settings (theme, language, omnibar location, …) on load.
  useEffect(() => {
    applySettings(loadLocalSettings().values);
  }, []);

  // Clipboard history capture (copy/cut/paste anywhere in the app).
  useEffect(() => installClipboardCapture(), []);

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

  // Account-sync settings changes made outside the Settings panel
  // (pinned panels, keybindings) — debounced, merged record.
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let first = true;
    const unsubscribe = subscribeSettings(() => {
      if (first) {
        first = false;
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        client.settings.save.mutate({ data: getSettingsValues() }).catch(() => {
          // Local copy stands; next change retries.
        });
      }, 800);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [session, client]);

  // HMR can reload layout/store modules without remounting Dockview, which
  // would strand openPanel/openFile; re-assert the wiring on every render.
  useEffect(() => {
    ensureLayoutWiring();
  });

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
        id: 'window.maximize',
        label: 'Maximize / restore panel',
        category: 'Window',
        defaultBinding: 'mod+shift+m',
        handler: maximizeActivePanel,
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
      registerCommand({
        id: 'view.toggle-secondary-panel',
        label: 'Toggle secondary panel',
        category: 'View',
        defaultBinding: 'mod+j',
        handler: toggleSecondaryPanel,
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
    ];
    const onKeyDown = (event: KeyboardEvent) => handleKeybindingEvent(event);
    const onOpenPalette = () => setPaletteOpen(true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('dockflow:open-palette', onOpenPalette);
    return () => {
      for (const dispose of disposers) dispose();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('dockflow:open-palette', onOpenPalette);
    };
  }, []);

  return (
    <div
      className={`${resolvedTheme === 'dark' ? 'dark' : 'light'} h-dvh bg-(--shell-background) text-(--shell-foreground)`}
      style={
        {
          '--shell-sidebar-top': titlebarFull ? 'var(--titlebar-height-px)' : '0px',
          '--shell-sidebar-bottom': statusbarFull ? 'var(--statusbar-height-px)' : '0px',
        } as React.CSSProperties
      }
    >
      <SidebarProvider
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className="h-full min-h-0 flex-col"
      >
        <ShellLayoutProvider>
          {titlebarFull ? <TitleBar /> : null}
          <GlobalContextMenu onOpenPalette={() => setPaletteOpen(true)} />
          <div
            className={`flex min-h-0 w-full flex-1 ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}
          >
            <AppSidebar />
            <SidebarInset className="min-h-0 min-w-0">
              {!titlebarFull ? <TitleBar /> : null}
              {/* Uniform --main-inset gap on all sides (main↔titlebar/
                  sidebar/statusbar/window edge, main↔secondary, split
                  groups): <main> pads half the inset, each group card is
                  padded the other half inside its Dockview slot
                  (index.css), so every visible gap is exactly
                  --main-inset and the grid fills this content box
                  exactly — no margin/padding compensation anywhere. */}
              <main className="relative min-h-0 flex-1 bg-transparent p-[calc(var(--main-gap)/2)]">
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
                    // Floating windows may overlap sidebar/titlebar/statusbar
                    // (z 40 via --dv-overlay-z-index, below menus/dialogs z-50);
                    // dragging is bounded by the viewport, not the card.
                    floatingGroupBounds="boundedWithinViewport"
                    onReady={(event) => {
                      initLayout(event);
                      setLayoutReady(true);
                    }}
                  />
                  {layoutReady && mainEmpty && !secondaryMaximized ? (
                    <EmptyWorkspace onOpenPalette={() => setPaletteOpen(true)} />
                  ) : null}
                  {layoutReady ? <SecondaryEmptyHint /> : null}
                </div>
              </main>
              {!statusbarFull ? <AppFooter /> : null}
            </SidebarInset>
          </div>
          {statusbarFull ? <AppFooter /> : null}
        </ShellLayoutProvider>
      </SidebarProvider>
      <FloatingOmnibar />
      <ClipboardSync />
      <ClipboardManagerDialog />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <AuthDialog />
      <Toaster />
    </div>
  );
}

function DelayedTooltipProvider({ children }: { children: React.ReactNode }) {
  const delay = useSetting<number>('appearance.tooltipDelay');
  return (
    <TooltipProvider delay={typeof delay === 'number' ? delay : 400}>{children}</TooltipProvider>
  );
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [httpBatchLink({ url: '/api/trpc' })],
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
