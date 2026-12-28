/** Image slice 22 (§37): scripting / plugin API engine. Scripts run in a
 * node:vm context with no host objects; the full object model is defined
 * inside the context and records declarative ops, which the server applies
 * to a clone through the same step engine as actions — a failing script or
 * plugin leaves the document byte-identical (crash isolation). */

/** Split into declaration parts under ./image-scripting/ so no single file is a god-file. */
export { scriptDocumentSummary } from './image-scripting/part-01';
export type { ScriptExtras, ScriptResult } from './image-scripting/part-01';
export { runImageScript, runPlugin } from './image-scripting/part-02';
export type { ScriptApiProbeResult } from './image-scripting/part-02';
export { verifyScriptApi, scriptApiProbe } from './image-scripting/part-03';
