import type { PageSetup, PdfFormField, RedactRect } from '@dockflow/lib/document-types';
import type Editor from '@monaco-editor/react';
import type { ComponentType } from 'react';
import type { DocumentChart } from '../../functions/chart';
import type {
  DocumentCommandAction,
  DocumentStateData,
  PandocFormat,
  PandocInputFormat,
} from '../../functions/document';
import type { DocumentDrawing } from '../../functions/draw';
import type { PdfAnnotation, PdfRect } from '../../functions/pdf';
import type { ProofingResult } from '../../functions/proofing';
import type { DocumentStyle } from '../../functions/styles';

/** Signed-in user the PDF viewer gate needs. */
export interface DocumentSession {
  user: { id: string; name?: string | null; email?: string | null };
}

export interface PdfBytesResult {
  dataBase64: string;
}

/**
 * Server PDF API the viewer and tools sync through. The client
 * registers the tRPC-backed implementation; the plugin never imports
 * the client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface PdfApi {
  readFile: (input: { path: string }) => Promise<PdfBytesResult>;
  upload: (input: { name: string; dataBase64: string }) => Promise<{ path: string }>;
  annotationsList: (input: { fileKey: string }) => Promise<PdfAnnotation[]>;
  annotationsCreate: (input: {
    fileKey: string;
    page: number;
    type: 'highlight' | 'note';
    rects: PdfRect[];
    rotation: 0 | 90 | 180 | 270;
    color: string;
    text: string;
  }) => Promise<PdfAnnotation>;
  annotationsDelete: (input: { id: number }) => Promise<unknown>;
  annotationsUpdate: (input: { id: number; text: string }) => Promise<unknown>;
  toolsInspect: (input: {
    dataBase64: string;
  }) => Promise<{ pageCount: number; fields: PdfFormField[] }>;
  toolsReorder: (input: { dataBase64: string; order: number[] }) => Promise<PdfBytesResult>;
  toolsRedactCover: (input: { dataBase64: string; rects: RedactRect[] }) => Promise<PdfBytesResult>;
  toolsRedactRasterized: (input: {
    dataBase64: string;
    replacements: { page: number; pngBase64: string; width: number; height: number }[];
  }) => Promise<PdfBytesResult>;
  toolsRotate: (input: {
    dataBase64: string;
    page: number;
    deltaDegrees: number;
  }) => Promise<PdfBytesResult>;
  toolsSplit: (input: { dataBase64: string; range: string }) => Promise<PdfBytesResult>;
  toolsMerge: (input: { partsBase64: string[] }) => Promise<PdfBytesResult>;
  toolsFillForm: (input: {
    dataBase64: string;
    values: Record<string, string>;
    flatten: boolean;
  }) => Promise<PdfBytesResult>;
}

/** One imperative document query procedure (tRPC client shape). */
export interface DocumentQueryProcedure<Input, Output> {
  query: (...args: Input extends void ? [] : [input: Input]) => Promise<Output>;
}

/** One imperative document mutation procedure (tRPC client shape). */
export interface DocumentMutationProcedure<Input, Output> {
  mutate: (input: Input) => Promise<Output>;
}

/** document.state.save payload: panel state with the wire page setup. */
export type DocumentStateSaveInput = {
  fileKey: string;
  state: Omit<DocumentStateData, 'doc' | 'pageSetup'> & {
    doc: unknown;
    pageSetup: PageSetup;
  };
};

/**
 * Server document API the panel syncs through, imperative tRPC client
 * shape preserved so call sites keep `.query()` / `.mutate()`: every
 * procedure the Document components/panel call (16 procedures:
 * 3 queries, 13 mutations), named as in the document router. The
 * client registers the real tRPC client procedures; the plugin never
 * imports the client, the auth client or the router type
 * (multipackage dependency direction). Together with the 14 PDF
 * procedures above the host carries 30 counted procedures, names
 * asserted against the real router at registration.
 */
