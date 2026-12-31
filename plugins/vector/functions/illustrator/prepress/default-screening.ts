import type { ScreeningSettings } from './prepress-types';

export const defaultScreening = (): ScreeningSettings => ({
  mode: 'in-rip',
  resolutionDpi: 2400,
  frequencyLpi: 150,
  angleOffset: 0,
  spotFunction: 'round',
});
