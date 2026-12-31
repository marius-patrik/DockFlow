import { parsePageRange } from './parse-page-range';
import { pdfPageCount } from './pdf-page-count';
import { reorderPdfPages } from './reorder-pdf-pages';

export async function splitPdf(bytes: Uint8Array, range: string): Promise<Uint8Array> {
  const total = await pdfPageCount(bytes);
  return reorderPdfPages(bytes, parsePageRange(range, total));
}
