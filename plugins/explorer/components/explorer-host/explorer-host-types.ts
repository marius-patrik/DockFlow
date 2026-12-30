import type { FileSearchClient } from '@dockflow/lib/omnibar';
import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { SearchEditorSpec } from '../../functions/workspace-search/search-editor-spec';
import type {
  SearchMatchResult,
  WorkspaceSearchOptions,
} from '../../functions/workspace-search/search-options';

/** Signed-in user the Explorer surfaces gate on. */
export interface ExplorerSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the Explorer surfaces call through React
 * Query: the client registers the real tRPC procedure, whose
 * queryOptions / queryKey / queryFilter keep the cache keys identical
 * to the shell's. Output shapes are declared below for the fields the
 * surfaces read, and the client glue asserts every declared procedure
 * name against the real router, so drift fails typecheck at
 * registration, never at runtime.
 */
export interface ExplorerQueryProcedure<Input, Output> {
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
export interface ExplorerMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/** files.list entry (the tree's FileEntry shape). */
export interface ExplorerFileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  symlink?: boolean;
  size: number;
  modifiedAt: string;
}

/** Declared files/git/music/nodes outputs, asserted against the real
 * router at registration (client store/register-explorer-host). */
export interface ExplorerOutputs {
  files: {
    list: { entries: ExplorerFileEntry[] };
    read: Record<string, unknown>;
    search: { results: SearchMatchResult[]; truncated: boolean };
    create: Record<string, unknown>;
    rename: Record<string, unknown>;
    delete: { trashId?: string | null };
    trashRestore: { path: string };
    copy: Record<string, unknown>;
    upload: Record<string, unknown>;
    replaceInFiles: { dryRun: boolean; total: number; files: unknown[] };
  };
  git: {
    status: {
      unstaged: { path: string; status: string }[];
      staged: { path: string; status: string }[];
      untracked: string[];
    };
  };
  music: {
    library: Record<string, unknown>;
    importFromHost: { trackIds: number[] };
  };
  nodes: {
    trashList: {
      retentionDays: number;
      items: { id: string; kind: string; name: string; deletedAt: string }[];
    };
    restore: { restored: boolean; reason?: string };
    purge: Record<string, unknown>;
    purgeAll: { nodes: number };
  };
}

type Query<Input, Output> = ExplorerQueryProcedure<Input, Output>;
type Mutation<Input, Output> = ExplorerMutationProcedure<Input, Output>;

/**
 * The typed files/git/music/nodes tRPC surface the Explorer surfaces
 * call through React Query (6 queries, 11 mutations): files
 * list/read/search + create/rename/delete/trashRestore/copy/upload/
 * replaceInFiles; git status (tree decorations); music library
 * (invalidation key) + importFromHost (send-to-Music); nodes
 * trashList + restore/purge/purgeAll (node trash bin).
 */
export interface ExplorerApi {
  files: {
    list: Query<{ path?: string }, ExplorerOutputs['files']['list']>;
    read: Query<{ path: string }, ExplorerOutputs['files']['read']>;
    search: Query<
      { query: string; options?: WorkspaceSearchOptions | undefined },
      ExplorerOutputs['files']['search']
    >;
    create: Mutation<
      { path: string; type: 'file' | 'directory' },
      ExplorerOutputs['files']['create']
    >;
    rename: Mutation<{ from: string; to: string }, ExplorerOutputs['files']['rename']>;
    delete: Mutation<{ path: string }, ExplorerOutputs['files']['delete']>;
    trashRestore: Mutation<{ id: string }, ExplorerOutputs['files']['trashRestore']>;
    copy: Mutation<{ from: string; to: string }, ExplorerOutputs['files']['copy']>;
    upload: Mutation<{ path: string; dataBase64: string }, ExplorerOutputs['files']['upload']>;
    replaceInFiles: Mutation<
      {
        query: string;
        replacement: string;
        options?: WorkspaceSearchOptions | undefined;
        paths?: string[] | undefined;
        dryRun?: boolean | undefined;
        single?: { path: string; line: number } | undefined;
      },
      ExplorerOutputs['files']['replaceInFiles']
    >;
  };
  git: {
    status: Query<Record<string, never>, ExplorerOutputs['git']['status']>;
  };
  music: {
    library: Query<Record<string, never>, ExplorerOutputs['music']['library']>;
    importFromHost: Mutation<{ path: string }, ExplorerOutputs['music']['importFromHost']>;
  };
  nodes: {
    trashList: Query<Record<string, never>, ExplorerOutputs['nodes']['trashList']>;
    restore: Mutation<{ nodeId: string }, ExplorerOutputs['nodes']['restore']>;
    purge: Mutation<{ nodeId: string }, ExplorerOutputs['nodes']['purge']>;
    purgeAll: Mutation<void, ExplorerOutputs['nodes']['purgeAll']>;
  };
}

