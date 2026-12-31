import type { FootprintDef, PrettyLibraryResult } from './footprint-file';
import { parseFootprint } from './parse-footprint';

/** Parse a `.pretty` directory given as path/text pairs. */
export function parsePrettyLibrary(
  files: Array<{ path: string; text: string }>,
): PrettyLibraryResult {
  const footprints: FootprintDef[] = [];
  const errors: PrettyLibraryResult['errors'] = [];
  for (const file of files) {
    if (!file.path.toLowerCase().endsWith('.kicad_mod')) continue;
    try {
      footprints.push(parseFootprint(file.text));
    } catch (error) {
      errors.push({
        path: file.path,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  footprints.sort((a, b) => a.name.localeCompare(b.name));
  return { footprints, errors };
}
