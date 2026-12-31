import type {
  CodeMutationProcedure,
  CodeQueryProcedure,
  CodeTrpc,
} from '@dockflow/plugin-code/components/code-host/code-host-types';
import { registerCodeHost } from '@dockflow/plugin-code/components/code-host/register-code-host';
import { FileTypeIcon, FolderTypeIcon } from '@dockflow/plugin-explorer/components/file-icons';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import {
  closePanelById,
  editorPanelId,
  openFileInEditor,
  openPanel,
  type PanelId,
} from '@/lib/layout';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import { requestLineReveal } from '../lib/request-line-reveal';
import './register-shell-host';

/**
 * Register the client shell as the Code plugin's host (session, tRPC
 * diagnostics API, typed files/git/lsp tRPC surface + imperative
 * file-search client, app-store open/recent/dirty/readonly slice,
 * layout openers, editor navigation, Explorer reveal, file/folder
 * icons): the Problems panel, editor chrome and Testing view live in
 * @dockflow/plugin-code and import @dockflow/lib directly, never the
 * client. Imported by the panel registry loaders before the Problems
 * and editor file panel modules, so registration happens before they
 * render.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey/queryFilter keep the shell's
 * cache keys. The compile-time checks assert every declared
 * procedure name against the real router's files/git/lsp namespaces,
 * so router drift fails typecheck here instead of at runtime.
 * Answers are the router's own shapes; the plugin declares the
 * fields it reads, so the adapters cast each procedure once.
 */
type NamesCheck<Declared, Router> = keyof Declared extends keyof Router ? true : never;
const procedureChecks: [
  NamesCheck<CodeTrpc['files'], RouterOutputs['files']>,
  NamesCheck<CodeTrpc['git'], RouterOutputs['git']>,
  NamesCheck<CodeTrpc['lsp'], RouterOutputs['lsp']>,
] = [true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): CodeQueryProcedure<I, O> {
  return procedure as CodeQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): CodeMutationProcedure<I, O> {
  return procedure as CodeMutationProcedure<I, O>;
}

registerCodeHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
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
  useTrpc: () => {
    const trpc = useTRPC();
    return useMemo<CodeTrpc>(
      () => ({
        files: {
          list: query(trpc.files.list),
          read: query(trpc.files.read),
          readOptional: query(trpc.files.readOptional),
          write: mutation(trpc.files.write),
          search: query(trpc.files.search),
        },
        git: {
          status: query(trpc.git.status),
          blame: query(trpc.git.blame),
        },
        lsp: {
          servers: query(trpc.lsp.servers),
        },
      }),
      [trpc],
    );
  },
  useClient: () => useTRPCClient(),
  openFileInEditor,
  useOpenFile: () => useAppStore((state) => state.openFile),
  useRecentFiles: () => useAppStore((state) => state.recentFiles),
  useDirtyFiles: () => useAppStore((state) => state.dirtyFiles),
  setDirtyFile: (path, dirty) => useAppStore.getState().setDirtyFile(path, dirty),
  useReadonlyFile: (path) => useAppStore((state) => state.readonlyFiles.includes(path)),
  toggleReadonlyFile: (path) => useAppStore.getState().toggleReadonlyFile(path),
  editorPanelId,
  openPanel: (id) => openPanel(id as PanelId),
  closePanelById,
  requestLineReveal,
  revealInExplorer: (path) => {
    useAppStore.getState().requestExplorerReveal(path);
    openPanel('files');
  },
  fileTypeIcon: FileTypeIcon,
  folderTypeIcon: FolderTypeIcon,
});
