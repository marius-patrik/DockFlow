import { CAD_CYCLE_COLOURS } from './viewport';

export function cycleColour(index: number): string {
  return CAD_CYCLE_COLOURS[Math.abs(Math.trunc(index)) % CAD_CYCLE_COLOURS.length]!;
}
