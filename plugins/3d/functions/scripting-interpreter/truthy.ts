import { ScriptFacade, type ScriptRuntimeValue } from './script-types';

export function truthy(value: ScriptRuntimeValue): boolean {
  if (value === null || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object' && !(value instanceof ScriptFacade))
    return Object.keys(value).length > 0;
  return true;
}
