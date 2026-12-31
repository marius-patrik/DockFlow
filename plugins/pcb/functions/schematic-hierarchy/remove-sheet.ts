import type { Schematic } from '../schematic';
import { clone } from './clone';

export function removeSheet(schematic: Schematic, sheetUuid: string): Schematic {
  const next = clone(schematic);
  const sheet = next.sheets.find((candidate) => candidate.uuid === sheetUuid);
  if (!sheet) throw new Error('Sheet not found');
  next.sheets = next.sheets.filter((candidate) => candidate.uuid !== sheetUuid);
  if (!next.sheets.some((candidate) => candidate.file === sheet.file)) {
    delete next.subsheets[sheet.file];
  }
  return next;
}
