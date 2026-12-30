import { PDFDocument } from 'pdf-lib';
import type { RasterizedPage } from './pdf-operations';

/**
 * True redaction: replace redacted pages with raster images (boxes
 * already painted in by the caller), removing their text/vector layer.
 * Annotations/form widgets on replaced pages are dropped with the page.
 */
export async function redactRasterized(
  bytes: Uint8Array,
  replacements: RasterizedPage[],
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const byPage = new Map(replacements.map((entry) => [entry.page, entry]));
  const out = await PDFDocument.create();
  for (let index = 0; index < src.getPageCount(); index += 1) {
    const replacement = byPage.get(index + 1);
    if (!replacement) {
      const [page] = await out.copyPages(src, [index]);
      out.addPage(page);
      continue;
    }
    const image = await out.embedPng(replacement.png);
    const page = out.addPage([replacement.width, replacement.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: replacement.width,
      height: replacement.height,
    });
  }
  return out.save();
}
