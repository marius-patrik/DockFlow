import type { Schematic, SheetPin } from '../schematic';
import { clone } from './clone';
import { findSheet } from './find-sheet';

/** Reorder pins; positions re-stack down the sheet edge in order. */
export function reorderSheetPins(
  schematic: Schematic,
  sheetUuid: string,
  pinUuids: string[],
): Schematic {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const byUuid = new Map(sheet.pins.map((pin) => [pin.uuid, pin]));
  const ordered = pinUuids
    .map((uuid) => byUuid.get(uuid))
    .filter((pin): pin is SheetPin => Boolean(pin));
  for (const pin of sheet.pins) if (!ordered.includes(pin)) ordered.push(pin);
  ordered.forEach((pin, index) => {
    pin.y = sheet.y + 7.62 + index * 7.62;
  });
  sheet.pins = ordered;
  return next;
}
