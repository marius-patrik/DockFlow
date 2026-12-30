import { importAseSwatchLibrary } from './colour-system';
import type { VectorDocument } from './model';

/**
 * Panel file-picker wiring for licensed colour books (PLAN row 32):
 * the user supplies their own .ase book file, its name (extension
 * stripped) becomes the library name, and the exact spot/process
 * definitions land as swatches. Bad files throw from the parser
 * naming the problem; the panel surfaces that with the file name.
 * Returns how many swatches were actually added (re-importing the
 * same book adds none — dedupe by name + resolved colour).
 */
export function importAseColourBook(
  doc: VectorDocument,
  fileName: string,
  bytes: Uint8Array,
): { document: VectorDocument; added: number; libraryName: string } {
  const libraryName = fileName.replace(/\.ase$/i, '').trim() || 'Imported colour book';
  const document = importAseSwatchLibrary(doc, bytes, libraryName);
  return { document, added: document.swatches.length - doc.swatches.length, libraryName };
}
