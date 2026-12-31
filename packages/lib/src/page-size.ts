import type { PDFDocumentProxy } from 'pdfjs-dist';

/** Page box at scale 1 for a rotation, in CSS pixels (PDF points). */
export async function pageSize(
  doc: PDFDocumentProxy,
  pageNumber: number,
  rotation: number,
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  return { width: viewport.width, height: viewport.height };
}
