import { scriptRepr } from './script-repr';
import type { ScriptRuntimeValue } from './script-types';

export function scriptStr(value: ScriptRuntimeValue): string {
  return typeof value === 'string' ? value : scriptRepr(value);
}
