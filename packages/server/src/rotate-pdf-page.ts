import { degrees, PDFDocument } from 'pdf-lib';

/** Rotate one page (1-based) by a multiple of 90 degrees. */
export async function rotatePdfPage(
  bytes: Uint8Array,
  pageNumber: number,
  deltaDegrees: number,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const page = doc.getPage(pageNumber - 1);
  page.setRotation(degrees((((page.getRotation().angle + deltaDegrees) % 360) + 360) % 360));
  return doc.save();
}