/** plugin-preferences file-nesting pattern (explorer.fileNesting). */
export interface FileNestingPattern {
  parent: string;
  children: string[];
}

/** plugin-preferences nested-entry node. */
export interface NestedEntry<T extends { name: string; type: 'file' | 'directory' }> {
  entry: T;
  nested: NestedEntry<T>[];
}

export type TreeExpandMode = 'singleClick' | 'doubleClick';
export type ExplorerSortOrder =
  'default' | 'filesFirst' | 'type' | 'modified' | 'foldersNestsFiles';
export type IncrementalNaming = 'simple' | 'smart' | 'disabled';
export type ListKeyboardNavigation = 'simple' | 'highlight' | 'filter';

/**
 * The plugin-preferences explorer helpers the tree reads, injected by
 * the client glue (never a plugin->plugin edge): incremental naming,
 * type-ahead keyboard navigation, file nesting, sort order, compact
 * folders and the workbench option resolvers. The settings keys stay
 * exactly as the preferences plugin owns them.
 */
export interface ExplorerPreferences {
  incrementalName: (
    kind: 'file' | 'folder',
    siblings?: readonly { name?: unknown }[] | undefined,
  ) => string;
  keyboardNavMatch: (buffer: string, names: readonly string[]) => number;
  parseFileNestingPatterns: (value: unknown) => FileNestingPattern[];
  resolveIncrementalNaming: (value: unknown) => IncrementalNaming;
  resolveListKeyboardNavigation: (value: unknown) => ListKeyboardNavigation;
  resolveTreeExpandMode: (value: unknown) => TreeExpandMode;
  resolveExplorerSortOrder: (value: unknown) => ExplorerSortOrder;
  sortExplorerEntries: <T extends { name: string; type: 'file' | 'directory'; modifiedAt: string }>(
    entries: readonly T[],
    order: ExplorerSortOrder,
    locale?: string,
  ) => T[];
  compactFolderChild: <T extends { name: string; path: string; type: 'file' | 'directory' }>(
    entries: readonly T[],
  ) => T | null;
  nestFileEntries: <T extends { name: string; type: 'file' | 'directory' }>(
    entries: readonly T[],
    patterns: readonly FileNestingPattern[],
  ) => NestedEntry<T>[];
}

/**
 * The shell's half of the Explorer surfaces, registered before they
 * load (client store/register-explorer-host): session, the typed
 * files/git/music/nodes tRPC surface above plus the imperative
 * file-search client, the layout openers (panel + search editor),
 * the editor line-reveal request, the music-shell audio check +
 * playback request, the app-store slice (openFile, active file,
 * reveal request, open/recent files), plugin-preferences' explorer
 * helpers and plugin-forge's monacoLanguageForPath injected. Shell
 * components (AnimatedIcon, AppSearchInput, ChunkedRows,
 * CustomSvgIcon, FormErrorSummary, NumericInput, PanelStates, Tip,
 * TeachEmptyState, ui button/collapsible/dialog/input/label/
 * scroll-area/skeleton/toast) and shell functions (account mirror,
 * brand icons, caught-error, clipboard, confirm, context-target,
 * form errors, icon-pack/icon-theme, is-binary-file-name, omnibar,
 * panel-states batch, perf, settings, smart-defaults, toolbar,
 * use-app-search-input, vscode-format) live in @dockflow/lib and are
 * imported directly. Every member has a signed-out / local-only
 * default, so the surfaces degrade before/without registration (core
 * boots with the plugin absent); unregistered procedures and helpers
 * error typed.
 */
export interface ExplorerHost {
  useSession: () => { data: ExplorerSession | null | undefined; isPending: boolean };
  useExplorerApi: () => ExplorerApi;
  useExplorerClient: () => FileSearchClient;
  openPanel: (id: string) => void;
  openSearchEditor: (spec?: Partial<SearchEditorSpec>) => void;
  requestLineReveal: (
    path: string,
    line: number,
    match?: { query: string; options: WorkspaceSearchOptions },
  ) => void;
  isMusicAudioPath: (path: string) => boolean;
  requestMusicPlayback: (request: { trackIds: number[]; label: string }) => void;
  useOpenFile: () => (path: string, options?: { permanent?: boolean }) => void;
  useActiveFilePath: () => string | null;
  useExplorerRevealRequest: () => { path: string; nonce: number } | null;
  useOpenFiles: () => string[];
  useRecentFiles: () => string[];
  preferences: ExplorerPreferences;
  monacoLanguageForPath: (path: string) => string;
}
