import { ScriptFacade, type ScriptRuntimeValue } from './script-types';

export function deepEqual(a: ScriptRuntimeValue, b: ScriptRuntimeValue): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return (
      a.length === b.length && a.every((item, i) => deepEqual(item, b[i] as ScriptRuntimeValue))
    );
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !(a instanceof ScriptFacade) &&
    !(b instanceof ScriptFacade) &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aKeys = Object.keys(a);
    return (
      aKeys.length === Object.keys(b).length &&
      aKeys.every((key) =>
        deepEqual(
          (a as Record<string, ScriptRuntimeValue>)[key] as ScriptRuntimeValue,
          (b as Record<string, ScriptRuntimeValue>)[key] as ScriptRuntimeValue,
        ),
      )
    );
  }
  return false;
}
