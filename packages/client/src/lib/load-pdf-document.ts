import type { LoadedPdf } from '@dockflow/plugin-document/functions/pdf-engine';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';

/**
 * pdf.js engine setup + document helpers for the PDF panel.
 * Imported only by the lazy PdfPanel chunk.
 *
 * Worker: same `new Worker(new URL(..., import.meta.url), {type:'module'})`
 * pattern as Monaco (packages/client/src/lib/monaco.ts) — Rsbuild/Rspack bundles the worker
 * entry and rewrites the URL. `workerPort` (a live Worker) is used instead
 * of `workerSrc` so no separate asset-URL plumbing is needed.
 */
let workerStarted = false;

function ensureWorker(): void {
  if (workerStarted) return;
  workerStarted = true;
  GlobalWorkerOptions.workerPort = new Worker(
    new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url),
    { type: 'module' },
  );
}

export async function loadPdfDocument(
  data: Uint8Array,
  onPassword?: (updatePassword: (password: string) => void, reason: number) => void,
): Promise<LoadedPdf> {
  ensureWorker();
  // pdf.js transfers (detaches) the buffer; hand it a copy so the panel
  // keeps the original bytes for download/print.
  const task = getDocument({ data: data.slice() });
  if (onPassword) {
    task.onPassword = (updatePassword: (password: string) => void, reason: number) =>
      onPassword(updatePassword, reason);
  }
  const doc = await task.promise;
  return { doc, destroy: () => task.destroy() };
}
