/**
 * Illustrator slice-7 procedures (parity §1/§21/§26): formats + prepress.
 * PDF/AI rendering server-side with pdf-lib (already in the stack; no new
 * dependency), EPS/DXF via the pure codecs, raster via sharp, package via
 * JSZip. Spread into the illustrator router; every procedure
 * auto-projects as an MCP tool (dockflow_illustrator_*).
 */

export { importPdf } from './illustrator-formats/part-02';
export { illustratorFormatsProcedures } from './illustrator-formats/part-03';
/** Split into declaration parts under ./illustrator-formats/ so no single file is a god-file. */
export { renderPdf } from './illustrator-formats/render-pdf';
