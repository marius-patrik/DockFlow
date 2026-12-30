import { bendAllowance } from '../bend-allowance';
import { bendDeduction } from '../bend-deduction';
import { sheetMetalFlatPattern } from '../sheet-metal-flat-pattern';
import { numericCheck } from './numeric-check';
import {
  CAD_FIXTURES,
  type CadVerificationCheck,
  trayBlankArea,
  trayDeveloped,
} from './verification-fixtures';

export function sheetMetalHarness(): CadVerificationCheck[] {
  const allowance = bendAllowance(90, 2, 2, 0.44);
  const deduction = bendDeduction(90, 2, 2, 0.44);
  const pattern = sheetMetalFlatPattern(CAD_FIXTURES[3]!.design);
  return [
    numericCheck({
      id: 'sheet-metal.bend-allowance',
      harness: 'sheet-metal',
      label: 'Bend allowance 90° r2 t2 K0.44',
      expected: (Math.PI / 2) * 2.88,
      actual: allowance,
      relTol: 1e-9,
      detail: 'hand-computed neutral-axis arc (π/2)(r+Kt)',
    }),
    numericCheck({
      id: 'sheet-metal.bend-deduction',
      harness: 'sheet-metal',
      label: 'Bend deduction 90° r2 t2 K0.44',
      expected: 8 - (Math.PI / 2) * 2.88,
      actual: deduction,
      relTol: 1e-9,
      detail: 'hand-computed 2×setback − allowance, setback (r+t)tan45°=4',
    }),
    numericCheck({
      id: 'sheet-metal.flat-width',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern width',
      expected: 100,
      actual: pattern.extents.width,
      relTol: 1e-9,
      detail: 'base width unchanged by a north flange',
    }),
    numericCheck({
      id: 'sheet-metal.flat-height',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern developed height',
      expected: 60 + trayDeveloped,
      actual: pattern.extents.height,
      relTol: 1e-9,
      detail: 'base 60 + allowance + flange 20 − thickness − setback',
    }),
    numericCheck({
      id: 'sheet-metal.flat-mass',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern mass',
      expected: (trayBlankArea * 2 * 7.85) / 1000,
      actual: pattern.massGrams,
      relTol: 1e-6,
      detail: 'blank area × thickness × steel density 7.85 g/cm³',
    }),
  ];
}
