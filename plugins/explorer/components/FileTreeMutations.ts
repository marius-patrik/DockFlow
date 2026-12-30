/**
 * File-tree mutations: create/rename/delete/copy/upload, music import, clipboard + OS paste. Split from FileTree.tsx.
 */

import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { blobToDataUrl, getFileClipboard, setFileClipboard } from '@dockflow/lib/clipboard';
import { toast } from '@dockflow/lib/components/ui/toast';
import { reportBatchOutcome } from '@dockflow/lib/panel-states/report-batch-outcome';
import { runBatch } from '@dockflow/lib/panel-states/run-batch';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { getExplorerHost } from './explorer-host/get-explorer-host';
import { type DialogState, type FileEntry, joinPath } from './FileTreeShared';

export function useFileTreeMutations(deps: {
  setDialog: (dialog: DialogState) => void;
  openFile: (path: string) => void;
}) {
  const { setDialog, openFile } = deps;
  const { t } = useTranslation();
  const trpc = getExplorerHost().useExplorerApi();
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries(trpc.files.list.queryFilter());
    await queryClient.invalidateQueries(trpc.git.status.queryFilter());
  };
  const onMutationError = (error: { message: string }) =>
    toast.add({ title: 'File operation failed', description: error.message });

  const create = useMutation(
    trpc.files.create.mutationOptions({
      onSuccess: async (_data, variables) => {
        setDialog(null);
        await invalidate();
        if (variables.type === 'file') openFile(variables.path);
      },
      onError: onMutationError,
    }),
  );
  // Rename-undo replays rename backwards; suppress its own toast.
  const suppressRenameToast = useRef<string | null>(null);
  const restoreTrash = useMutation(
    trpc.files.trashRestore.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ type: 'success', title: t('dataLoss.restored'), description: data.path });
        await invalidate();
      },
      onError: onMutationError,
    }),
  );
  const rename = useMutation(
    trpc.files.rename.mutationOptions({
      onSuccess: async (_data, variables) => {
        setDialog(null);
        await invalidate();
        const pair = `${variables.from}->${variables.to}`;
        if (suppressRenameToast.current === pair) {
          suppressRenameToast.current = null;
          return;
        }
        toast.add({
          title: t('dataLoss.renamed'),
          description: `${variables.from} → ${variables.to}`,
          actionProps: {
            children: t('dataLoss.undo'),
            onClick: () => {
              suppressRenameToast.current = `${variables.to}->${variables.from}`;
              rename.mutate({ from: variables.to, to: variables.from });
            },
          },
        });
      },
      onError: onMutationError,
    }),
  );
  const remove = useMutation(
    trpc.files.delete.mutationOptions({
      onSuccess: async (data, variables) => {
        setDialog(null);
        await invalidate();
        if (!data.trashId) return;
        const trashId = data.trashId;
        toast.add({
          title: t('dataLoss.movedToTrash'),
          description: t('dataLoss.trashKept', { path: variables.path }),
          actionProps: {
            children: t('dataLoss.undo'),
            onClick: () => restoreTrash.mutate({ id: trashId }),
          },
        });
      },
      onError: onMutationError,
    }),
  );

  // Paste mutations report through the batch outcome (per-item +
  // retry-failed), so they carry no per-mutation error toast.
  const copyFile = useMutation(trpc.files.copy.mutationOptions());
  const moveFile = useMutation(trpc.files.rename.mutationOptions());
  // Slice 22: Explorer open-with / send-to Music. importFromHost is
  // host-access gated server-side; playback requests queue until the
  // Music panel mounts.
  const importMusic = useMutation(trpc.music.importFromHost.mutationOptions());
  const sendToMusic = async (entry: FileEntry, play: boolean) => {
    try {
      const result = await importMusic.mutateAsync({ path: entry.path });
      await queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() });
      toast.add({ type: 'success', title: t('music.shellAddedToLibrary') });
      if (play) {
        getExplorerHost().openPanel('music');
        getExplorerHost().requestMusicPlayback({ trackIds: result.trackIds, label: entry.name });
      }
    } catch (error) {
      toast.add({
        type: 'error',
        title: t('music.shellImportFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };
  const uploadFile = useMutation(trpc.files.upload.mutationOptions());

  /** Paste internal file clipboard into a directory (unique-ified names). */
  const pasteFilesInto = async (
    targetDir: string,
    onlyPaths?: readonly string[],
  ): Promise<void> => {
    const clipboard = getFileClipboard();
    if (!clipboard && !onlyPaths) return;
    const mode = clipboard?.mode ?? 'copy';
    const sources = onlyPaths ?? clipboard?.paths ?? [];
    const results = await runBatch(sources, async (source) => {
      const name = source.split('/').pop() ?? source;
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let destination = joinPath(targetDir, name);
      if (destination === source) destination = joinPath(targetDir, `${stem} copy${ext}`);
      try {
        if (mode === 'cut') {
          await moveFile.mutateAsync({ from: source, to: destination });
        } else {
          await copyFile.mutateAsync({ from: source, to: destination });
        }
      } catch {
        // Name conflict: try a numbered copy name once, then report.
        const retry = joinPath(targetDir, `${stem} copy${ext}`);
        if (mode === 'cut') {
          await moveFile.mutateAsync({ from: source, to: retry });
        } else {
          await copyFile.mutateAsync({ from: source, to: retry });
        }
      }
    });
    reportBatchOutcome({
      results,
      labelOf: (source) => source.split('/').pop() ?? source,
      successTitle: (count) =>
        t(mode === 'cut' ? 'panelStates.movedFiles' : 'panelStates.copiedFiles', { count }),
      partialTitle: (succeeded, failed) =>
        t(mode === 'cut' ? 'panelStates.movePartial' : 'panelStates.copyPartial', {
          succeeded,
          failed,
          total: succeeded + failed,
        }),
      retryFailedLabel: t('panelStates.retryFailed'),
      onRetryFailed: (failed) => void pasteFilesInto(targetDir, failed),
    });
    if (mode === 'cut' && results.every((r) => r.ok)) setFileClipboard(null);
    await invalidate();
  };

  /** Paste OS files/images into the project root (or selected folder). */
  const pasteOsFiles = async (files: File[]): Promise<void> => {
    const results = await runBatch(files, async (file) => {
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('Paste is capped at 10 MB.');
      }
      const dataUrl = await blobToDataUrl(file).catch((error) => {
        reportCaughtError('read pasted file', error);
        return null;
      });
      if (!dataUrl) throw new Error('Could not read the pasted file.');
      const name = file.name || `pasted-${Date.now()}.png`;
      await uploadFile.mutateAsync({
        path: name,
        dataBase64: dataUrl.split(',')[1] ?? '',
      });
    });
    reportBatchOutcome({
      results,
      labelOf: (file) => file.name,
      successTitle: (count) => t('panelStates.pastedFiles', { count }),
      partialTitle: (succeeded, failed) =>
        t('panelStates.pastePartial', { succeeded, failed, total: succeeded + failed }),
      retryFailedLabel: t('panelStates.retryFailed'),
      onRetryFailed: (failed) => void pasteOsFiles(failed),
    });
    await invalidate();
  };

  return {
    invalidate,
    create,
    rename,
    remove,
    importMusic,
    sendToMusic,
    pasteFilesInto,
    pasteOsFiles,
  };
}
