import { scriptRepr } from './script-repr';
import { ScriptError, type ScriptRuntimeValue } from './script-types';

export function asNumber(value: ScriptRuntimeValue, line: number): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  throw new ScriptError(`expected a number, got ${scriptRepr(value)}`, line);
}
