import { PDFDocument } from 'pdf-lib';

/**
 * Rebuild a PDF with pages in the given 1-based order. Reordering,
 * deleting (omit pages) and duplicating are all this one operation.
 */
export async function reorderPdfPages(bytes: Uint8Array, order: number[]): Promise<Uint8Array> {
  if (order.length === 0) throw new Error('A document needs at least one page');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const count = src.getPageCount();
  for (const page of order) {
    if (page < 1 || page > count) throw new Error(`Page ${page} out of range 1-${count}`);
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(
    src,
    order.map((page) => page - 1),
  );
  for (const page of pages) out.addPage(page);
  return out.save();
}
