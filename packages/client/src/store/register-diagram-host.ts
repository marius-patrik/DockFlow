import { registerDiagramHost } from '@dockflow/plugin-diagram/components/diagram-host/register-diagram-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { fetchAllKeysetItems } from '@/lib/fetch-all-keyset-items';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Diagram plugin's host (session, tRPC
 * diagrams API, open-diagram requests, Monaco setup): the panel lives in
 * @dockflow/plugin-diagram and imports @dockflow/lib directly, never the
 * client. Imported by the panel registry loader before the panel module,
 * so registration happens before the panel renders. The Monaco import
 * rides this lazy chunk, keeping monaco-editor off the shell open path
 * exactly as the panel's own dynamic import did.
 */
registerDiagramHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  useDiagramsApi: () => {
    const trpc = useTRPC();
    const client = useTRPCClient();
    return useMemo(
      () => ({
        listQueryKey: trpc.diagrams.list.queryKey(),
        // Keyset list (§22): walk every page for the panel's full set.
        list: () =>
          fetchAllKeysetItems((cursor) => client.diagrams.list.query({ limit: 500, cursor })),
        create: (input: { name: string; code: string }) => client.diagrams.create.mutate(input),
        update: (input: {
          id: number;
          name: string;
          code: string;
          baseUpdatedAt?: string | undefined;
        }) => client.diagrams.update.mutate(input),
        delete: (input: { id: number }) => client.diagrams.delete.mutate(input),
        get: (id: number) => client.diagrams.get.query({ id }),
      }),
      [trpc, client],
    );
  },
  useDiagramRequest: () => useAppStore((state) => state.diagramRequest),
  loadMonaco: async () => {
    const [{ useMonacoTheme }, { useMonacoOptions }, { registerMonacoClipboard }] =
      await Promise.all([
        import('@/lib/use-monaco-theme'),
        import('@/lib/use-monaco-options'),
        import('@/lib/register-monaco-clipboard'),
      ]);
    return { useMonacoTheme, useMonacoOptions, registerMonacoClipboard };
  },
});
