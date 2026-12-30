import type { ScriptRuntimeValue } from '../scripting-interpreter';

export const builtinValue = (
  fn: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue,
): ScriptRuntimeValue => ({ __builtin: fn });
