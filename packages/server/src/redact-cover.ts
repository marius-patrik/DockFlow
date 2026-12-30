import type { RedactRect } from '@dockflow/client/lib/document-types';
import { PDFDocument, rgb } from 'pdf-lib';

/** Visual cover only — underlying text remains extractable. See header. */
export async function redactCover(bytes: Uint8Array, rects: RedactRect[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  for (const rect of rects) {
    const page = doc.getPage(rect.page - 1);
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: rect.x * width,
      // pdf-lib origin is bottom-left; rects are top-left fractions.
      y: height - (rect.y + rect.h) * height,
      width: rect.w * width,
      height: rect.h * height,
      color: rgb(0, 0, 0),
    });
  }
  return doc.save();
}
