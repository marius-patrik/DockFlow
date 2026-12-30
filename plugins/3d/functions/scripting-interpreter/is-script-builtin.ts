import type { ScriptBuiltin, ScriptRuntimeValue } from './script-types';

export function isScriptBuiltin(value: ScriptRuntimeValue): value is ScriptBuiltin {
  return typeof value === 'object' && value !== null && '__builtin' in value;
}
