import type { Schematic } from '../schematic';
import type { InspectorEditResult } from './schematic-editor-types';

export function applyInspectorEdit(
  schematic: Schematic,
  uuid: string,
  key: string,
  rawValue: string,
): InspectorEditResult {
  const fail = (message: string): InspectorEditResult => ({
    schematic,
    applied: false,
    message,
  });
  const label = schematic.labels.find((entry) => entry.uuid === uuid);
  if (label) {
    if (key === 'text' && !rawValue.trim()) return fail('Label text must not be empty');
    const labels = schematic.labels.map((entry) => {
      if (entry.uuid !== uuid) return entry;
      if (key === 'text') return { ...entry, text: rawValue.trim() };
      if (key === 'x' || key === 'y') {
        const value = Number(rawValue);
        return Number.isFinite(value) ? { ...entry, [key]: value } : entry;
      }
      return entry;
    });
    return { schematic: { ...schematic, labels }, applied: true, message: 'Label updated' };
  }
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return fail('Item not found');
  if (key === 'reference') {
    const reference = rawValue.trim();
    if (!reference) return fail('Reference must not be empty');
    const duplicate = schematic.symbols.some(
      (symbol) => symbol.uuid !== uuid && symbol.reference === reference,
    );
    if (duplicate) return fail(`Reference ${reference} is already used`);
  }
  if (['x', 'y', 'angle', 'unit'].includes(key) && !Number.isFinite(Number(rawValue)))
    return fail(`${key} must be a number`);
  const symbols = schematic.symbols.map((symbol) => {
    if (symbol.uuid !== uuid) return symbol;
    const next = { ...symbol };
    if (key === 'reference') next.reference = rawValue.trim();
    else if (key === 'value') next.value = rawValue;
    else if (key === 'footprint') next.footprint = rawValue.trim();
    else if (key === 'datasheet') next.datasheet = rawValue.trim() || undefined;
    else if (key === 'libId') next.libId = rawValue.trim();
    else if (key === 'x') next.x = Number(rawValue);
    else if (key === 'y') next.y = Number(rawValue);
    else if (key === 'angle') next.angle = ((Number(rawValue) % 360) + 360) % 360;
    else if (key === 'unit') next.unit = Math.max(1, Math.min(64, Math.round(Number(rawValue))));
    else if (key === 'mirror')
      next.mirror = rawValue === 'x' || rawValue === 'y' ? rawValue : undefined;
    else if (key === 'dnp') next.dnp = rawValue === 'true' || undefined;
    else if (key === 'inBom') next.inBom = rawValue === 'true' ? undefined : false;
    else if (key === 'onBoard') next.onBoard = rawValue === 'true' ? undefined : false;
    else if (key === 'excludeFromSim') next.excludeFromSim = rawValue === 'true' || undefined;
    else if (key.startsWith('field:') && next.fields)
      next.fields = next.fields.map((field) =>
        field.name === key.slice(6) ? { ...field, value: rawValue } : field,
      );
    return next;
  });
  return { schematic: { ...schematic, symbols }, applied: true, message: 'Symbol updated' };
}
