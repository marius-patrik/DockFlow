import type { EditableFootprint } from './footprint-editor';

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
