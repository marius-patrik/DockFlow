import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { DockviewReact, themeDark } from 'dockview-react';
import { useEffect, useRef, useState } from 'react';
import { AppFooter } from '@/components/AppFooter';
import { AppHeader } from '@/components/AppHeader';
import { AppSidebar } from '@/components/AppSidebar';
import { AuthDialog } from '@/components/AuthControls';
import { CommandPalette } from '@/components/CommandPalette';
import { GlobalContextMenu } from '@/components/GlobalContextMenu';
import { FloatingOmnibar } from '@/components/Omnibar';
import { TitleBar } from '@/components/TitleBar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useSession } from '@/lib/auth-client';
import {
  dockviewComponents,
  dockviewDefaultTabComponent,
  dockviewTabComponents,
  ensureLayoutWiring,
  initLayout,
  loadLayout,
  setLayoutSyncHandler,
} from '@/lib/layout';
import { applySettings, loadLocalSettings } from '@/lib/settings';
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
    if (!userId || !serverLayout.data?.data || !serverLayout.data.updatedAt) return;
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
    }
  }, [userId, serverLayout.data]);
}

function DockflowShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  useLayoutSync();
  useFileWatch();

  // Apply persisted settings (language, omnibar location, …) on load.
  useEffect(() => {
    applySettings(loadLocalSettings().values);
  }, []);

  // HMR can reload layout/store modules without remounting Dockview, which
  // would strand openPanel/openFile; re-assert the wiring on every render.
  useEffect(() => {
    ensureLayoutWiring();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    const onOpenPalette = () => setPaletteOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('dockflow:open-palette', onOpenPalette);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('dockflow:open-palette', onOpenPalette);
    };
  }, []);

  return (
    <div className="dark h-dvh bg-background text-foreground">
      <SidebarProvider className="h-full min-h-0 flex-col">
        <TitleBar onOpenPalette={() => setPaletteOpen(true)} />
        <GlobalContextMenu onOpenPalette={() => setPaletteOpen(true)} />
        <div className="flex min-h-0 w-full flex-1">
          <AppSidebar />
          <SidebarInset className="min-h-0 min-w-0">
            <AppHeader />
            <main className="min-h-0 flex-1">
              <DockviewReact
                className="dockview-theme-dark h-full"
                theme={themeDark}
                components={dockviewComponents}
                tabComponents={dockviewTabComponents}
                defaultTabComponent={dockviewDefaultTabComponent}
                onReady={initLayout}
              />
            </main>
            <AppFooter />
          </SidebarInset>
        </div>
      </SidebarProvider>
      <FloatingOmnibar />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <AuthDialog />
      <Toaster />
    </div>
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
        <TooltipProvider>
          <DockflowShell />
        </TooltipProvider>
      </TRPCProvider>
    </QueryClientProvider>
  );
}
