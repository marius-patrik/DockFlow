import { newUuid, type Schematic } from '../schematic';

export function syncSheetPinsInPlace(schematic: Schematic, sheetUuid: string): void {
  const sheet = schematic.sheets.find((candidate) => candidate.uuid === sheetUuid);
  const sub = sheet ? schematic.subsheets[sheet.file] : undefined;
  if (!sheet || !sub) return;
  const labels = sub.labels.filter((label) => label.kind === 'hierarchical_label');
  for (const label of labels) {
    if (!sheet.pins.some((pin) => pin.name === label.text)) {
      sheet.pins.push({
        uuid: newUuid(),
        name: label.text,
        shape: label.shape ?? 'bidirectional',
        x: sheet.x,
        y: sheet.y + 7.62 + sheet.pins.length * 7.62,
      });
    }
  }
}
