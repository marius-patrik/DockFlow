import type { ScriptClass, ScriptRuntimeValue } from './script-types';

export function isScriptClass(value: ScriptRuntimeValue): value is ScriptClass {
  return typeof value === 'object' && value !== null && '__class' in value;
}
