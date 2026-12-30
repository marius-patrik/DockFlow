import type { ThemeVariable } from '@/lib/theme';

export const num = (
  group: string,
  name: string,
  label: string,
  value: string,
  min: number,
  max: number,
  step = 0.025,
): ThemeVariable => ({
  group,
  name: `--${name}`,
  label,
  type: 'number',
  dark: value,
  light: value,
  min,
  max,
  step,
});
