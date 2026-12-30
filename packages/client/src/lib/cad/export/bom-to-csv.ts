import { csvCell } from './csv-cell';
import type { CadBomRow } from './part-02';

export function bomToCsv(rows: CadBomRow[]): string {
  const lines = [
    'item,part_number,name,quantity,material,volume_each_mm3,mass_each_g,mass_total_g',
    ...rows.map((row) =>
      [
        row.item,
        row.partNumber,
        row.name,
        row.quantity,
        row.material,
        row.volumeEachMm3.toFixed(3),
        row.massEachGrams?.toFixed(3) ?? '',
        row.massTotalGrams?.toFixed(3) ?? '',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];
  return `${lines.join('\n')}\n`;
}
