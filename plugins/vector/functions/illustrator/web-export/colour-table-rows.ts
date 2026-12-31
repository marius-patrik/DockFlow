import type { ColourTableRow } from './colour-table-types';
import { normalizeHexColour } from './normalize-hex-colour';

/** Rows for the colour-table editor UI (swatch, edit, lock, usage). */
export function colourTableRows(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string> = {},
  locked: string[] = [],
): ColourTableRow[] {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  return palette.map((colour) => {
    const key = colour.toLowerCase();
    const edited = Object.entries(edits).find(([from]) => normalizeHexColour(from) === key);
    return {
      colour: key,
      editedTo: edited ? normalizeHexColour(edited[1]) : null,
      locked: lockedSet.has(key),
      sources: Object.values(mapping).filter((v) => v.toLowerCase() === key).length,
    };
  });
}
