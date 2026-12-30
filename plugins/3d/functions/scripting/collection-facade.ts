import { ScriptFacade, type ScriptRuntimeValue, scriptStr } from '../scripting-interpreter';
import { builtinValue } from './builtin-value';

export function collectionFacade(
  label: string,
  items: () => { name: string; value: ScriptRuntimeValue }[],
): ScriptFacade {
  return new ScriptFacade(
    label,
    (name) => {
      if (name === '__items__') return items().map((item) => item.value);
      if (name === 'keys') return builtinValue(() => items().map((item) => item.name));
      if (name === 'get')
        return builtinValue((args) => {
          const found = items().find((item) => item.name === scriptStr(args[0] ?? ''));
          return found?.value ?? args[1] ?? null;
        });
      return undefined;
    },
    undefined,
    {
      get: (key) => {
        const numeric = Number(key);
        if (Number.isInteger(numeric) && String(numeric) === key)
          return items()[numeric < 0 ? items().length + numeric : numeric]?.value;
        return items().find((item) => item.name === key)?.value;
      },
      set: () => {},
    },
  );
}
