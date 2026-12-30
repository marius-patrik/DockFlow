import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { CadDesign } from './cad-types';
import type { DrawingBendRow } from './drawings';
import { sheetMetalFlatPattern } from './sheet-metal-flat-pattern';

export function drawingBendRows(design: CadDesign): DrawingBendRow[] {
  try {
    return sheetMetalFlatPattern(design).bends.map((bend, index) => ({
      bend: index + 1,
      edge: bend.edge,
      angleDeg: bend.angle,
      radiusMm: bend.bendRadius,
      allowanceMm: bend.allowance,
      deductionMm: bend.deduction,
      direction: bend.direction,
    }));
  } catch (error) {
    ignoreCaughtError(
      'compute bend table',
      error,
      'a design without a sheet-metal flange sketch has an empty bend table',
    );
    return [];
  }
}
