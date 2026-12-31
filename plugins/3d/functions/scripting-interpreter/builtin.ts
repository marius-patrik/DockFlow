import type { ScriptBuiltin, ScriptRuntimeValue } from './script-types';

export const builtin = (
  fn: (
    args: ScriptRuntimeValue[],
    kwargs: Record<string, ScriptRuntimeValue>,
  ) => ScriptRuntimeValue,
): ScriptBuiltin => ({ __builtin: fn });
