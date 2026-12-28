/** Part 4 of 4 — split from ../scripting-interpreter.ts; entry re-exports all parts. */
import type { ScriptRuntimeValue } from './part-01';
import { ScriptError, ScriptFacade } from './part-01';
import { builtin, isRecord, scriptRepr, scriptStr, truthy } from './part-02';
import type { Interpreter } from './part-03';

export function scriptBuiltins(interpreter: () => Interpreter): Record<string, ScriptRuntimeValue> {
  const num = (value: ScriptRuntimeValue | undefined) =>
    typeof value === 'number' ? value : Number(scriptStr(value ?? null)) || 0;
  return {
    print: builtin((args) => {
      interpreter().print(args);
      return null;
    }),
    len: builtin((args) => {
      const value = args[0] as ScriptRuntimeValue;
      if (Array.isArray(value) || typeof value === 'string') return value.length;
      if (isRecord(value)) return Object.keys(value).length;
      if (value instanceof ScriptFacade) {
        const items = value.get('__items__');
        if (Array.isArray(items)) return items.length;
      }
      throw new ScriptError('object has no len()', 0);
    }),
    range: builtin((args) => {
      const [start, stop, step] =
        args.length === 1
          ? [0, num(args[0]), 1]
          : [num(args[0]), num(args[1]), num(args[2] ?? 1) || 1];
      const result: number[] = [];
      for (let i = start; step > 0 ? i < stop : i > stop; i += step) {
        result.push(i);
        if (result.length > 100000) throw new ScriptError('range too large', 0);
      }
      return result;
    }),
    list: builtin((args) => (args[0] === undefined ? [] : interpreter().iterate(args[0], 0))),
    dict: builtin((args) =>
      isRecord(args[0] as ScriptRuntimeValue) ? { ...(args[0] as object) } : {},
    ),
    str: builtin((args) => scriptStr(args[0] ?? null)),
    repr: builtin((args) => scriptRepr(args[0] ?? null)),
    int: builtin((args) => Math.trunc(num(args[0]))),
    float: builtin((args) => num(args[0])),
    bool: builtin((args) => truthy(args[0] ?? null)),
    abs: builtin((args) => Math.abs(num(args[0]))),
    round: builtin((args) => {
      const digits = num(args[1] ?? 0);
      const factor = 10 ** digits;
      return Math.round(num(args[0]) * factor) / factor;
    }),
    min: builtin((args) => {
      const values =
        args.length === 1 ? interpreter().iterate(args[0] as ScriptRuntimeValue, 0) : args;
      return values.reduce(
        (best, value) => (num(value) < num(best) ? value : best),
        values[0] ?? null,
      );
    }),
    max: builtin((args) => {
      const values =
        args.length === 1 ? interpreter().iterate(args[0] as ScriptRuntimeValue, 0) : args;
      return values.reduce(
        (best, value) => (num(value) > num(best) ? value : best),
        values[0] ?? null,
      );
    }),
    sum: builtin((args) =>
      interpreter()
        .iterate(args[0] as ScriptRuntimeValue, 0)
        .reduce<number>((total, value) => total + num(value), num(args[1] ?? 0)),
    ),
    sorted: builtin((args) => {
      const values = interpreter().iterate(args[0] as ScriptRuntimeValue, 0);
      return [...values].sort((a, b) =>
        typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : num(a) - num(b),
      );
    }),
    enumerate: builtin((args) =>
      interpreter()
        .iterate(args[0] as ScriptRuntimeValue, 0)
        .map((value, index) => [index + num(args[1] ?? 0), value]),
    ),
    zip: builtin((args) => {
      const lists = args.map((arg) => interpreter().iterate(arg, 0));
      const length = Math.min(...lists.map((list) => list.length));
      return Array.from({ length }, (_, i) => lists.map((list) => list[i] as ScriptRuntimeValue));
    }),
    type: builtin((args) => {
      const value = args[0] ?? null;
      if (value === null) return 'NoneType';
      if (Array.isArray(value)) return 'list';
      if (value instanceof ScriptFacade) return value.label;
      return typeof value === 'object' ? 'dict' : typeof value;
    }),
    hasattr: builtin(
      (args) =>
        interpreter().getAttr(args[0] as ScriptRuntimeValue, scriptStr(args[1] ?? ''), 0) !==
        undefined,
    ),
    getattr: builtin(
      (args) =>
        interpreter().getAttr(args[0] as ScriptRuntimeValue, scriptStr(args[1] ?? ''), 0) ??
        args[2] ??
        null,
    ),
  };
}

export const MATH_MODULE: Record<string, ScriptRuntimeValue> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  sqrt: builtin((args) => Math.sqrt(typeof args[0] === 'number' ? args[0] : 0)),
  sin: builtin((args) => Math.sin(typeof args[0] === 'number' ? args[0] : 0)),
  cos: builtin((args) => Math.cos(typeof args[0] === 'number' ? args[0] : 0)),
  tan: builtin((args) => Math.tan(typeof args[0] === 'number' ? args[0] : 0)),
  floor: builtin((args) => Math.floor(typeof args[0] === 'number' ? args[0] : 0)),
  ceil: builtin((args) => Math.ceil(typeof args[0] === 'number' ? args[0] : 0)),
  radians: builtin((args) => ((typeof args[0] === 'number' ? args[0] : 0) * Math.PI) / 180),
  degrees: builtin((args) => ((typeof args[0] === 'number' ? args[0] : 0) * 180) / Math.PI),
  log: builtin((args) => Math.log(typeof args[0] === 'number' ? args[0] : 0)),
  exp: builtin((args) => Math.exp(typeof args[0] === 'number' ? args[0] : 0)),
};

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
