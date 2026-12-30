import type { ColourTableResult } from './colour-table-types';
import { normalizeHexColour } from './normalize-hex-colour';

/**
 * Save for Web colour-table editing: user edits (palette colour → new
 * colour) applied over the quantised mapping. Locked entries refuse
 * edits (Illustrator lock), invalid hex is reported, never applied.
 */
export function applyColourTableEdits(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string>,
  locked: string[] = [],
): ColourTableResult {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  const nextMapping = { ...mapping };
  const applied: ColourTableResult['applied'] = [];
  const ignored: ColourTableResult['ignored'] = [];
  const paletteSet = new Set(palette.map((c) => c.toLowerCase()));
  for (const [rawFrom, rawTo] of Object.entries(edits)) {
    const from = normalizeHexColour(rawFrom);
    const to = normalizeHexColour(rawTo);
    if (!from || !to) {
      ignored.push({ from: rawFrom, to: rawTo, reason: 'invalid' });
      continue;
    }
    if (lockedSet.has(from)) {
      ignored.push({ from, to, reason: 'locked' });
      continue;
    }
    if (
      !paletteSet.has(from) &&
      !Object.values(nextMapping).some((v) => v.toLowerCase() === from)
    ) {
      ignored.push({ from, to, reason: 'unknown' });
      continue;
    }
    for (const key of Object.keys(nextMapping)) {
      if (nextMapping[key]?.toLowerCase() === from) nextMapping[key] = to;
    }
    applied.push({ from, to });
  }
  const nextPalette = palette.map((colour) => {
    const hit = applied.find((a) => a.from === colour.toLowerCase());
    return hit ? hit.to : colour.toLowerCase();
  });
  return { palette: [...new Set(nextPalette)], mapping: nextMapping, applied, ignored };
}
