import type { CadFlatPattern } from './sheet-metal';

/** Bend table CSV: one row per bend. */
export function bendTableCsv(pattern: CadFlatPattern): string {
  const rows = [
    'edge,angle_deg,bend_radius_mm,thickness_mm,allowance_mm,deduction_mm,direction',
    ...pattern.bends.map((bend) =>
      [
        bend.edge,
        bend.angle,
        bend.bendRadius,
        bend.thickness,
        bend.allowance.toFixed(3),
        bend.deduction.toFixed(3),
        bend.direction,
      ].join(','),
    ),
  ];
  return `${rows.join('\n')}\n`;
}
