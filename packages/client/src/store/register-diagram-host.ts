import { registerDiagramHost } from '@dockflow/plugin-diagram/components/diagram-host/register-diagram-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { fetchAllDiagramPages } from '@/lib/fetch-all-diagram-pages';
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
        // Page through every diagram (keyset cursor, database.md §22)
        // so the merge is never capped at the first page.
        list: () =>
          fetchAllDiagramPages((cursor) =>
            client.diagrams.list.query({ limit: 100, ...(cursor ? { cursor } : {}) }),
          ),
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
  loadMonaco: () =>
    import('@dockflow/plugin-code/functions/monaco').then((module) => ({
      useMonacoTheme: module.useMonacoTheme,
      useMonacoOptions: module.useMonacoOptions,
      registerMonacoClipboard: module.registerMonacoClipboard,
    })),
});
