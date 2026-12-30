/**
 * Document save/autosave, extracted from DocumentPanel (god-file
 * ratchet split, TODO row 28); behaviour unchanged. Mirror + account
 * state + workspace file write-back, debounced autosave trigger.
 */

import { nodePlainText } from '@dockflow/plugin-document/functions/document-outline';
import { bytesToBase64 } from '@dockflow/plugin-document/functions/pdf';
import type { DocumentStyleSet } from '@dockflow/plugin-document/functions/style-sets/style-set-types';
import type { DocumentStyle } from '@dockflow/plugin-document/functions/styles';
import { useCallback, useEffect, useRef } from 'react';
import { toast } from '@/components/ui/toast';
import {
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentStateData,
  type PandocFormat,
  type PandocInputFormat,
  pandocFormatForExtension,
  wirePageSetup,
} from '@/lib/document';
import { saveDocumentMirror } from '@/lib/document-mirror';
import type { TiptapNode } from '@/lib/document-types';
import type { useTRPCClient } from '@/lib/trpc';
import { recordVersion } from '@/lib/version-history/version-history-store';
import type { SaveStatus, SourceMode } from './DocumentPanel';

interface UseDocumentSaveOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  client: ReturnType<typeof useTRPCClient>;
  title: string;
  ext: string;
  sourcePath: string | null;
  fileKey: string | null;
  pdfBytes: Uint8Array | null;
  pdfDirty: boolean;
  saveStatus: SaveStatus;
  autosaveSetting: unknown;
  autosaveIntervalSeconds: number;
  docJson: unknown;
  sources: Record<SourceMode, string>;
  pageSetup: DocumentPageSetup;
  comments: DocumentComment[];
  customStyles: DocumentStyle[];
  savedStyleSets: DocumentStyleSet[];
  activeStyleSetId: string | null;
  mode: DocumentMode;
  currentDoc: () => unknown;
  currentHtml: () => string;
  pandoc: (
    from: PandocInputFormat,
    to: PandocFormat,
    input: string,
    inputBase64?: boolean,
    standalone?: boolean,
  ) => Promise<{ text?: string | null; dataBase64?: string | null }>;
  stateRef: import('react').RefObject<{
    mode: DocumentMode;
    docJson: unknown;
    sources: Record<SourceMode, string>;
    pageSetup: DocumentPageSetup;
    comments: DocumentComment[];
    customStyles: DocumentStyle[];
    savedStyleSets: DocumentStyleSet[];
    activeStyleSetId: string | null;
    title: string;
  }>;
  loadedRef: import('react').RefObject<boolean>;
  dirtyRef: import('react').RefObject<boolean>;
  setSaveStatus: import('react').Dispatch<import('react').SetStateAction<SaveStatus>>;
  setPdfDirty: import('react').Dispatch<import('react').SetStateAction<boolean>>;
}

