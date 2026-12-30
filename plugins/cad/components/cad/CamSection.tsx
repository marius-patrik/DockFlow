/**
 * CAM sidebar section (Fusion parity §13): manufacturing setups
 * (stock/WCS/machine/material/fixture), tool library with custom tools
 * and JSON import/export, 2D operations with templates, server
 * generation job with progress/cancel + stale flagging, stock-removal
 * simulation readout, toolpath preview, G-code post download and
 * setup sheet. The same setups generate for agents via `cad.cam*` MCP.
 */

/** Split into declaration parts under ./CamSection/ so no single file is a god-file. */
export { CamSection } from './CamSection/part-02';
