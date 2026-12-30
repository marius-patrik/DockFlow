import type { CadDrawing } from '../cad-types';

export function generalToleranceMm(
  nominalMm: number,
  toleranceClass: CadDrawing['generalTolerance'],
): number {
  // ISO 2768 linear deviations by nominal range.
  const table: Record<NonNullable<CadDrawing['generalTolerance']>, Array<[number, number]>> = {
    fine: [
      [3, 0.05],
      [6, 0.05],
      [30, 0.1],
      [120, 0.15],
      [400, 0.2],
      [1000, 0.3],
      [2000, 0.5],
    ],
    medium: [
      [3, 0.1],
      [6, 0.1],
      [30, 0.2],
      [120, 0.3],
      [400, 0.5],
      [1000, 0.8],
      [2000, 1.2],
    ],
    coarse: [
      [3, 0.2],
      [6, 0.3],
      [30, 0.5],
      [120, 0.8],
      [400, 1.2],
      [1000, 2],
      [2000, 3],
    ],
    'very-coarse': [
      [3, 0.5],
      [6, 0.5],
      [30, 1],
      [120, 1.5],
      [400, 2.5],
      [1000, 4],
      [2000, 6],
    ],
  };
  const rows = table[toleranceClass ?? 'medium'];
  return (rows.find(([max]) => nominalMm <= max) ?? rows[rows.length - 1]!)[1];
}
