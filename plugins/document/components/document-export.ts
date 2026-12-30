/**
 * Document export/upload, extracted from DocumentPanel (god-file
 * ratchet split, TODO row 28); behaviour unchanged.
 */

import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { useSetting } from '@dockflow/lib/settings';
import { base64ToBytes } from '@dockflow/plugin-keychain/functions/keychain-crypto/base64-to-bytes';
import { bytesToBase64 } from '@dockflow/plugin-keychain/functions/keychain-crypto/bytes-to-base64';
import { useCallback } from 'react';
import { checkCompatibility } from '../functions/check-compatibility';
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
} from '../functions/document';
import type { FidelityFeature } from '../functions/file-formats';
import { scanDocumentFeatures } from '../functions/scan-document-features';
import type { DocumentStyleSet } from '../functions/style-sets/style-set-types';
import type { DocumentStyle } from '../functions/styles';
import type { SourceMode } from './DocumentPanel';
import type { DocumentApi } from './document-host/document-host-types';

interface UseDocumentExportOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  client: DocumentApi;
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
  const warnLossyValue = useSetting('document.warnLossyExport');
  const warnLossyExport = warnLossyValue !== false;
  const exportAs = useCallback(
    async (format: 'pdf' | 'docx' | 'odt' | 'md' | 'tex' | 'html' | 'typ' | 'txt') => {
      const base = title.replace(/\.[^.]+$/, '') || 'document';
      // Fidelity warning before a lossy export (UX Document P0): the
      // compatibility checker runs over the features actually present,
      // and nothing is written until the user accepts the loss.
      if (warnLossyExport) {
        const current = stateRef.current;
        const features = new Set<FidelityFeature>(scanDocumentFeatures(current.docJson));
        if (current.comments.length > 0) features.add('comments');
        if (current.customStyles.length > 0) features.add('styles');
        const report = checkCompatibility(format, [...features]);
        if (report.issues.length > 0) {
          const accepted = await requestConfirm({
            title: t('document.exportFidelityTitle', {
              format: format.toUpperCase(),
              defaultValue: 'Export to {{format}} will change some content',
            }),
            description: `${t('document.exportFidelityScore', {
              score: report.fidelityScore,
              defaultValue: 'Fidelity {{score}}%.',
            })} ${report.issues
              .map(
                (issue) =>
                  `${t(`document.formatsFeature.${issue.feature}`, issue.feature)} — ${t(
                    `document.formatsOutcome.${issue.outcome}`,
                    issue.outcome,
                  )}`,
              )
              .join('; ')}`,
            actionLabel: t('document.exportAnyway', 'Export anyway'),
            cancelLabel: t('document.cancel', 'Cancel'),
          });
          if (!accepted) return;
        }
      }
      const progressId = toast.add({
        type: 'loading',
        title: t('document.exporting', {
          format: format.toUpperCase(),
          defaultValue: 'Exporting {{format}}…',
        }),
        description: t('document.exportConverting', 'Converting on the server…'),
      });
      try {
        if (format === 'pdf') {
          downloadBytes(
            await compileCurrentToPdf(),
            `${base}.pdf`,
            EXPORT_MIME.pdf ?? 'application/pdf',
          );
          toast.update(progressId, {
            type: 'success',
            title: t('document.exported', {
              file: `${base}.pdf`,
              defaultValue: 'Exported {{file}}',
            }),
          });
          return;
        }
        const current = stateRef.current;
        if (format === 'typ') {
          const source = await withPageSetupSource(await toTypstBody(), current.pageSetup);
          downloadText(source, `${base}.typ`);
          toast.update(progressId, {
            type: 'success',
            title: t('document.exported', {
              file: `${base}.typ`,
              defaultValue: 'Exported {{file}}',
            }),
          });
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
          toast.update(progressId, {
            type: 'success',
            title: t('document.exported', {
              file: `${base}.${format}`,
              defaultValue: 'Exported {{file}}',
            }),
          });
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
        toast.update(progressId, {
          type: 'success',
          title: t('document.exported', {
            file: `${base}.${format}`,
            defaultValue: 'Exported {{file}}',
          }),
        });
      } catch (error) {
        toast.update(progressId, {
          type: 'error',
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
      warnLossyExport,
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
