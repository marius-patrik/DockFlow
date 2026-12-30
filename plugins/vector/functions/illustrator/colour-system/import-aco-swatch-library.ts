import { parseAcoSwatchLibrary } from '../aco-swatch-library';
import type { VectorDocument } from '../model';
import { importColourBookEntries } from './import-colour-book-entries';

/** Import a user-supplied .aco swatch library. */
export function importAcoSwatchLibrary(
  doc: VectorDocument,
  bytes: Uint8Array,
  name = 'Imported colour book',
): VectorDocument {
  return importColourBookEntries(doc, parseAcoSwatchLibrary(bytes), name);
}
