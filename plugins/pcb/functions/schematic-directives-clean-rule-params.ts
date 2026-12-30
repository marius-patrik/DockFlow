import type { NetClassRuleParams } from './schematic';

export const cleanRuleParams = (
  params: NetClassRuleParams | undefined,
): NetClassRuleParams | undefined => {
  if (!params) return undefined;
  const cleaned: NetClassRuleParams = {};
  for (const key of [
    'clearance',
    'trackWidth',
    'viaDiameter',
    'viaDrill',
    'diffPairWidth',
    'diffPairGap',
  ] as const) {
    const value = params[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) cleaned[key] = value;
  }
  if (typeof params.priority === 'number' && Number.isFinite(params.priority))
    cleaned.priority = Math.round(params.priority);
  return Object.keys(cleaned).length ? cleaned : undefined;
};
