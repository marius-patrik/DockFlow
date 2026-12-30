export { importEagleBoard } from './import-eagle-board';
export { importEagleLibrary } from './import-eagle-library';
export { importEagleSchematic } from './import-eagle-schematic';
export { parseEagleRot } from './parse-eagle-rot';

export interface ConversionReport {
  format: string;
  mapped: string[];
  approximated: string[];
  dropped: string[];
}

/* ------------------------------------------------------------------ */
export interface ImportedNetlist {
  components: Array<{ reference: string; value: string; footprint: string }>;
  nets: Array<{ name: string; pins: Array<{ reference: string; pin: string }> }>;
  report: ConversionReport;
}
