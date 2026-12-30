import type { CadExportUnit } from './part-01';

/** DXF $INSUNITS code for an export unit. */
export function dxfInsunits(unit: CadExportUnit): number {
  return { mm: 4, cm: 5, m: 6, in: 1 }[unit];
}
