export const ELECTRONICS_SCOPE =
  'Schematic capture and PCB layout live in the PCB panel (the linked tool). ' +
  'The CAD panel owns the mechanical side: board outline, component bodies, ' +
  'keep-outs, enclosure fit and cooling. Outline changes pull back to the ' +
  'board as Edge.Cuts; component placement stays authored in PCB.';

export type Point = [number, number];

export interface ElectronicsFitReport {
  boardAreaMm2: number;
  componentCount: number;
  tallestTopMm: number;
  tallestBottomMm: number;
  /** Components violating enclosure walls / clearance. */
  wallViolations: Array<{ reference: string; clearanceMm: number; axis: string }>;
  /** Components inside a mechanical keep-out volume. */
  keepOutViolations: Array<{ reference: string; keepOut: string }>;
  /** Components whose courtyard leaves the board outline. */
  outlineViolations: Array<{ reference: string; clearanceMm: number }>;
  minWallClearanceMm: number | null;
  fits: boolean;
  stale: boolean;
}
