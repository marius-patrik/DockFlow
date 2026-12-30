import type { CadDesign, CadFeature } from '../../cad-types';

export const designOf = (features: CadFeature[], extra: Partial<CadDesign> = {}): CadDesign => ({
  version: 1,
  units: 'mm',
  features,
  ...extra,
});
