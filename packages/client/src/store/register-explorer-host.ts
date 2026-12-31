import { requestLineReveal } from '@dockflow/plugin-code/functions/outline';
import type {
  ExplorerApi,
  ExplorerMutationProcedure,
  ExplorerOutputs,
  ExplorerQueryProcedure,
} from '@dockflow/plugin-explorer/components/explorer-host/explorer-host-types';
import { registerExplorerHost } from '@dockflow/plugin-explorer/components/explorer-host/register-explorer-host';
import { monacoLanguageForPath } from '@dockflow/plugin-forge/functions/github-code';
import { requestMusicPlayback } from '@dockflow/plugin-music/functions/request-music-playback';
import { compactFolderChild } from '@dockflow/plugin-preferences/functions/compact-folder-chain';
import { incrementalName } from '@dockflow/plugin-preferences/functions/incremental-name';
import { keyboardNavMatch } from '@dockflow/plugin-preferences/functions/keyboard-nav-match';
import { nestFileEntries } from '@dockflow/plugin-preferences/functions/nest-file-entries';
import { parseFileNestingPatterns } from '@dockflow/plugin-preferences/functions/parse-file-nesting-patterns';
import { resolveIncrementalNaming } from '@dockflow/plugin-preferences/functions/resolve-incremental-naming';
import { resolveListKeyboardNavigation } from '@dockflow/plugin-preferences/functions/resolve-list-keyboard-navigation';
import { resolveTreeExpandMode } from '@dockflow/plugin-preferences/functions/resolve-tree-expand-mode';
import {
  resolveExplorerSortOrder,
  sortExplorerEntries,
} from '@dockflow/plugin-preferences/functions/sort-explorer-entries';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { isMusicAudioPath } from '@/lib/is-music-audio-path';
import { openPanel, openSearchEditor, type PanelId } from '@/lib/layout';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useActiveFilePath, useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the explorer plugin's host (session,
 * typed files/git/music/nodes tRPC surface + imperative file-search
 * client, layout openers, editor line-reveal, music-shell audio
 * check + playback request, app-store slice, injected
 * plugin-preferences explorer helpers and plugin-forge
 * monacoLanguageForPath): the FileExplorer/SearchEditor panels, the
 * file tree, search view/results, node trash dialog and file/folder
 * icons live in @dockflow/plugin-explorer and import @dockflow/lib
 * directly, never the client or another plugin. Imported by the
 * panel registry loaders/prefetch and the sidebar shell surface
 * before the plugin module, so registration happens before it
 * renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey/queryFilter keep the shell's
 * cache keys. The compile-time checks assert every declared
 * procedure name against the real router's files/git/music/nodes
 * namespaces, so router drift fails typecheck here instead of at
 * runtime. Answers are the router's own shapes; the plugin declares
 * the fields it reads, so the adapters cast each procedure once.
 */
type NamesCheck<Declared, Router> = keyof Declared extends keyof Router ? true : never;
const procedureChecks: [
  NamesCheck<ExplorerOutputs['files'], RouterOutputs['files']>,
  NamesCheck<ExplorerOutputs['git'], RouterOutputs['git']>,
  NamesCheck<ExplorerOutputs['music'], RouterOutputs['music']>,
  NamesCheck<ExplorerOutputs['nodes'], RouterOutputs['nodes']>,
] = [true, true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): ExplorerQueryProcedure<I, O> {
  return procedure as ExplorerQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): ExplorerMutationProcedure<I, O> {
  return procedure as ExplorerMutationProcedure<I, O>;
}

registerExplorerHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useExplorerApi: () => {
    const trpc = useTRPC();
    return useMemo<ExplorerApi>(
      () => ({
        files: {
          list: query(trpc.files.list),
          read: query(trpc.files.read),
          search: query(trpc.files.search),
          create: mutation(trpc.files.create),
          rename: mutation(trpc.files.rename),
          delete: mutation(trpc.files.delete),
          trashRestore: mutation(trpc.files.trashRestore),
          copy: mutation(trpc.files.copy),
          upload: mutation(trpc.files.upload),
          replaceInFiles: mutation(trpc.files.replaceInFiles),
        },
        git: {
          status: query(trpc.git.status),
        },
        music: {
          library: query(trpc.music.library),
          importFromHost: mutation(trpc.music.importFromHost),
        },
        nodes: {
          trashList: query(trpc.nodes.trashList),
          restore: mutation(trpc.nodes.restore),
          purge: mutation(trpc.nodes.purge),
          purgeAll: mutation(trpc.nodes.purgeAll),
        },
      }),
      [trpc],
    );
  },
  useExplorerClient: () => useTRPCClient(),
  openPanel: (id) => openPanel(id as PanelId),
  openSearchEditor,
  requestLineReveal,
  isMusicAudioPath,
  requestMusicPlayback,
  useOpenFile: () => useAppStore((state) => state.openFile),
  useActiveFilePath,
  useExplorerRevealRequest: () => useAppStore((state) => state.explorerRevealRequest),
  useOpenFiles: () => useAppStore((state) => state.openFiles),
  useRecentFiles: () => useAppStore((state) => state.recentFiles),
  preferences: {
    incrementalName,
    keyboardNavMatch,
    parseFileNestingPatterns,
    resolveIncrementalNaming,
    resolveListKeyboardNavigation,
    resolveTreeExpandMode,
    resolveExplorerSortOrder,
    sortExplorerEntries,
    compactFolderChild,
    nestFileEntries,
  },
  monacoLanguageForPath,
});
