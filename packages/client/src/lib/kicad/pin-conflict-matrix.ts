import { defaultPinConflict } from './default-pin-conflict';
import { pinConflictKey } from './pin-conflict-key';
import type { ErcSettings } from './schematic';
import { PIN_ELECTRICAL_TYPES, type PinConflictVerdict } from './schematic-annotation-erc';

/** Full pin-conflict matrix as data: verdict for every type pair. */
export function pinConflictMatrix(
  settings: ErcSettings,
): Array<{ a: string; b: string; verdict: PinConflictVerdict; overridden: boolean }> {
  const rows: Array<{ a: string; b: string; verdict: PinConflictVerdict; overridden: boolean }> =
    [];
  for (const a of PIN_ELECTRICAL_TYPES) {
    for (const b of PIN_ELECTRICAL_TYPES) {
      const override = settings.pinConflicts[pinConflictKey(a, b)];
      rows.push({
        a,
        b,
        verdict: override ?? defaultPinConflict(a, b),
        overridden: override !== undefined,
      });
    }
  }
  return rows;
}
