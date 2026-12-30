/**
 * Footprint library tree + search (slice 13, .agents/notes/plans/kicad-editor.md §4).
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

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchFootprints(
  footprints: EditableFootprint[],
  query: string,
): EditableFootprint[] {
  const needle = fold(query.trim());
  if (!needle) return footprints;
  return footprints.filter((footprint) =>
    fold(
      `${footprint.libId} ${footprint.description} ${footprint.keywords} ${footprint.type}`,
    ).includes(needle),
  );
}
