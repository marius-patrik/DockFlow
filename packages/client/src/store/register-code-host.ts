import { registerCodeHost } from '@dockflow/plugin-code/components/code-host/register-code-host';
import { FileTypeIcon, FolderTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { openFileInEditor, openPanel } from '@/lib/layout';
import { requestLineReveal } from '@dockflow/plugin-code/functions/outline';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the Code plugin's host (session, tRPC
 * diagnostics API, editor navigation, Explorer reveal, file/folder
 * icons): the Problems panel and editor chrome live in
 * @dockflow/plugin-code and import @dockflow/lib directly, never the
 * client. Imported by the panel registry loaders before the Problems
 * and editor file panel modules, so registration happens before they
 * render.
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
  revealInExplorer: (path) => {
    useAppStore.getState().requestExplorerReveal(path);
    openPanel('files');
  },
  fileTypeIcon: FileTypeIcon,
  folderTypeIcon: FolderTypeIcon,
});
