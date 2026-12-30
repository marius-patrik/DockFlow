import { parseAcbSwatchLibrary } from './acb-swatch-library';
import { parseAcoSwatchLibrary } from './aco-swatch-library';
import { parseAseSwatchLibrary } from './ase-swatch-library';
import { importColourBookEntries } from './colour-system';
import type { VectorDocument } from './model';

/**
 * Panel file-picker wiring for licensed colour books: the user
 * supplies their own .ase, .acb or .aco book file and its exact
 * spot/process definitions land as swatches. The library name is the
 * book title inside an .acb file, otherwise the file name with its
 * extension stripped. Bad files throw from the parser naming the
 * problem; the panel surfaces that with the file name. Returns how
 * many swatches were actually added (re-importing the same book adds
 * none — dedupe by name + resolved colour).
 */
export function importColourBook(
  doc: VectorDocument,
  fileName: string,
  bytes: Uint8Array,
): { document: VectorDocument; added: number; libraryName: string } {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1]?.toLowerCase();
  const fileLibraryName =
    fileName.replace(/\.(ase|acb|aco)$/i, '').trim() || 'Imported colour book';
  let libraryName = fileLibraryName;
  let entries: ReturnType<typeof parseAseSwatchLibrary>;
  switch (extension) {
    case 'ase':
      entries = parseAseSwatchLibrary(bytes);
      break;
    case 'acb': {
      const book = parseAcbSwatchLibrary(bytes);
      entries = book.entries;
      libraryName = book.title || fileLibraryName;
      break;
    }
    case 'aco':
      entries = parseAcoSwatchLibrary(bytes);
      break;
    default:
      throw new Error(
        `Unsupported colour book file ${JSON.stringify(fileName)} — supply an .ase, .acb or .aco book`,
      );
  }
  const document = importColourBookEntries(doc, entries, libraryName);
  return { document, added: document.swatches.length - doc.swatches.length, libraryName };
}

/** ASE-only entry point kept for existing callers/tests. */
export function importAseColourBook(
  doc: VectorDocument,
  fileName: string,
  bytes: Uint8Array,
): { document: VectorDocument; added: number; libraryName: string } {
  return importColourBook(doc, /\.ase$/i.test(fileName) ? fileName : `${fileName}.ase`, bytes);
}
