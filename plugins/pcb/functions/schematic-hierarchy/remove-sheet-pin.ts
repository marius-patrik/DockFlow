import type { Schematic } from '../schematic';
import { clone } from './clone';
import { findSheet } from './find-sheet';

export function removeSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  pinUuid: string,
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  sheet.pins = sheet.pins.filter((pin) => pin.uuid !== pinUuid);
  return next;
}
