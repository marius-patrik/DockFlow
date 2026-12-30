import type { Schematic } from '../schematic';
import { clone } from './clone';
import { findSheet } from './find-sheet';

/** Rename a sheet pin; the matching hierarchical label follows. */
export function renameSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  pinUuid: string,
  name: string,
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const pin = sheet.pins.find((candidate) => candidate.uuid === pinUuid);
  if (!pin) throw new Error('Sheet pin not found');
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Pin name is required');
  const sub = next.subsheets[sheet.file];
  if (sub) {
    for (const label of sub.labels) {
      if (label.kind === 'hierarchical_label' && label.text === pin.name) label.text = trimmed;
    }
  }
  pin.name = trimmed;
  return next;
}
