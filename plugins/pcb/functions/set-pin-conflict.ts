import { defaultPinConflict } from './default-pin-conflict';
import { pinConflictKey } from './pin-conflict-key';
import type { ErcSettings } from './schematic';
import type { PinConflictVerdict } from './schematic-annotation-erc';

export function setPinConflict(
  settings: ErcSettings,
  a: string,
  b: string,
  verdict: PinConflictVerdict | 'default',
): ErcSettings {
  const pinConflicts = { ...settings.pinConflicts };
  const key = pinConflictKey(a, b);
  if (verdict === 'default' || verdict === defaultPinConflict(a, b)) delete pinConflicts[key];
  else pinConflicts[key] = verdict;
  return { ...settings, pinConflicts };
}
