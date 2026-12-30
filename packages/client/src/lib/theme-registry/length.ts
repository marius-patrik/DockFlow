import type { ThemeVariable } from '@/lib/theme';

export const length = (
  group: string,
  name: string,
  label: string,
  value: string,
  min: number,
  max: number,
  step = 1,
  unit = 'px',
): ThemeVariable => ({
  group,
  name: `--${name}`,
  label,
  type: 'length',
  dark: value,
  light: value,
  min,
  max,
  step,
  unit,
});
