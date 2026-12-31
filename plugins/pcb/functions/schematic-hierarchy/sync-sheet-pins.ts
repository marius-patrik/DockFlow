import type { Schematic } from '../schematic';
import { clone } from './clone';
import { findSheet } from './find-sheet';
import { syncSheetPinsInPlace } from './sync-sheet-pins-in-place';

/** Generate missing sheet pins from hierarchical labels; optionally prune orphans. */
export function syncSheetPins(
  schematic: Schematic,
  sheetUuid: string,
  pruneOrphans = false,
): { schematic: Schematic; added: string[]; removed: string[] } {
  const next = clone(schematic);
  const sheet = findSheet(next, sheetUuid);
  const before = new Set(sheet.pins.map((pin) => pin.name));
  syncSheetPinsInPlace(next, sheetUuid);
  const added = sheet.pins.filter((pin) => !before.has(pin.name)).map((pin) => pin.name);
  const removed: string[] = [];
  if (pruneOrphans) {
    const sub = next.subsheets[sheet.file];
    const labelNames = new Set(
      (sub?.labels ?? [])
        .filter((label) => label.kind === 'hierarchical_label')
        .map((label) => label.text),
    );
    sheet.pins = sheet.pins.filter((pin) => {
      if (labelNames.has(pin.name)) return true;
      removed.push(pin.name);
      return false;
    });
  }
  return { schematic: next, added, removed };
}
