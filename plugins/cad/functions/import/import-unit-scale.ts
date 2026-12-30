import type { CadImportUnit } from './import-types';

export function importUnitScale(unit: CadImportUnit): number {
  switch (unit) {
    case 'cm':
      return 10;
    case 'm':
      return 1000;
    case 'in':
      return 25.4;
    case 'ft':
      return 304.8;
    default:
      return 1;
  }
}
