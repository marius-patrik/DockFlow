import type { RuleItem } from './custom-rules-types';

export const emptyRuleItem = (patch: Partial<RuleItem> = {}): RuleItem => ({
  type: 'track',
  net: '',
  netClass: 'Default',
  layer: 'F.Cu',
  reference: '',
  value: '',
  widthMm: 0,
  holeMm: 0,
  diameterMm: 0,
  x: 0,
  y: 0,
  ...patch,
});
