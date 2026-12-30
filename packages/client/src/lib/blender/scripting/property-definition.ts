import type { BlenderScriptProperty, BlenderScriptValue } from '../scene-types';
import { scriptStr, toScriptValue } from '../scripting-interpreter';
import { builtinValue } from './builtin-value';

export function propertyDefinition(type: BlenderScriptProperty['type']) {
  return builtinValue((_args, kwargs) => {
    const items = Array.isArray(kwargs.items)
      ? kwargs.items.map((item) =>
          Array.isArray(item) ? scriptStr(item[0] ?? '') : scriptStr(item),
        )
      : [];
    const fallback: BlenderScriptValue =
      type === 'bool' ? false : type === 'string' || type === 'enum' ? (items[0] ?? '') : 0;
    const projected = toScriptValue(kwargs.default ?? fallback);
    return {
      __prop: type,
      name: scriptStr(kwargs.name ?? ''),
      default: projected ?? fallback,
      min: typeof kwargs.min === 'number' ? kwargs.min : -1e9,
      max: typeof kwargs.max === 'number' ? kwargs.max : 1e9,
      items,
    };
  });
}
