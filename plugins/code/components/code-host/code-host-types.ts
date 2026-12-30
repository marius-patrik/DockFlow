import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType } from 'react';

/**
 * Server code API the Code panel calls, named as in the files/git/lsp
 * routers, with input/output types projected from those routers
 * (issue #319). The client registers the tRPC-backed implementation;
 * the plugin never imports the client, the auth client or the router
 * type (multipackage dependency direction).
 */
export type FileEncoding =
  | 'utf8'
  | 'utf8bom'
  | 'utf16le'
  | 'utf16be'
  | 'windows1250'
  | 'windows1252'
  | 'iso88591'
  | 'iso88592';

export interface CodeFileRead {
  path: string;
  content: string;
  encoding: FileEncoding;
  language: string;
}

export interface CodeProcedureTypes {
  files: {
    read: {
      kind: 'query';
      input: { path: string; encoding?: FileEncoding | undefined };
      output: CodeFileRead;
    };
    readOptional: {
      kind: 'query';
      input: { path: string; encoding?: FileEncoding | undefined };
      output: CodeFileRead | null;
    };
    write: {
      kind: 'mutation';
      input: { path: string; content: string; encoding?: FileEncoding | undefined };
      output: { path: string; bytes: number };
    };
    list: {
      kind: 'query';
      input: { path?: string | undefined } | undefined;
      output: {
        path: string;
        entries: Array<{
          name: string;
          path: string;
          type: 'directory' | 'file';
          symlink: boolean;
          size: number;
          modifiedAt: string;
        }>;
      };
    };
    search: {
      kind: 'query';
      input: {
        query: string;
        options?:
          | {
              caseSensitive?: boolean | undefined;
              wholeWord?: boolean | undefined;
              regex?: boolean | undefined;
              include?: string | undefined;
              exclude?: string | undefined;
              useIgnoreFiles?: boolean | undefined;
              followSymlinks?: boolean | undefined;
              maxResults?: number | undefined;
              contextLines?: number | undefined;
            }
          | undefined;
      };
      output: {
        results: Array<{
          path: string;
          line: number | null;
          preview: string;
          contextBefore?: Array<{ line: number; preview: string }> | undefined;
          contextAfter?: Array<{ line: number; preview: string }> | undefined;
        }>;
        truncated: boolean;
      };
    };
  };
  git: {
    blame: {
      kind: 'query';
      input: { path: string };
      output: {
        lines: Array<{
          line: number;
          hash: string;
          author: string;
          time: number;
          summary: string;
        }>;
      };
    };
    status: {
      kind: 'query';
      input: undefined;
      output: {
        isRepo: boolean;
        branch: string;
        upstream: string | null;
        ahead: number;
        behind: number;
        staged: Array<{ path: string; status: string }>;
        unstaged: Array<{ path: string; status: string }>;
        untracked: string[];
      };
    };
  };
  lsp: {
    servers: {
      kind: 'query';
      input: undefined;
      output: {
        servers: Array<{
          id: string;
          label: string;
          languages: string[];
          state: 'running' | 'stopped' | 'failed' | 'unavailable';
          source: string | null;
          version: string | null;
          workspaceRoot: string;
          hostId: string | number;
          hostName: string;
          openDocuments: number;
          diagnostics: { errors: number; warnings: number; files: number };
          lastError: string | null;
          stderrTail: string[];
          installable: boolean;
          installHint: string | null;
        }>;
      };
    };
    diagnostics: {
      kind: 'query';
      input: {
        path?: string | undefined;
        serverId?: string | undefined;
        severity?: 'error' | 'warning' | 'all' | undefined;
      };
      output: {
        total: number;
        files: Array<{
          path: string;
          diagnostics: Array<{
            range: {
              start: { line: number; character: number };
              end: { line: number; character: number };
            };
            severity: number;
            message: string;
            source: string | undefined;
            code: string | undefined;
          }>;
        }>;
      };
    };
  };
}

type QueryInput<Input> = Input extends void
  ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
  : undefined extends Input
    ? (input?: Input, options?: { enabled?: boolean; staleTime?: number }) => never
    : (input: Input, options?: { enabled?: boolean; staleTime?: number }) => never;

export interface CodeQueryProcedure<Input, Output> {
  queryOptions: (
    ...args: Parameters<QueryInput<Input>>
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]>;
  queryKey: (input?: Input) => readonly unknown[];
  queryFilter: (input?: Input) => { queryKey: readonly unknown[] };
}

export interface CodeMutationProcedure<Input, Output> {
  mutationOptions: (options?: {
    onSuccess?: (data: Output, variables: Input) => unknown;
    onError?: (error: { message: string }, variables: Input) => unknown;
  }) => UseMutationOptions<Output, Error, Input>;
}

type TrpcNamespace<Procedures> = {
  [K in keyof Procedures]: Procedures[K] extends { kind: 'query'; input: infer I; output: infer O }
    ? CodeQueryProcedure<I, O>
    : Procedures[K] extends { kind: 'mutation'; input: infer I; output: infer O }
      ? CodeMutationProcedure<I, O>
      : never;
};

export type CodeTrpc = {
  [K in keyof CodeProcedureTypes]: TrpcNamespace<CodeProcedureTypes[K]>;
};

/** Direct client subset (omnibar file search). */
export interface CodeClient {
  files: {
    search: {
      query: (input: {
        query: string;
      }) => Promise<{ results: Array<{ path: string; line: number | null; preview: string }> }>;
    };
  };
}

/** Signed-in user the Code panel gate needs. */
export interface CodeSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * The client shell's half of the Code panel, registered by the client
 * before the panel loads (store/register-code-host): session, the
 * server files/git/lsp API, shell navigation and the app-store file
 * state. Every member has a signed-out / unregistered default, so the
 * panel degrades before registration and core boots with the plugin
 * absent.
 */
export interface CodeHost {
  useSession: () => { data: CodeSession | null | undefined; isPending: boolean };
  useTrpc: () => CodeTrpc;
  useClient: () => CodeClient;
  openPanel: (id: string) => void;
  openFileInEditor: (path: string, options?: { permanent?: boolean }) => void;
  closePanelById: (id: string) => void;
  editorPanelId: (path: string) => string;
  useOpenFile: () => (path: string, options?: { permanent?: boolean }) => void;
  useRecentFiles: () => string[];
  useReadonlyFile: (path: string) => boolean;
  toggleReadonlyFile: (path: string) => 'dirty' | null;
  setDirtyFile: (path: string, dirty: boolean) => void;
  useDirtyFiles: () => Record<string, boolean>;
  requestExplorerReveal: (path: string) => void;
  FileTypeIcon: ComponentType<{ name: string; className?: string }>;
  FolderTypeIcon: ComponentType<{ name: string; open?: boolean; className?: string }>;
}
