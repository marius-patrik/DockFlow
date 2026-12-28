/**
 * File-tree mutations: create/rename/delete/copy/upload, music import, clipboard + OS paste. Split from FileTree.tsx.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { blobToDataUrl, getFileClipboard, setFileClipboard } from '@/lib/clipboard';
import { openPanel } from '@/lib/layout';
import { requestMusicPlayback } from '@/lib/music-shell';
import { useTRPC } from '@/lib/trpc';
import { type DialogState, type FileEntry, joinPath } from './FileTreeShared';

export function useFileTreeMutations(deps: {
  setDialog: (dialog: DialogState) => void;
  openFile: (path: string) => void;
}) {
  const { setDialog, openFile } = deps;
  const { t } = useTranslation();
  const trpc = useTRPC();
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

  const copyFile = useMutation(trpc.files.copy.mutationOptions({ onError: onMutationError }));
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
        openPanel('music');
        requestMusicPlayback({ trackIds: result.trackIds, label: entry.name });
      }
    } catch (error) {
      toast.add({
        type: 'error',
        title: t('music.shellImportFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };
  const uploadFile = useMutation(trpc.files.upload.mutationOptions({ onError: onMutationError }));

  /** Paste internal file clipboard into a directory (unique-ified names). */
  const pasteFilesInto = async (targetDir: string) => {
    const clipboard = getFileClipboard();
    if (!clipboard) return;
    for (const source of clipboard.paths) {
      const name = source.split('/').pop() ?? source;
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let destination = joinPath(targetDir, name);
      if (destination === source) destination = joinPath(targetDir, `${stem} copy${ext}`);
      try {
        if (clipboard.mode === 'cut') {
          await rename.mutateAsync({ from: source, to: destination });
        } else {
          await copyFile.mutateAsync({ from: source, to: destination });
        }
      } catch {
        // Conflict etc. already toasted; try a numbered copy name once.
        try {
          const retry = joinPath(targetDir, `${stem} copy${ext}`);
          if (clipboard.mode === 'cut') {
            await rename.mutateAsync({ from: source, to: retry });
          } else {
            await copyFile.mutateAsync({ from: source, to: retry });
          }
        } catch {
          // Give up on this entry.
        }
      }
    }
    if (clipboard.mode === 'cut') setFileClipboard(null);
    await invalidate();
  };

  /** Paste OS files/images into the project root (or selected folder). */
  const pasteOsFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        toast.add({ title: `${file.name} is too large`, description: 'Paste is capped at 10 MB.' });
        continue;
      }
      const dataUrl = await blobToDataUrl(file).catch(() => null);
      if (!dataUrl) continue;
      const name = file.name || `pasted-${Date.now()}.png`;
      try {
        await uploadFile.mutateAsync({
          path: name,
          dataBase64: dataUrl.split(',')[1] ?? '',
        });
        toast.add({ title: `Pasted ${name}` });
      } catch {
        // Already toasted.
      }
    }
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
