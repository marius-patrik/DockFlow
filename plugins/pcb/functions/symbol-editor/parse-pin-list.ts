import type { PinElectricalType } from '../symbol-library';
import type { ParsedPin } from './parsed-pin';
import { PIN_ELECTRICAL_TYPES } from './symbol-editor-types';

/**
 * Datasheet pin-list import: one pin per line, `1 VCC power_in`,
 * `VCC 1`, `1,VCC`, or `A1 GPIO0 bidirectional`. A trailing known
 * electrical type is honoured; header lines are skipped.
 */
export function parsePinList(text: string): ParsedPin[] {
  const pins: ParsedPin[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const cells = rawLine
      .split(/[\t,;| ]+/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (cells.length < 2) continue;
    if (/^(pin|number|name|no\.?)$/i.test(cells[0] as string)) continue;
    let electricalType: PinElectricalType = 'passive';
    const last = cells[cells.length - 1] as string;
    if ((PIN_ELECTRICAL_TYPES as string[]).includes(last) && cells.length > 2) {
      electricalType = last as PinElectricalType;
      cells.pop();
    }
    const [first, second] = cells as [string, string];
    const numberFirst = /^[A-Za-z]{0,2}\d+$/.test(first) && !/^\d+$/.test(second);
    pins.push(
      numberFirst
        ? { number: first, name: second, electricalType }
        : { number: second, name: first, electricalType },
    );
  }
  return pins;
}
