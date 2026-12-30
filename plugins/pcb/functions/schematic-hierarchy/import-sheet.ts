import type { Schematic, SheetInstance } from '../schematic';
import { addSheet } from './add-sheet';

/** Attach a parsed schematic as a subsheet document + sheet box. */
export function importSheet(
  schematic: Schematic,
  document: Schematic,
  name: string,
  file?: string,
): { schematic: Schematic; sheet: SheetInstance } {
  return addSheet(schematic, { name, file, document });
}
