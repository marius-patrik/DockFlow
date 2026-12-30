import { icuMissingValueState } from './icu-missing-value-state';

/** Live `general.icuMissingValue` setting, applied by applySettings. */
export function setIcuMissingValue(value: unknown): void {
  icuMissingValueState.configured = value === 'keep' || value === 'empty' ? value : 'throw';
}
