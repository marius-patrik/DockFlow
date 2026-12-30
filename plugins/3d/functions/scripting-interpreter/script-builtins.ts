import { builtin } from './builtin';
import type { Interpreter } from './interpreter';
import { isRecord } from './is-record';
import { scriptRepr } from './script-repr';
import { scriptStr } from './script-str';
import { ScriptError, ScriptFacade, type ScriptRuntimeValue } from './script-types';
import { truthy } from './truthy';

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
