import { base64ToBytes } from '@dockflow/lib/base64-to-bytes';
import { bytesToBase64 } from '@dockflow/lib/bytes-to-base64';
/** Extracted from DocumentPanel (ratchet split); behaviour unchanged. */

import { toast } from '@dockflow/lib/components/ui/toast';

import { useCallback } from 'react';
import { base64ToBytes } from '@/lib/base64-to-bytes';
import { bytesToBase64 } from '@/lib/bytes-to-base64';
import {
  type DocumentComment,
  type DocumentMode,
  type DocumentPageSetup,
  type PandocFormat,
  type PandocInputFormat,
  wirePageSetup,
} from '../functions/document';
import { applyPageSetupToTypstSource } from '../functions/page-setup';
import type { PdfSource } from '../functions/pdf';
import type { DocumentStyleSet } from '../functions/style-sets/style-set-types';
import { type DocumentStyle, normalizeCustomStyles } from '../functions/styles';
import type { SaveStatus, SourceMode } from './DocumentPanel';
import type { WysiwygApi } from './document/WysiwygEditor';
import type { DocumentApi } from './document-host/document-host-types';

interface UseDocumentConversionOptions {
  t: import('i18next').TFunction<'translation', undefined>;
  client: DocumentApi;
  title: string;
  setMode: import('react').Dispatch<import('react').SetStateAction<DocumentMode>>;
  setDocJson: import('react').Dispatch<import('react').SetStateAction<unknown>>;
  setSources: import('react').Dispatch<import('react').SetStateAction<Record<SourceMode, string>>>;
  setCustomStyles: import('react').Dispatch<import('react').SetStateAction<DocumentStyle[]>>;
  pdfBytes: Uint8Array | null;
  setPdfOverride: import('react').Dispatch<import('react').SetStateAction<PdfSource | null>>;
  setPdfVersion: import('react').Dispatch<import('react').SetStateAction<number>>;
  setPdfDirty: import('react').Dispatch<import('react').SetStateAction<boolean>>;
  converting: boolean;
  wysiwygRef: import('react').RefObject<WysiwygApi | null>;
  htmlRef: import('react').RefObject<string>;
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
  setSaveStatus: import('react').Dispatch<import('react').SetStateAction<SaveStatus>>;
  setEditorSeed: import('react').Dispatch<import('react').SetStateAction<unknown>>;
  setEditorKey: import('react').Dispatch<import('react').SetStateAction<number>>;
  dirtyRef: import('react').RefObject<boolean>;
  setConverting: import('react').Dispatch<import('react').SetStateAction<boolean>>;
}

