import type { Schematic, SheetInstance } from '../schematic';
import { clone } from './clone';

export function updateSheet(
  schematic: Schematic,
  sheetUuid: string,
  patch: Partial<
    Pick<SheetInstance, 'name' | 'file' | 'x' | 'y' | 'width' | 'height' | 'page' | 'fields'>
  >,
): Schematic {
  const next = clone(schematic);
  const sheet = next.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  const oldFile = sheet.file;
  Object.assign(sheet, patch);
  sheet.width = Math.max(12.7, sheet.width);
  sheet.height = Math.max(12.7, sheet.height);
  if (patch.file && patch.file !== oldFile) {
    const document = next.subsheets[oldFile];
    if (document && !next.subsheets[patch.file]) next.subsheets[patch.file] = document;
    if (!next.sheets.some((candidate) => candidate.file === oldFile)) {
      delete next.subsheets[oldFile];
    }
  }
  return next;
}
