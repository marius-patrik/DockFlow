import type { Schematic, SheetInstance } from '../schematic';

export function findSheet(schematic: Schematic, sheetUuid: string): SheetInstance {
  const sheet = schematic.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  return sheet;
}