export function useDocumentConversion({
  t,
  client,
  title,
  setMode,
  setDocJson,
  setSources,
  setCustomStyles,
  pdfBytes,
  setPdfOverride,
  setPdfVersion,
  setPdfDirty,
  converting,
  wysiwygRef,
  htmlRef,
  stateRef,
  setSaveStatus,
  setEditorSeed,
  setEditorKey,
  dirtyRef,
  setConverting,
}: UseDocumentConversionOptions) {
  const pandoc = useCallback(
    async (
      from: PandocInputFormat,
      to: PandocFormat,
      input: string,
      inputBase64 = false,
      standalone = false,
    ) => {
      const result = await client.document.convert.mutate({
        from,
        to,
        input,
        inputBase64,
        standalone,
      });
      // Missing converter arrives as typed unavailable (no 412 in
      // the console); surface it through the callers' existing
      // error path (toast / load failure) exactly once per attempt.
      if (result.unavailable) throw new Error(result.unavailable);
      return result;
    },
    [client],
  );

  const currentHtml = useCallback((): string => {
    return wysiwygRef.current?.editor.getHTML() ?? htmlRef.current;
  }, [htmlRef, wysiwygRef]);

  const currentDoc = useCallback((): unknown => {
    return wysiwygRef.current?.editor.getJSON() ?? stateRef.current.docJson;
  }, [stateRef, wysiwygRef]);

  const extractToDoc = useCallback(async (): Promise<unknown> => {
    if (!pdfBytes) throw new Error(t('document.pdfNotLoaded', 'PDF is not loaded yet'));
    const result = await client.document.pdf.extractText.mutate({
      dataBase64: bytesToBase64(pdfBytes),
    });
    return result.doc;
  }, [client, pdfBytes, t]);

  /** Typst body (no preamble) for the current content, any mode. */
  const toTypstBody = useCallback(async (): Promise<string> => {
    const current = stateRef.current;
    switch (current.mode) {
      case 'typst':
        return current.sources.typst;
      case 'wysiwyg': {
        const { source: body, unsupported } = await client.document.typst.serialize.mutate({
          doc: currentDoc(),
          styles: current.customStyles,
        });
        if (unsupported.length > 0) {
          toast.add({
            title: t('document.conversionLossy', 'Some content could not convert to Typst'),
            description: unsupported.join(', '),
          });
        }
        return body;
      }
      case 'markdown':
      case 'latex': {
        const result = await pandoc(current.mode, 'typst', current.sources[current.mode]);
        return result.text ?? '';
      }
      case 'pdf': {
        const doc = await extractToDoc();
        return (await client.document.typst.serialize.mutate({ doc, styles: current.customStyles }))
          .source;
      }
    }
  }, [client, currentDoc, extractToDoc, pandoc, stateRef, t]);

  /**
   * Typst source with the page-setup preamble applied. The server
   * preamble takes the contract page setup; the full paper size and
   * per-side margins are then written into its `#set page(…)` clause.
   * A body carrying its own `#set page(…)` is left untouched.
   */
  const withPageSetupSource = useCallback(
    async (body: string, setup: DocumentPageSetup): Promise<string> => {
      if (/^\s*#set page\(/m.test(body)) return body;
      const { source } = await client.document.typst.applyPreamble.mutate({
        body,
        pageSetup: wirePageSetup(setup),
      });
      return applyPageSetupToTypstSource(source, setup);
    },
    [client],
  );

  const compileCurrentToPdf = useCallback(async (): Promise<Uint8Array> => {
    const current = stateRef.current;
    if (current.mode === 'pdf' && pdfBytes) return pdfBytes;
    const body = await toTypstBody();
    const result = await client.document.compileTypst.mutate({
      source: await withPageSetupSource(body, current.pageSetup),
    });
    if (result.unavailable || !result.dataBase64) {
      throw new Error(result.unavailable ?? 'Typst compilation unavailable');
    }
    return base64ToBytes(result.dataBase64);
  }, [client, pdfBytes, toTypstBody, withPageSetupSource, stateRef]);

  const seedEditor = useCallback(
    (seed: unknown) => {
      setEditorSeed(seed);
      setEditorKey((key) => key + 1);
      if (typeof seed === 'object' && seed !== null) setDocJson(seed);
    },
    [setDocJson, setEditorKey, setEditorSeed],
  );

  const switchMode = useCallback(
    async (next: DocumentMode) => {
      const current = stateRef.current;
      if (next === current.mode || converting) return;
      setConverting(true);
      try {
        if (next === 'wysiwyg') {
          if (current.mode === 'typst') {
            const { doc, unsupported, styles } = await client.document.typst.parse.mutate({
              source: current.sources.typst,
            });
            if (styles?.length) setCustomStyles(normalizeCustomStyles(styles));
            if (unsupported.length > 0) {
              toast.add({
                title: t('document.conversionLossy', 'Some Typst could not convert to the editor'),
                description: unsupported.join(', '),
              });
            }
            seedEditor(doc);
          } else if (current.mode === 'markdown' || current.mode === 'latex') {
            const result = await pandoc(current.mode, 'html', current.sources[current.mode]);
            seedEditor(result.text ?? '');
          } else if (current.mode === 'pdf') {
            seedEditor(await extractToDoc());
            toast.add({
              title: t('document.extracted', 'Text extracted to editor'),
              description: t(
                'document.extractedHint',
                'Layout is approximated; check headings and tables.',
              ),
            });
          }
        } else if (next === 'pdf') {
          const bytes = await compileCurrentToPdf();
          setPdfOverride({
            kind: 'file',
            name: title.toLowerCase().endsWith('.pdf') ? title : `${title}.pdf`,
            data: bytes.buffer.slice(
              bytes.byteOffset,
              bytes.byteOffset + bytes.byteLength,
            ) as ArrayBuffer,
          });
          setPdfVersion((version) => version + 1);
          setPdfDirty(false);
        } else {
          // Source modes.
          let text: string;
          if (current.mode === next) {
            text = current.sources[next];
          } else if (next === 'typst') {
            text = await toTypstBody();
          } else if (current.mode === 'wysiwyg') {
            const result = await pandoc('html', next, currentHtml());
            text = result.text ?? '';
          } else if (current.mode === 'pdf') {
            const doc = await extractToDoc();
            const typst = (
              await client.document.typst.serialize.mutate({ doc, styles: current.customStyles })
            ).source;
            const result = await pandoc('typst', next, typst);
            text = result.text ?? '';
          } else {
            const result = await pandoc(
              current.mode,
              next,
              current.sources[current.mode as SourceMode],
            );
            text = result.text ?? '';
          }
          setSources((previous) => ({ ...previous, [next]: text }));
        }
        setMode(next);
        dirtyRef.current = true;
        setSaveStatus('unsaved');
      } catch (error) {
        toast.add({
          title: t('document.convertFailed', 'Conversion failed'),
          description: error instanceof Error ? error.message : String(error),
        });
      } finally {
        setConverting(false);
      }
    },
    [
      client,
      compileCurrentToPdf,
      converting,
      currentHtml,
      extractToDoc,
      pandoc,
      seedEditor,
      t,
      title,
      toTypstBody,
      setConverting,
      setPdfVersion,
      setSaveStatus,
      stateRef,
      setPdfOverride,
      setCustomStyles,
      setSources,
      setPdfDirty,
      setMode,
      dirtyRef,
    ],
  );
  return {
    pandoc,
    currentHtml,
    currentDoc,
    toTypstBody,
    extractToDoc,
    withPageSetupSource,
    compileCurrentToPdf,
    seedEditor,
    switchMode,
  };
}
