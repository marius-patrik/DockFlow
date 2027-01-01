/**
 * Footprint library tree + search (slice 13, .agents/requirements/kicad-editor.md §4).
 * Re-exported from footprint-editor.
 */
import type { EditableFootprint } from './footprint-editor';

export interface FootprintLibraryTreeEntry {
  library: string;
  footprints: Array<{ libId: string; name: string; padCount: number; type: string }>;
}

export function footprintLibraryTree(footprints: EditableFootprint[]): FootprintLibraryTreeEntry[] {
  const groups = new Map<string, FootprintLibraryTreeEntry['footprints']>();
  for (const footprint of footprints) {
    const entry = {
      libId: footprint.libId,
      name: footprint.name,
      padCount: footprint.pads.length,
      type: footprint.type,
    };
    groups.set(footprint.library, [...(groups.get(footprint.library) ?? []), entry]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([library, entries]) => ({
      library,
      footprints: entries.sort((a, b) => a.name.localeCompare(b.name)),
    }));
}
export { searchFootprints } from './search-footprints';
