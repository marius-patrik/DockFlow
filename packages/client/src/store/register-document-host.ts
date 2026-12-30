import type {
  DocumentApi,
  DocumentMonaco,
  DocumentMutationProcedure,
  DocumentQueryProcedure,
} from '@dockflow/plugin-document/components/document-host/document-host-types';
import { registerDocumentHost } from '@dockflow/plugin-document/components/document-host/register-document-host';
import {
  type PandocFormat,
  type PandocInputFormat,
  runDocumentCommand,
} from '@dockflow/plugin-document/functions/document';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { runDocumentCommand } from '@/lib/document';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { useTRPCClient } from '@/lib/trpc';
import { monaco, registerMonacoClipboard, useMonacoOptions, useMonacoTheme } from '@/lib/monaco';
import { type RouterInputs, type RouterOutputs, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from './app-store';
import './register-shell-host';

/**
 * Register the client shell as the Document plugin's host (session,
 * tRPC document + PDF APIs, document command dispatch, active panel,
 * Monaco surface, code-mode editor loader): the Document panel,
 * components and PDF viewer/tools live in @dockflow/plugin-document
 * and import @dockflow/lib directly, never the client. Imported by
 * the panel registry loaders (and prefetch) before the Document
 * panel module, so registration happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC client
 * procedures, so imperative calls keep the shell's behaviour. The
 * compile-time checks assert every declared procedure name (16
 * document + 14 PDF = 30) and the pandoc format unions against the
 * real router, so router drift fails typecheck here instead of at
 * runtime. Answers are the engines' own shapes; the plugin declares
 * the fields it reads, so the adapters cast each procedure once.
 */
type DeclaredDocument = DocumentApi['document'];
type RouterDocument = RouterOutputs['document'];

// Every declared procedure exists on the router, namespace by namespace.
type NamesCheck<DeclaredNs, RouterNs> = keyof DeclaredNs extends keyof RouterNs ? true : never;
const procedureChecks: [
  NamesCheck<DeclaredDocument, RouterDocument>,
  NamesCheck<DeclaredDocument['state'], RouterDocument['state']>,
  NamesCheck<DeclaredDocument['typst'], RouterDocument['typst']>,
  NamesCheck<DeclaredDocument['insert'], RouterDocument['insert']>,
  NamesCheck<DeclaredDocument['proofing'], RouterDocument['proofing']>,
  NamesCheck<DeclaredDocument['draw'], RouterDocument['draw']>,
  NamesCheck<
    {
      extractText: unknown;
      inspect: unknown;
      reorder: unknown;
      redactCover: unknown;
      redactRasterized: unknown;
      rotate: unknown;
      split: unknown;
      merge: unknown;
      fillForm: unknown;
    },
    RouterDocument['pdf']
  >,
  NamesCheck<{ readFile: unknown; upload: unknown; annotations: unknown }, RouterOutputs['pdf']>,
  NamesCheck<
    { list: unknown; create: unknown; delete: unknown; update: unknown },
    RouterOutputs['pdf']['annotations']
  >,
  // Pandoc format unions match the convert contract exactly.
  PandocInputFormat extends RouterInputs['document']['convert']['from'] ? true : never,
  RouterInputs['document']['convert']['from'] extends PandocInputFormat ? true : never,
  PandocFormat extends RouterInputs['document']['convert']['to'] ? true : never,
  RouterInputs['document']['convert']['to'] extends PandocFormat ? true : never,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): DocumentQueryProcedure<I, O> {
  return procedure as DocumentQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): DocumentMutationProcedure<I, O> {
  return procedure as DocumentMutationProcedure<I, O>;
}

registerDocumentHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  usePdfApi: () => {
    const client = useTRPCClient();
    return useMemo(
      () => ({
        readFile: (input: { path: string }) => client.pdf.readFile.query(input),
        upload: (input: { name: string; dataBase64: string }) => client.pdf.upload.mutate(input),
        // Page through every annotation (database.md §22) so the
        // viewer sees the whole file, not the first page.
        annotationsList: (input: { fileKey: string }) =>
          fetchAllKeysetPages((cursor) =>
            client.pdf.annotations.list.query({
              fileKey: input.fileKey,
              limit: 200,
              ...(cursor ? { cursor } : {}),
            }),
          ),
        annotationsCreate: (input: {
          fileKey: string;
          page: number;
          type: 'highlight' | 'note';
          rects: { x: number; y: number; w: number; h: number }[];
          rotation: 0 | 90 | 180 | 270;
          color: string;
          text: string;
        }) => client.pdf.annotations.create.mutate(input),
        annotationsDelete: (input: { id: number }) => client.pdf.annotations.delete.mutate(input),
        annotationsUpdate: (input: { id: number; text: string }) =>
          client.pdf.annotations.update.mutate(input),
        toolsInspect: (input: { dataBase64: string }) => client.document.pdf.inspect.mutate(input),
        toolsReorder: (input: { dataBase64: string; order: number[] }) =>
          client.document.pdf.reorder.mutate(input),
        toolsRedactCover: (input: {
          dataBase64: string;
          rects: { page: number; x: number; y: number; w: number; h: number }[];
        }) => client.document.pdf.redactCover.mutate(input),
        toolsRedactRasterized: (input: {
          dataBase64: string;
          replacements: { page: number; pngBase64: string; width: number; height: number }[];
        }) => client.document.pdf.redactRasterized.mutate(input),
        toolsRotate: (input: { dataBase64: string; page: number; deltaDegrees: number }) =>
          client.document.pdf.rotate.mutate(input),
        toolsSplit: (input: { dataBase64: string; range: string }) =>
          client.document.pdf.split.mutate(input),
        toolsMerge: (input: { partsBase64: string[] }) => client.document.pdf.merge.mutate(input),
        toolsFillForm: (input: {
          dataBase64: string;
          values: Record<string, string>;
          flatten: boolean;
        }) => client.document.pdf.fillForm.mutate(input),
      }),
      [client],
    );
  },
  useDocumentApi: () => {
    const client = useTRPCClient();
    return useMemo<DocumentApi>(
      () => ({
        document: {
          state: {
            get: query(client.document.state.get),
            save: mutation(client.document.state.save),
          },
          tools: query(client.document.tools),
          readFile: query(client.document.readFile),
          writeFile: mutation(client.document.writeFile),
          upload: mutation(client.document.upload),
          convert: mutation(client.document.convert),
          compileTypst: mutation(client.document.compileTypst),
          pdf: { extractText: mutation(client.document.pdf.extractText) },
          typst: {
            serialize: mutation(client.document.typst.serialize),
            applyPreamble: mutation(client.document.typst.applyPreamble),
            parse: mutation(client.document.typst.parse),
          },
          insert: {
            picturePrepare: mutation(client.document.insert.picturePrepare),
            chartRefreshLink: mutation(client.document.insert.chartRefreshLink),
          },
          proofing: { analyze: mutation(client.document.proofing.analyze) },
          draw: { recognize: mutation(client.document.draw.recognize) },
        },
      }),
      [client],
    );
  },
  runDocumentCommand: (action) => runDocumentCommand(action),
  useActivePanelId: () => useAppStore((state) => state.activePanelId),
  getActivePanelId: () => useAppStore.getState().activePanelId,
  monaco: monaco as unknown as DocumentMonaco,
  useMonacoTheme,
  useMonacoOptions,
  registerMonacoClipboard,
  loadUntitledCodeEditor: () =>
    import('@/panels/EditorPanel').then((module) => ({ default: module.UntitledCodeEditor })),
});
