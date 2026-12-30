import type { EditorEncoding } from '@dockflow/lib/editor-status';
import type { FileSearchClient } from '@dockflow/lib/omnibar';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import type { CodeDiagnosticsResult } from '../../functions/code-diagnostics-types';

/** Signed-in user the Problems panel gate needs. */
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

/** One server query procedure (React Query shape, cache keys shared). */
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

/** One server mutation procedure, same registration contract. */
export interface CodeMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

export interface CodeFileRead {
  content: string;
  encoding?: EditorEncoding;
  language: string;
}

export interface CodeBlameLine {
  line: number;
  hash: string;
  author: string;
  time: number;
  summary: string;
}

export interface CodeSearchMatch {
  path: string;
  line: number | null;
  preview: string;
}

/** Declared outputs for fields code surfaces read. */
export interface CodeOutputs {
  files: {
    read: CodeFileRead;
    readOptional: { content: string } | null;
    list: { entries: Array<{ name: string; path: string; type: string }> };
    search: { results: CodeSearchMatch[]; truncated: boolean };
    write: unknown;
  };
  git: {
    blame: { lines: CodeBlameLine[] };
    status: unknown;
  };
  lsp: {
    servers: {
      servers: Array<{ id: string; workspaceRoot?: string | null; state: string }>;
    };
  };
}

type Query<Input, Output> = CodeQueryProcedure<Input, Output>;
type Mutation<Input, Output> = CodeMutationProcedure<Input, Output>;

/** Typed tRPC surface the editor/Testing surfaces call. */
export interface CodeTrpc {
  files: {
    read: Query<{ path: string; encoding?: EditorEncoding }, CodeOutputs['files']['read']>;
    readOptional: Query<{ path: string }, CodeOutputs['files']['readOptional']>;
    list: Query<{ path?: string } | undefined, CodeOutputs['files']['list']>;
    search: Query<
      {
        query: string;
        options?: { regex?: boolean; maxResults?: number; useIgnoreFiles?: boolean };
      },
      CodeOutputs['files']['search']
    >;
    write: Mutation<
      { path: string; content: string; encoding?: EditorEncoding },
      CodeOutputs['files']['write']
    >;
  };
  git: {
    blame: Query<{ path: string }, CodeOutputs['git']['blame']>;
    status: Query<void, CodeOutputs['git']['status']>;
  };
  lsp: {
    servers: Query<void, CodeOutputs['lsp']['servers']>;
  };
}

/**
 * The client shell's half of the code surfaces, registered by the
 * client before the Problems panel or editor file panel loads
 * (store/register-code-host): session, server diagnostics API, the
 * editor navigation a diagnostic click performs, and the Explorer
 * reveal + file/folder icons the editor breadcrumbs render (icon
 * themes are shell-owned). Every member has a signed-out/local-only
 * default, so the surfaces degrade before/without registration.
 */
export interface CodeHost {
  useSession: () => { data: CodeSession | null | undefined; isPending: boolean };
  useTrpc: () => CodeTrpc;
  useClient: () => FileSearchClient;
  useOpenFile: () => (path: string, options?: { permanent?: boolean }) => void;
  useRecentFiles: () => string[];
  useDirtyFiles: () => Record<string, boolean>;
  useReadonlyFile: (path: string) => boolean;
  toggleReadonlyFile: (path: string) => 'dirty' | null;
  setDirtyFile: (path: string, dirty: boolean) => void;
  editorPanelId: (path: string) => string;
  closePanelById: (id: string) => void;
  openPanel: (id: string) => void;
  useCodeApi: () => CodeApi;
  openFileInEditor: (path: string) => void;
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
