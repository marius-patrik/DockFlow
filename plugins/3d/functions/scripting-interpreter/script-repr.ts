import { isScriptBuiltin } from './is-script-builtin';
import { isScriptClass } from './is-script-class';
import { isScriptClosure } from './is-script-closure';
import { ScriptFacade, type ScriptRuntimeValue } from './script-types';

export function scriptRepr(value: ScriptRuntimeValue): string {
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value === 'number') return String(value);
  if (value instanceof ScriptFacade) return `<${value.label}>`;
  if (Array.isArray(value)) return `[${value.map(scriptRepr).join(', ')}]`;
  if (isScriptBuiltin(value)) return '<built-in function>';
  if (isScriptClosure(value)) return `<function ${value.__closure.name}>`;
  if (isScriptClass(value)) return `<class ${value.__class.name}>`;
  const entries = Object.entries(value).map(([k, v]) => `${scriptRepr(k)}: ${scriptRepr(v)}`);
  return `{${entries.join(', ')}}`;
}