export interface DocumentApi {
  document: {
    state: {
      get: DocumentQueryProcedure<{ fileKey: string }, DocumentStateData | null>;
      save: DocumentMutationProcedure<DocumentStateSaveInput, unknown>;
    };
    tools: DocumentQueryProcedure<void, { pandoc: string | null; typst: string | null }>;
    readFile: DocumentQueryProcedure<
      { path: string },
      { text: string | null; dataBase64: string | null }
    >;
    writeFile: DocumentMutationProcedure<
      { path: string; text?: string | undefined; dataBase64?: string | undefined },
      unknown
    >;
    upload: DocumentMutationProcedure<{ name: string; dataBase64: string }, { path: string }>;
    convert: DocumentMutationProcedure<
      {
        from: PandocInputFormat;
        to: PandocFormat;
        input: string;
        inputBase64: boolean;
        standalone: boolean;
      },
      {
        unavailable: string | null;
        text: string | null;
        dataBase64: string | null;
      }
    >;
    compileTypst: DocumentMutationProcedure<
      { source: string },
      { unavailable: string | null; dataBase64: string | null }
    >;
    pdf: {
      extractText: DocumentMutationProcedure<{ dataBase64: string }, { doc: unknown }>;
    };
    typst: {
      serialize: DocumentMutationProcedure<
        { doc: unknown; styles?: DocumentStyle[] | undefined },
        { source: string; unsupported: string[] }
      >;
      applyPreamble: DocumentMutationProcedure<
        { body: string; pageSetup: PageSetup },
        { source: string }
      >;
      parse: DocumentMutationProcedure<
        { source: string },
        { doc: unknown; unsupported: string[]; styles?: DocumentStyle[] | undefined }
      >;
    };
    insert: {
      picturePrepare: DocumentMutationProcedure<
        {
          name: string;
          base64: string;
          compress?: { widthCm: number | null; ppi: number } | undefined;
        },
        { dataUrl: string; width: number; height: number }
      >;
      chartRefreshLink: DocumentMutationProcedure<{ chart: DocumentChart }, { chart: unknown }>;
    };
    proofing: {
      analyze: DocumentMutationProcedure<{ paragraphs: string[] }, ProofingResult>;
    };
    draw: {
      recognize: DocumentMutationProcedure<
        {
          drawing: DocumentDrawing;
          mode: 'text' | 'math';
          strokeIds?: string[] | undefined;
        },
        { text: string }
      >;
    };
  };
}

/** Monaco editor instance the source editor's onMount receives. */
export type DocumentMonacoEditor = Parameters<
  NonNullable<React.ComponentProps<typeof Editor>['onMount']>
>[0];

/** Monaco options the shell settings resolve for the source editor. */
export type DocumentMonacoOptions = NonNullable<React.ComponentProps<typeof Editor>['options']>;

/**
 * Monaco surface the source editor needs (languages registry for the
 * typst/latex tokenisers, theme/options hooks, clipboard provider):
 * the shell owns the monaco instance and its settings/theme wiring,
 * so it reaches the plugin through the host. Structural shape; the
 * client glue registers the real monaco module.
 */
export interface DocumentMonaco {
  languages: {
    getLanguages: () => { id: string }[];
    register: (language: { id: string; extensions: string[] }) => void;
    setMonarchTokensProvider: (
      languageId: string,
      language: { tokenizer: { root: [RegExp, string][] } },
    ) => void;
  };
}

/**
 * The client shell's half of the document/PDF surfaces, registered by
 * the client before the Document panel loads
 * (store/register-document-host): session, server document + PDF
 * APIs, the document command dispatch the PDF search keybinding
 * falls back to, the active panel id command dispatch targets, the
 * Monaco surface and the code-mode editor loader (the Code surface
 * is another plugin's; cooperation is through the host, never a
 * plugin-to-plugin import). Shell components and functions
 * (account mirror, caught-error, settings, toolbar, omnibar,
 * keybindings, form errors, ui primitives) live in @dockflow/lib
 * and are imported directly. Every member has a
 * signed-out/local-only default, so the surfaces degrade
 * before/without registration (core boots with the plugin absent).
 */
export interface DocumentHost {
  useSession: () => { data: DocumentSession | null | undefined; isPending: boolean };
  usePdfApi: () => PdfApi;
  useDocumentApi: () => DocumentApi;
  runDocumentCommand: (action: DocumentCommandAction) => boolean;
  useActivePanelId: () => string | null;
  getActivePanelId: () => string | null;
  monaco: DocumentMonaco;
  useMonacoTheme: () => string;
  useMonacoOptions: () => DocumentMonacoOptions;
  registerMonacoClipboard: (editor: DocumentMonacoEditor) => () => void;
  loadUntitledCodeEditor: () => Promise<{
    default: ComponentType<{ panelId: string }>;
  }>;
}
