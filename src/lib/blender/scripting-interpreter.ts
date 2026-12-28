/** Sandboxed Python-subset interpreter (slice 36, §18): pure, shared.
 * Scripts see only numbers, strings, booleans, null, arrays, plain
 * records, script closures and host facades (the `bpy` object built
 * in scripting.ts). No host globals are reachable; every run is
 * bounded by a step cap, an output cap and a wall-clock deadline. */

export type {
  ScriptBuiltin,
  ScriptClass,
  ScriptClosure,
  ScriptRuntimeValue,
} from './scripting-interpreter/part-01';
/** Split into declaration parts under ./scripting-interpreter/ so no single file is a god-file. */
export {
  Environment,
  isScriptBuiltin,
  isScriptClass,
  isScriptClosure,
  ScriptError,
  ScriptFacade,
} from './scripting-interpreter/part-01';
export type { ScriptLimits, ScriptRunResult } from './scripting-interpreter/part-02';
export { scriptRepr, scriptStr } from './scripting-interpreter/part-02';
export { Interpreter } from './scripting-interpreter/part-03';
export { MATH_MODULE, scriptBuiltins, toScriptValue } from './scripting-interpreter/part-04';
