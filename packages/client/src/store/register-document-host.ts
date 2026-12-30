import { registerDocumentHost } from '@dockflow/plugin-document/components/document-host/register-document-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { runDocumentCommand } from '@/lib/document';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the Document plugin's host (session,
 * tRPC PDF API, document command dispatch): the PDF viewer/tools live
 * in @dockflow/plugin-document and import @dockflow/lib directly,
 * never the client. Imported by the panel registry loader before the
 * Document panel module, so registration happens before it renders.
 */
registerDocumentHost({
  useSession: () => {
    const { data } = useSession();
    return { data: data ?? null };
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
  runDocumentCommand: (action) => runDocumentCommand(action),
});
