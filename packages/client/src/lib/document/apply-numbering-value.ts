import type { NumberingState } from './lists';

export function applyNumberingValue(prev: number, input: Partial<NumberingState>): NumberingState {
  const mode = input.mode === 'continue' || input.mode === 'set' ? input.mode : 'new';
  const value =
    mode === 'continue'
      ? Math.max(0, prev) + 1
      : Math.min(9999, Math.max(0, Math.round(input.value ?? 1)));
  return { mode, value, resumed: mode === 'continue' };
}
