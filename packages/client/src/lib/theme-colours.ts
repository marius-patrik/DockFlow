import type { SlideTheme } from '@/lib/slide-model';

export function themeColours(theme: SlideTheme): { label: string; value: string }[] {
  return [
    { label: 'Text', value: theme.text },
    { label: 'Background', value: theme.background },
    { label: 'Accent', value: theme.accent },
  ];
}
