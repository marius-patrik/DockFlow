/**
 * Document export/upload, extracted from DocumentPanel (god-file
 * ratchet split, TODO row 28); behaviour unchanged.
 */
import { useCallback } from 'react';
import { toast } from '@/components/ui/toast';
import {
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type DocumentSource,
  downloadBytes,
  downloadText,
  EXPORT_MIME,
  isDocumentPath,
  OPEN_DOCUMENT_EVENT,
  type PandocFormat,
  type PandocInputFormat,
} from '@/lib/document';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { DocumentStyle } from '@/lib/document/styles';
import { base64ToBytes, bytesToBase64 } from '@/lib/pdf';
import type { useTRPCClient } from '@/lib/trpc';
import type { SourceMode } from './DocumentPanel';

interface UseDocumentExportOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  client: ReturnType<typeof useTRPCClient>;
  title: string;
  onOpenSource?: ((source: DocumentSource) => void) | undefined;
  compileCurrentToPdf: () => Promise<Uint8Array>;
  toTypstBody: () => Promise<string>;
  withPageSetupSource: (body: string, pageSetup: DocumentPageSetup) => Promise<string>;
  currentHtml: () => string;
  extractToDoc: () => Promise<unknown>;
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
}

export function useDocumentExport({
  t,
  client,
  title,
  onOpenSource,
  compileCurrentToPdf,
  toTypstBody,
  withPageSetupSource,
  currentHtml,
  extractToDoc,
  pandoc,
  stateRef,
}: UseDocumentExportOptions) {
  const exportAs = useCallback(
    async (format: 'pdf' | 'docx' | 'odt' | 'md' | 'tex' | 'html' | 'typ' | 'txt') => {
      const base = title.replace(/\.[^.]+$/, '') || 'document';
      try {
        if (format === 'pdf') {
          downloadBytes(
            await compileCurrentToPdf(),
            `${base}.pdf`,
            EXPORT_MIME.pdf ?? 'application/pdf',
          );
          return;
        }
        const current = stateRef.current;
        if (format === 'typ') {
          const source = await withPageSetupSource(await toTypstBody(), current.pageSetup);
          downloadText(source, `${base}.typ`);
          return;
        }
        const to: PandocFormat =
          format === 'md'
            ? 'markdown'
            : format === 'tex'
              ? 'latex'
              : format === 'txt'
                ? 'plain'
                : format;
        let from: PandocInputFormat;
        let input: string;
        if (current.mode === 'wysiwyg') {
          from = 'html';
          input = currentHtml();
        } else if (current.mode === 'pdf') {
          from = 'typst';
          input = (await client.document.typst.serialize.mutate({ doc: await extractToDoc() }))
            .source;
        } else {
          from = current.mode;
          input = current.sources[current.mode];
        }
        if (from === to) {
          downloadText(
            input,
            `${base}.${format}`,
            EXPORT_MIME[format] ?? 'application/octet-stream',
          );
          return;
        }
        const result = await pandoc(from, to, input, false, to === 'html');
        if (result.dataBase64) {
          downloadBytes(
            base64ToBytes(result.dataBase64),
            `${base}.${format}`,
            EXPORT_MIME[format] ?? 'application/octet-stream',
          );
        } else {
          downloadText(
            result.text ?? '',
            `${base}.${format}`,
            EXPORT_MIME[format] ?? 'application/octet-stream',
          );
        }
      } catch (error) {
        toast.add({
          title: t('document.exportFailed', 'Export failed'),
          description: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [
      client,
      compileCurrentToPdf,
      currentHtml,
      extractToDoc,
      pandoc,
      t,
      title,
      toTypstBody,
      withPageSetupSource,
      stateRef.current,
    ],
  );

  const uploadAndOpen = useCallback(
    async (file: File) => {
      if (!isDocumentPath(file.name)) {
        toast.add({ title: t('document.unsupportedType', 'Unsupported document type') });
        return;
      }
      const data = await file.arrayBuffer();
      try {
        const result = await client.document.upload.mutate({
          name: file.name,
          dataBase64: bytesToBase64(new Uint8Array(data)),
        });
        toast.add({ title: t('document.uploaded', 'Uploaded'), description: result.path });
        if (onOpenSource) onOpenSource({ kind: 'path', path: result.path });
        else {
          window.dispatchEvent(
            new CustomEvent(OPEN_DOCUMENT_EVENT, { detail: { path: result.path } }),
          );
        }
      } catch {
        if (onOpenSource) onOpenSource({ kind: 'file', name: file.name, data });
        else toast.add({ title: t('document.uploadFailed', 'Upload failed') });
      }
    },
    [client, onOpenSource, t],
  );

  return { exportAs, uploadAndOpen };
}
