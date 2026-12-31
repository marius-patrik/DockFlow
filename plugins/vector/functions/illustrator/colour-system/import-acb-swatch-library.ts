import { parseAcbSwatchLibrary } from '../acb-swatch-library';
import type { VectorDocument } from '../model';
import { importColourBookEntries } from './import-colour-book-entries';

/** Import a user-supplied .acb licensed colour book; the book title
 * inside the file names the library unless overridden. */
export function importAcbSwatchLibrary(
  doc: VectorDocument,
  bytes: Uint8Array,
  name?: string,
): VectorDocument {
  const book = parseAcbSwatchLibrary(bytes);
  return importColourBookEntries(doc, book.entries, name ?? (book.title || 'Imported colour book'));
}
/** Import a user-supplied .aco swatch library. */
