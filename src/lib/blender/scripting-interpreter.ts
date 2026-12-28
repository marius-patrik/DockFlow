/** Sandboxed Python-subset interpreter (slice 36, §18): pure, shared.
 * Scripts see only numbers, strings, booleans, null, arrays, plain
 * records, script closures and host facades (the `bpy` object built
 * in scripting.ts). No host globals are reachable; every run is
 * bounded by a step cap, an output cap and a wall-clock deadline. */

/** Split into declaration parts under ./scripting-interpreter/ so no single file is a god-file. */
export {
  ScriptFacade,
  isScriptBuiltin,
  isScriptClosure,
  isScriptClass,
  ScriptError,
  Environment,
} from './scripting-interpreter/part-01';
export type {
  ScriptBuiltin,
  ScriptClosure,
  ScriptClass,
  ScriptRuntimeValue,
} from './scripting-interpreter/part-01';
export { scriptRepr, scriptStr } from './scripting-interpreter/part-02';
export type { ScriptLimits, ScriptRunResult } from './scripting-interpreter/part-02';
export { Interpreter } from './scripting-interpreter/part-03';
export { scriptBuiltins, MATH_MODULE, toScriptValue } from './scripting-interpreter/part-04';
