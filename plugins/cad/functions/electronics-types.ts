/**
 * Electronics integration model (Fusion parity §16): a linked PCB
 * design lives inside the mechanical design document — board outline,
 * component bodies, keep-outs and placement — so enclosure fit,
 * clearance and cooling checks run server-side against the same
 * evaluated form agents see via `cad.electronics*` MCP tools.
 * Schematic/layout editing itself stays in the PCB panel (linked
 * tool); this is the mechanical side of the link.
 */

export interface CadElectronicsComponent {
  reference: string;
  value: string;
  libId: string;
  /** Board-local centre, mm (KiCad coordinates, y down). */
  x: number;
  y: number;
  angleDeg: number;
  side: 'top' | 'bottom';
  /** Courtyard footprint, mm. */
  widthMm: number;
  heightMm: number;
  /** Body height above the board surface, mm. */
  bodyHeightMm: number;
  /** Dissipated power for the cooling handoff, W (0 = unknown). */
  powerW?: number | undefined;
}

export interface CadElectronicsKeepOut {
  id: string;
  name: string;
  kind: 'rect' | 'circle';
  /** Board-local centre, mm. */
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  /** Keep-out extends this far above the board top surface, mm. */
  clearanceHeightMm: number;
  side: 'top' | 'bottom' | 'both';
}

export interface CadElectronicsLink {
  id: string;
  name: string;
  /** Where the outline came from. */
  source: 'sketch' | 'body-face' | 'kicad-board' | 'step' | 'idf';
  /** Board outline polygon, board-local mm (closed, not repeated). */
  outline: Array<[number, number]>;
  thicknessMm: number;
  components: CadElectronicsComponent[];
  keepOuts: CadElectronicsKeepOut[];
  /** Placement in the mechanical design: origin + rotation about Z. */
  placement: { origin: [number, number, number]; rotationDeg: number };
  /** Required clearance to enclosure walls, mm. */
  enclosureClearanceMm: number;
  /** Hash of outline+components at last sync; drift = stale link. */
  syncedHash?: string | undefined;
  linkedAt?: string | undefined;
}
