import { isScriptBuiltin } from './is-script-builtin';
import { isScriptClass } from './is-script-class';
import { isScriptClosure } from './is-script-closure';
import { ScriptFacade, type ScriptRuntimeValue } from './script-types';

export function isRecord(
  value: ScriptRuntimeValue,
): value is { [key: string]: ScriptRuntimeValue } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof ScriptFacade) &&
    !isScriptBuiltin(value) &&
    !isScriptClosure(value) &&
    !isScriptClass(value)
  );
}
