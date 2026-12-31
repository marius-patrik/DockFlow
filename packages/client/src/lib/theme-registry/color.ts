import type { ThemeVariable } from '@/lib/theme';

export const color = (
  group: string,
  name: string,
  label: string,
  dark: string,
  light: string,
): ThemeVariable => ({ group, name: `--${name}`, label, type: 'color', dark, light });
