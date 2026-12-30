import { ScriptFacade, type ScriptRuntimeValue } from '../scripting-interpreter';

export function asVec3(value: ScriptRuntimeValue | undefined): [number, number, number] | null {
  if (value instanceof ScriptFacade) {
    const items = value.get('__items__');
    if (Array.isArray(items)) return asVec3(items);
    return null;
  }
  if (!Array.isArray(value)) return null;
  const nums = value.map((entry) => (typeof entry === 'number' ? entry : Number.NaN));
  if (nums.some((entry) => !Number.isFinite(entry))) return null;
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}
