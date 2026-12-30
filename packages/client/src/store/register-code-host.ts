import { registerCodeHost } from '@dockflow/plugin-code/components/code-host/register-code-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { openFileInEditor } from '@/lib/layout';
import { requestLineReveal } from '@/lib/outline';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Code plugin's host (session, tRPC
 * diagnostics API, editor navigation): the Problems panel lives in
 * @dockflow/plugin-code and imports @dockflow/lib directly, never the
 * client. Imported by the panel registry loader before the Problems
 * panel module, so registration happens before it renders.
 */
registerCodeHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
  },
  useCodeApi: () => {
    const trpc = useTRPC();
    const client = useTRPCClient();
    return useMemo(
      () => ({
        diagnosticsQueryKey: trpc.lsp.diagnostics.queryKey({ severity: 'all' }),
        fetchDiagnostics: () => client.lsp.diagnostics.query({ severity: 'all' }),
      }),
      [trpc, client],
    );
  },
  openFileInEditor,
  requestLineReveal,
});