export function useDocumentSave({
  t,
  client,
  title,
  ext,
  sourcePath,
  fileKey,
  pdfBytes,
  pdfDirty,
  saveStatus,
  autosaveSetting,
  autosaveIntervalSeconds,
  docJson,
  sources,
  pageSetup,
  comments,
  customStyles,
  savedStyleSets,
  activeStyleSetId,
  mode,
  currentDoc,
  currentHtml,
  pandoc,
  stateRef,
  loadedRef,
  dirtyRef,
  setSaveStatus,
  setPdfDirty,
}: UseDocumentSaveOptions) {
  const buildState = useCallback((): DocumentStateData => {
    const current = stateRef.current;
    return {
      mode: current.mode,
      doc: current.mode === 'wysiwyg' ? currentDoc() : current.docJson,
      source:
        current.mode === 'typst' || current.mode === 'latex' || current.mode === 'markdown'
          ? current.sources[current.mode]
          : null,
      pageSetup: current.pageSetup,
      comments: current.comments,
      styles: current.customStyles,
      styleSets: current.savedStyleSets,
      activeStyleSetId: current.activeStyleSetId,
      title: current.title,
      updatedAt: new Date().toISOString(),
    };
  }, [currentDoc, stateRef.current]);

  const writeWorkspaceFile = useCallback(async () => {
    if (!sourcePath) return;
    const current = stateRef.current;
    if (ext === 'pdf') {
      if (pdfBytes && pdfDirty) {
        await client.document.writeFile.mutate({
          path: sourcePath,
          dataBase64: bytesToBase64(pdfBytes),
        });
        setPdfDirty(false);
      }
      return;
    }
    // Convert current content back to the file's own format.
    const format = pandocFormatForExtension(ext);
    if (!format) return;
    if (current.mode === 'pdf') return; // PDF view of a text file: don't clobber.
    const modeFormat: PandocInputFormat =
      current.mode === 'wysiwyg' ? 'html' : (current.mode as PandocInputFormat);
    const input =
      current.mode === 'wysiwyg' ? currentHtml() : current.sources[current.mode as SourceMode];
    if (modeFormat === format) {
      await client.document.writeFile.mutate({ path: sourcePath, text: input });
      return;
    }
    if (format === 'plain') {
      const text = current.mode === 'wysiwyg' ? nodePlainText(currentDoc() as TiptapNode) : input;
      await client.document.writeFile.mutate({ path: sourcePath, text });
      return;
    }
    const result = await pandoc(modeFormat, format, input, false, format === 'html');
    await client.document.writeFile.mutate({
      path: sourcePath,
      ...(result.dataBase64 ? { dataBase64: result.dataBase64 } : { text: result.text ?? '' }),
    });
  }, [
    client,
    currentDoc,
    currentHtml,
    ext,
    pandoc,
    pdfBytes,
    pdfDirty,
    sourcePath,
    setPdfDirty,
    stateRef.current,
  ]);

  const save = useCallback(
    async (announce = false) => {
      if (!fileKey || !loadedRef.current) return;
      setSaveStatus('saving');
      try {
        const state = buildState();
        saveDocumentMirror(fileKey, state);
        recordVersion('document', fileKey, title, state);
        const results = await Promise.allSettled([
          client.document.state.save.mutate({
            fileKey,
            state: { ...state, doc: state.doc ?? null, pageSetup: wirePageSetup(state.pageSetup) },
          }),
          writeWorkspaceFile(),
        ]);
        const failed = results.filter((result) => result.status === 'rejected');
        dirtyRef.current = false;
        setSaveStatus(failed.length > 0 ? 'error' : 'saved');
        if (announce) {
          toast.add({
            title:
              failed.length > 0
                ? t('document.savedLocally', 'Saved locally (server unavailable)')
                : t('document.saved', 'Saved'),
            description: sourcePath ?? title,
          });
        }
      } catch {
        setSaveStatus('error');
      }
    },
    [
      buildState,
      client,
      fileKey,
      sourcePath,
      t,
      title,
      writeWorkspaceFile,
      loadedRef.current,
      dirtyRef,
      setSaveStatus,
    ],
  );
  const saveRef = useRef(save);
  saveRef.current = save;

  const markDirty = useCallback(() => {
    if (!loadedRef.current) return;
    dirtyRef.current = true;
    setSaveStatus('unsaved');
  }, [setSaveStatus, loadedRef.current, dirtyRef]);

  useEffect(() => {
    void [
      docJson,
      sources,
      pageSetup,
      comments,
      customStyles,
      savedStyleSets,
      activeStyleSetId,
      mode,
    ]; // trigger only: content deps are the autosave trigger
    if (!loadedRef.current || autosaveSetting === false) return;
    if (saveStatus !== 'unsaved') return;
    const timer = setTimeout(() => void saveRef.current(false), autosaveIntervalSeconds * 1000);
    return () => clearTimeout(timer);
  }, [
    saveStatus,
    docJson,
    sources,
    pageSetup,
    comments,
    customStyles,
    savedStyleSets,
    activeStyleSetId,
    mode,
    autosaveSetting,
    autosaveIntervalSeconds,
    loadedRef.current,
  ]);

  return { save, saveRef, markDirty };
}
