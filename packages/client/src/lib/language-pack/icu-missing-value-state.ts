import type { IcuMissingValue } from './format-icu-message';

/** Shared mutable missing-value policy for the split format-pack-message units. */
export const icuMissingValueState = {
  configured: 'throw' as IcuMissingValue,
};
