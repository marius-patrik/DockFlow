import { newUuid, type Schematic, type SheetPin } from '../schematic';
import { clone } from './clone';
import { findSheet } from './find-sheet';

export function addSheetPin(
  schematic: Schematic,
  sheetUuid: string,
  input: { name: string; shape?: SheetPin['shape'] | undefined; side?: 'left' | 'right' },
): { schematic: Schematic; pin: SheetPin } {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const name = input.name.trim();
  if (!name) throw new Error('Pin name is required');
  if (sheet.pins.some((pin) => pin.name === name)) throw new Error(`Pin ${name} already exists`);
  const pin: SheetPin = {
    uuid: newUuid(),
    name,
    shape: input.shape ?? 'bidirectional',
    x: input.side === 'right' ? sheet.x + sheet.width : sheet.x,
    y: sheet.y + 7.62 + sheet.pins.length * 7.62,
  };
  sheet.pins.push(pin);
  return { schematic: next, pin };
}
