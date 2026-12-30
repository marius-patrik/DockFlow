import { emptySchematic, newUuid, type Schematic, type SheetInstance } from '../schematic';
import { clone } from './clone';
import type { AddSheetInput } from './hierarchy-types';
import { sheetFileName } from './sheet-file-name';
import { syncSheetPinsInPlace } from './sync-sheet-pins-in-place';

/** Place a hierarchical sheet box; creates/attaches its document. */
export function addSheet(
  schematic: Schematic,
  input: AddSheetInput,
): { schematic: Schematic; sheet: SheetInstance } {
  const next = clone(schematic);
  const name = input.name.trim() || 'Sheet';
  const file = input.file?.trim() || sheetFileName(name);
  const sheet: SheetInstance = {
    uuid: newUuid(),
    name,
    file,
    x: input.x ?? 25.4,
    y: input.y ?? 25.4,
    width: Math.max(12.7, input.width ?? 50.8),
    height: Math.max(12.7, input.height ?? 25.4),
    page: input.page ?? String(next.sheets.length + 2),
    pins: [],
  };
  next.sheets.push(sheet);
  if (!next.subsheets[file]) next.subsheets[file] = input.document ?? emptySchematic();
  else if (input.document) next.subsheets[file] = input.document;
  syncSheetPinsInPlace(next, sheet.uuid);
  return { schematic: next, sheet: next.sheets[next.sheets.length - 1] as SheetInstance };
}
