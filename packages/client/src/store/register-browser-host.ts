import type {
  BrowserApi,
  BrowserMutationProcedure,
  BrowserOutputs,
  BrowserQueryProcedure,
} from '@dockflow/plugin-browser/components/browser-host/browser-host-types';
import { registerBrowserHost } from '@dockflow/plugin-browser/components/browser-host/register-browser-host';
import { isDocumentPath } from '@dockflow/plugin-document/functions/document';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { fetchAllKeysetItems } from '@/lib/fetch-all-keyset-items';
import { openDocumentFile, openFileInEditor, openPanel, type PanelId } from '@/lib/layout';
import { type RouterOutputs, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the browser plugin's host (session,
 * typed browser tRPC client, layout openers, app-store
 * selected-file setter, injected plugin-document isDocumentPath):
 * the Browser panel lives in @dockflow/plugin-browser and imports
 * @dockflow/lib directly, never the client or another plugin.
 * Imported by the panel registry before the plugin module, so
 * registration happens before it renders.
 *
 * The adapters below hand the plugin the real imperative tRPC
 * procedures, so query/mutate calls and the panel's React Query
 * cache keys stay identical to the shell's. The compile-time checks
 * assert every declared procedure name against the real router's
 * browser namespace (history/bookmarks/downloads/session
 * sub-routers plus clearData), so router drift fails typecheck here
 * instead of at runtime. Answers are the router's own shapes; the
 * plugin declares the fields it reads, so the adapters cast each
 * procedure once.
 */
type DeclaredHistory = keyof BrowserOutputs['history'];
type RouterHistory = keyof RouterOutputs['browser']['history'];
type DeclaredBookmarks = keyof BrowserOutputs['bookmarks'];
type RouterBookmarks = keyof RouterOutputs['browser']['bookmarks'];
type DeclaredDownloads = keyof BrowserOutputs['downloads'];
type RouterDownloads = keyof RouterOutputs['browser']['downloads'];
type DeclaredSession = keyof BrowserOutputs['session'];
type RouterSession = keyof RouterOutputs['browser']['session'];
type DeclaredFlat = Exclude<
  keyof BrowserOutputs,
  'history' | 'bookmarks' | 'downloads' | 'session'
>;
type RouterBrowser = keyof RouterOutputs['browser'];

// Every declared procedure exists on the router.
type HistoryNamesCheck = DeclaredHistory extends RouterHistory ? true : never;
type BookmarksNamesCheck = DeclaredBookmarks extends RouterBookmarks ? true : never;
type DownloadsNamesCheck = DeclaredDownloads extends RouterDownloads ? true : never;
type SessionNamesCheck = DeclaredSession extends RouterSession ? true : never;
type NamesCheck = DeclaredFlat extends RouterBrowser ? true : never;
const procedureChecks: [
  HistoryNamesCheck,
  BookmarksNamesCheck,
  DownloadsNamesCheck,
  SessionNamesCheck,
  NamesCheck,
] = [true, true, true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<Output>(procedure: unknown): BrowserQueryProcedure<Output> {
  return procedure as BrowserQueryProcedure<Output>;
}

function mutation<Output>(procedure: unknown): BrowserMutationProcedure<Output> {
  return procedure as BrowserMutationProcedure<Output>;
}

registerBrowserHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useBrowserApi: () => {
    const client = useTRPCClient();
    return useMemo<BrowserApi>(
      () => ({
        history: {
          // Router list is keyset-paginated ({ items, nextCursor });
          // the declared panel shape is the item array. A caller
          // limit/query/cursor stays a single page; otherwise the
          // full set is walked.
          list: {
            query: (input) =>
              input &&
              (input.limit !== undefined || input.query !== undefined || input.cursor !== undefined)
                ? client.browser.history.list
                    .query(input as { limit?: number; query?: string; cursor?: string })
                    .then((page) => page.items)
                : fetchAllKeysetItems((cursor) =>
                    client.browser.history.list.query(cursor ? { cursor } : undefined),
                  ),
          },
          add: mutation(client.browser.history.add),
          remove: mutation(client.browser.history.remove),
          clear: mutation(client.browser.history.clear),
        },
        bookmarks: {
          list: {
            query: (input) =>
              input && (input.limit !== undefined || input.cursor !== undefined)
                ? client.browser.bookmarks.list
                    .query(input as { limit?: number; cursor?: string })
                    .then((page) => page.items)
                : fetchAllKeysetItems((cursor) =>
                    client.browser.bookmarks.list.query(cursor ? { cursor } : undefined),
                  ),
          },
          add: mutation(client.browser.bookmarks.add),
          update: mutation(client.browser.bookmarks.update),
          remove: mutation(client.browser.bookmarks.remove),
        },
        downloads: {
          list: {
            query: (input) =>
              input && (input.limit !== undefined || input.cursor !== undefined)
                ? client.browser.downloads.list
                    .query(input as { limit?: number; cursor?: string })
                    .then((page) => page.items)
                : fetchAllKeysetItems((cursor) =>
                    client.browser.downloads.list.query(cursor ? { cursor } : undefined),
                  ),
          },
          create: mutation(client.browser.downloads.create),
          remove: mutation(client.browser.downloads.remove),
        },
        session: {
          get: query(client.browser.session.get),
          save: mutation(client.browser.session.save),
        },
        clearData: mutation(client.browser.clearData),
      }),
      [client],
    );
  },
  openDocumentFile,
  openFileInEditor,
  openPanel: (id) => openPanel(id as PanelId),
  setSelectedFile: (path) => useAppStore.getState().setSelectedFile(path),
  isDocumentPath,
});
