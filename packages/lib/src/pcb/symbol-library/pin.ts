import type {
  PinElectricalType,
  SymbolPin,
} from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

export const pin = (
  number: string,
  name: string,
  x: number,
  y: number,
  angle: number,
  electricalType: PinElectricalType = 'passive',
  length = 2.54,
): SymbolPin => ({ number, name, x, y, angle, length, electricalType });
