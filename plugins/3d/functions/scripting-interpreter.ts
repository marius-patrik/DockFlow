/** Sandboxed Python-subset interpreter (slice 36, §18): pure, shared.
 * Scripts see only numbers, strings, booleans, null, arrays, plain
 * records, script closures and host facades (the `bpy` object built
 * in scripting.ts). No host globals are reachable; every run is
 * bounded by a step cap, an output cap and a wall-clock deadline. */

export { Interpreter } from './scripting-interpreter/interpreter';
export { isScriptClass } from './scripting-interpreter/is-script-class';
export { isScriptClosure } from './scripting-interpreter/is-script-closure';
export { MATH_MODULE } from './scripting-interpreter/math-module';
export { scriptBuiltins } from './scripting-interpreter/script-builtins';
export { scriptRepr } from './scripting-interpreter/script-repr';
export { scriptStr } from './scripting-interpreter/script-str';
export type { ScriptRuntimeValue } from './scripting-interpreter/script-types';
export { Environment, ScriptError, ScriptFacade } from './scripting-interpreter/script-types';
export { toScriptValue } from './scripting-interpreter/to-script-value';
