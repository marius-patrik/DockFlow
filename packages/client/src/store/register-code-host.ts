import type {
  CodeClient,
  CodeTrpc,
} from '@dockflow/plugin-code/components/code-host/code-host-types';
import { registerCodeHost } from '@dockflow/plugin-code/components/code-host/register-code-host';
import type { AppRouter } from '@dockflow/server/trpc';
import { useSession } from '@/lib/auth-client';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { closePanelById, editorPanelId, openFileInEditor, openPanel } from '@/lib/layout';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Code plugin's host (session, tRPC
 * files/git/lsp API, navigation, app-store file state): the
 * panel/components live in @dockflow/plugin-code and import
 * @dockflow/lib directly, never the client. Imported by the panel
 * registry loader before the Code/Problems panel modules, so
 * registration happens before they render. The plugin's procedure
 * contract is projected from the routers; the cast at this boundary
 * exists because declaration projection normalizes optional
 * properties (`prop?: T` vs `prop: T | undefined`) under
 * exactOptionalPropertyTypes, so the real proxy/client are not
 * directly assignable even though every procedure name/input/output
 * matches. The assertions below keep procedure names drift-checked
 * against the routers; a committed projection generator with a
 * --check gate is the named follow-up (issue #319).
 */
type _FilesProceduresExist =
  | 'read'
  | 'readOptional'
  | 'write'
  | 'list'
  | 'search' extends keyof AppRouter['files']
  ? true
  : never;
type _GitProceduresExist = 'blame' | 'status' extends keyof AppRouter['git'] ? true : never;
type _LspProceduresExist = 'servers' | 'diagnostics' extends keyof AppRouter['lsp'] ? true : never;
const _proceduresExist: [_FilesProceduresExist, _GitProceduresExist, _LspProceduresExist] = [
  true,
  true,
  true,
];
void _proceduresExist;
registerCodeHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useTrpc: () => useTRPC() as unknown as CodeTrpc,
  useClient: () => useTRPCClient() as unknown as CodeClient,
  openPanel: (id) => openPanel(id as Parameters<typeof openPanel>[0]),
  openFileInEditor,
  closePanelById,
  editorPanelId,
  useOpenFile: () => useAppStore((state) => state.openFile),
  useRecentFiles: () => useAppStore((state) => state.recentFiles),
  useReadonlyFile: (path) => useAppStore((state) => state.readonlyFiles.includes(path)),
  toggleReadonlyFile: (path) => useAppStore.getState().toggleReadonlyFile(path),
  setDirtyFile: (path, dirty) => useAppStore.getState().setDirtyFile(path, dirty),
  useDirtyFiles: () => useAppStore((state) => state.dirtyFiles),
  requestExplorerReveal: (path) => useAppStore.getState().requestExplorerReveal(path),
  FileTypeIcon,
  FolderTypeIcon,
});
