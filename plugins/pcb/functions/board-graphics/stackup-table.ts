/** Stackup table rows from layer entries (name/material/thickness). */
export function stackupTable(
  entries: Array<{ name: string; material?: string | undefined; thicknessMm?: number | undefined }>,
): string[][] {
  return [
    ['Layer', 'Material', 'Thickness (mm)'],
    ...entries.map((entry) => [
      entry.name,
      entry.material ?? '',
      entry.thicknessMm === undefined ? '' : entry.thicknessMm.toFixed(3),
    ]),
  ];
}
