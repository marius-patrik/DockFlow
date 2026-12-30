import { isRecord } from './is-record';
import type { ScriptRuntimeValue } from './script-types';

/** JSON-safe projection of a runtime value, or undefined if not storable. */
export function toScriptValue(
  value: ScriptRuntimeValue,
): import('.././scene-types').BlenderScriptValue | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    const items = value.map(toScriptValue);
    return items.some((item) => item === undefined)
      ? undefined
      : (items as import('.././scene-types').BlenderScriptValue[]);
  }
  if (isRecord(value)) {
    const record: Record<string, import('.././scene-types').BlenderScriptValue> = {};
    for (const [key, entry] of Object.entries(value)) {
      const projected = toScriptValue(entry);
      if (projected === undefined) return undefined;
      record[key] = projected;
    }
    return record;
  }
  return undefined;
}
