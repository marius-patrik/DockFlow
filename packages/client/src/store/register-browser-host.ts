import type { BrowserApi } from '@dockflow/plugin-browser/components/browser-host/browser-host-types';
import { registerBrowserHost } from '@dockflow/plugin-browser/components/browser-host/register-browser-host';
import type { AppRouter } from '@dockflow/server/trpc';
import { useSession } from '@/lib/auth-client';
import { isDocumentPath } from '@/lib/document';
import { openDocumentFile, openFileInEditor, openPanel } from '@/lib/layout';
import { useTRPCClient } from '@/lib/trpc';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Browser plugin's host (session,
 * tRPC browser API, navigation, app-store selected-file state): the
 * panel/components live in @dockflow/plugin-browser and import
 * @dockflow/lib directly, never the client. Imported by the panel
 * registry loader before the Browser panel module, so registration
 * happens before it renders. The plugin's procedure contract is
 * projected from the browser router; the cast at this boundary
 * exists because declaration projection normalizes optional
 * properties (`prop?: T` vs `prop: T | undefined`) under
 * exactOptionalPropertyTypes, so the real client is not directly
 * assignable even though every procedure name/input/output matches.
 * The assertions below keep procedure names drift-checked against
 * the router; a committed projection generator with a --check gate
 * is the named follow-up (issue #319).
 */
type _HistoryProceduresExist =
  | 'list'
  | 'add'
  | 'remove'
  | 'clear' extends keyof AppRouter['browser']['history']
  ? true
  : never;
type _BookmarksProceduresExist =
  | 'list'
  | 'add'
  | 'update'
  | 'remove'
  | 'clear' extends keyof AppRouter['browser']['bookmarks']
  ? true
  : never;
type _DownloadsProceduresExist =
  | 'list'
  | 'create'
  | 'remove'
  | 'clear' extends keyof AppRouter['browser']['downloads']
  ? true
  : never;
type _SessionProceduresExist =
  | 'get'
  | 'save'
  | 'clear' extends keyof AppRouter['browser']['session']
  ? true
  : never;
type _ClearDataExists = 'clearData' extends keyof AppRouter['browser'] ? true : never;
const _proceduresExist: [
  _HistoryProceduresExist,
  _BookmarksProceduresExist,
  _DownloadsProceduresExist,
  _SessionProceduresExist,
  _ClearDataExists,
] = [true, true, true, true, true];
void _proceduresExist;
registerBrowserHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useApi: () => useTRPCClient().browser as unknown as BrowserApi,
  openPanel: (id) => openPanel(id as Parameters<typeof openPanel>[0]),
  openFileInEditor,
  openDocumentFile,
  isDocumentPath,
  setSelectedFile: (path) => useAppStore.getState().setSelectedFile(path),
});
