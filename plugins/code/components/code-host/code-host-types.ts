import type { EditorEncoding } from '@dockflow/lib/editor-status';
import type { BlameLine } from '@dockflow/lib/git-blame/parse-blame-porcelain';
import type { FileSearchClient } from '@dockflow/lib/omnibar';
import type {
  SearchMatchResult,
  WorkspaceSearchOptions,
} from '@dockflow/lib/workspace-search/search-options';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import type { CodeDiagnosticsResult } from '../../functions/code-diagnostics-types';

/** Signed-in user the code surfaces gate on. */
export interface CodeSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * Server code API the Problems panel reads. The client registers the
 * tRPC-backed implementation (`lsp.diagnostics`, same query key the
 * shell used, so the cache is shared); the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface CodeApi {
  diagnosticsQueryKey: readonly unknown[];
  fetchDiagnostics: () => Promise<CodeDiagnosticsResult>;
}

/**
 * One server query procedure the editor/Testing surfaces call through
 * React Query: the client registers the real tRPC procedure, whose
 * queryOptions / queryKey / queryFilter keep the cache keys identical
 * to the shell's. Output shapes are declared below for the fields the
 * surfaces read, matching the server procedures (files inspection /
 * search, git inspection, lsp server procedures); the client glue
 * asserts the declared procedure names against the real router, so
 * drift fails typecheck at registration, never at runtime.
 */
export interface CodeQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
  queryFilter: (input?: Partial<Input>) => { queryKey: readonly unknown[] };
}

/** One server mutation procedure, same registration contract as queries. */
export interface CodeMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** files.read / files.readOptional payload (readOptional: null when absent). */
export interface CodeFileContent {
  path: string;
  content: string;
  encoding: EditorEncoding;
  language: string;
}

/** lsp.servers entry: the fields the editor's LSP gate reads. */
export interface CodeLanguageServerStatus {
  id: string;
  label: string;
  languages: string[];
  state: 'unavailable' | 'running' | 'failed' | 'stopped';
  workspaceRoot: string;
}

type Query<Input, Output> = CodeQueryProcedure<Input, Output>;
type Mutation<Input, Output> = CodeMutationProcedure<Input, Output>;

/**
 * The typed files/git/lsp tRPC surface the editor and Testing
 * surfaces call through React Query: files read/readOptional (editor
 * buffer + user snippets), write (save / save-as), list + git status
 * (save invalidation keys), search (Testing discovery), git blame
 * (current-line decoration) and lsp servers (LSP activation gate).
 */
export interface CodeTrpc {
  files: {
    list: Query<
      { path?: string | undefined },
      {
        path: string;
        entries: {
          name: string;
          path: string;
          type: 'file' | 'directory';
          symlink: boolean;
          size: number;
          modifiedAt: string;
        }[];
      }
    >;
    read: Query<{ path: string; encoding?: EditorEncoding | undefined }, CodeFileContent>;
    readOptional: Query<
      { path: string; encoding?: EditorEncoding | undefined },
      CodeFileContent | null
    >;
    write: Mutation<
      { path: string; content: string; encoding?: EditorEncoding | undefined },
      { path: string; bytes: number }
    >;
    search: Query<
      { query: string; options?: WorkspaceSearchOptions | undefined },
      { results: SearchMatchResult[]; truncated: boolean }
    >;
  };
  git: {
    status: Query<
      Record<string, never>,
      {
        isRepo: boolean;
        branch: string;
        upstream: string | null;
        ahead: number;
        behind: number;
        staged: { path: string; status: string }[];
        unstaged: { path: string; status: string }[];
        untracked: string[];
      }
    >;
    blame: Query<{ path: string }, { lines: BlameLine[] }>;
  };
  lsp: {
    servers: Query<Record<string, never>, { servers: CodeLanguageServerStatus[] }>;
  };
}

/**
 * The client shell's half of the code surfaces, registered by the
 * client before the Problems panel, editor file panel or Testing
 * view loads (store/register-code-host): session, server diagnostics
 * API, the typed files/git/lsp tRPC surface plus the imperative
 * file-search client (omnibar), the app-store slice (open/recent/
 * dirty/readonly files), the layout openers (panel, close-by-id,
 * editor panel id) and the Explorer reveal + file/folder icons the
 * editor breadcrumbs render (icon themes are shell-owned). Every
 * member has a signed-out/local-only default, so the surfaces
 * degrade before/without registration.
 */
export interface CodeHost {
  useSession: () => { data: CodeSession | null | undefined; isPending: boolean };
  useCodeApi: () => CodeApi;
  useTrpc: () => CodeTrpc;
  useClient: () => FileSearchClient;
  openFileInEditor: (path: string) => void;
  useOpenFile: () => (path: string, options?: { permanent?: boolean }) => void;
  useRecentFiles: () => string[];
  useDirtyFiles: () => Record<string, boolean>;
  setDirtyFile: (path: string, dirty: boolean) => void;
  useReadonlyFile: (path: string) => boolean;
  /** Toggle a file readonly/writable; 'dirty' when a dirty file refuses. */
  toggleReadonlyFile: (path: string) => 'dirty' | null;
  editorPanelId: (path: string) => string;
  openPanel: (id: string) => void;
  closePanelById: (id: string) => void;
  requestLineReveal: (path: string, line: number) => void;
  /** Reveal a path in Explorer and open the Explorer panel. */
  revealInExplorer: (path: string) => void;
  fileTypeIcon: ComponentType<{ name: string; className?: string | undefined }>;
  folderTypeIcon: ComponentType<{
    name?: string | undefined;
    open?: boolean | undefined;
    className?: string | undefined;
  }>;
}
