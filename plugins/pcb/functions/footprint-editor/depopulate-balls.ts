import type { EditableFootprint } from './footprint-editor-types';

/** Remove (depopulate) or restore BGA balls by number. */
export function depopulateBalls(
  footprint: EditableFootprint,
  numbers: string[],
): EditableFootprint {
  const omit = new Set(numbers.map((entry) => entry.toUpperCase()));
  return {
    ...footprint,
    pads: footprint.pads.filter((pad) => !omit.has(pad.number.toUpperCase())),
  };
}
