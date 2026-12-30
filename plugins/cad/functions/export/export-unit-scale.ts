import type { CadExportUnit } from './part-01';

export function exportUnitScale(unit: CadExportUnit): number {
  switch (unit) {
    case 'cm':
      return 0.1;
    case 'm':
      return 0.001;
    case 'in':
      return 1 / 25.4;
    default:
      return 1;
  }
}
