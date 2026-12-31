import type { Schematic } from './schematic';
import { STANDARD_FIELD_NAMES } from './schematic-fields';

/** Every field name in use: standard four, then custom in first-seen order. */
export function schematicFieldNames(schematic: Schematic): string[] {
  const names = [...STANDARD_FIELD_NAMES] as string[];
  for (const symbol of schematic.symbols) {
    for (const field of symbol.fields ?? []) {
      if (!names.some((name) => name.toLowerCase() === field.name.toLowerCase())) {
        names.push(field.name);
      }
    }
  }
  return names;
}
