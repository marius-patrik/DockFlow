import type { ScriptClosure, ScriptRuntimeValue } from './script-types';

export function isScriptClosure(value: ScriptRuntimeValue): value is ScriptClosure {
  return typeof value === 'object' && value !== null && '__closure' in value;
}
