/** Entry constructors for the theme variable catalogue parts. */
import type { ThemeVariable } from '@/lib/theme';

export const color = (
  group: string,
  name: string,
  label: string,
  dark: string,
  light: string,
): ThemeVariable => ({ group, name: `--${name}`, label, type: 'color', dark, light });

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
