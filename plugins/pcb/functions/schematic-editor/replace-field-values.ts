import type { Schematic } from '../schematic';
import type { ReplaceResult } from './schematic-editor-types';

export function replaceFieldValues(
  schematic: Schematic,
  options: { field: string; find: string; replace: string; regex?: boolean },
): ReplaceResult {
  if (!options.find) return { schematic, count: 0, changedUuids: [] };
  let pattern: RegExp;
  try {
    pattern = options.regex
      ? new RegExp(options.find, 'g')
      : new RegExp(options.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
  } catch (error) {
    throw new Error(
      `Invalid regular expression: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  let count = 0;
  const changedUuids: string[] = [];
  const rewrite = (value: string): string => {
    const next = value.replace(pattern, options.replace);
    if (next !== value) count += 1;
    return next;
  };
  const symbols = schematic.symbols.map((placed) => {
    const before = count;
    const next = { ...placed };
    if (options.field === 'Value') next.value = rewrite(placed.value);
    else if (options.field === 'Footprint') next.footprint = rewrite(placed.footprint);
    else if (options.field === 'Datasheet' && placed.datasheet)
      next.datasheet = rewrite(placed.datasheet);
    else if (placed.fields)
      next.fields = placed.fields.map((field) =>
        field.name === options.field ? { ...field, value: rewrite(field.value) } : field,
      );
    if (count > before) changedUuids.push(placed.uuid);
    return next;
  });
  return { schematic: { ...schematic, symbols }, count, changedUuids };
}
